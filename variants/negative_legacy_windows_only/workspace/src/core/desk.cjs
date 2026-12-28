'use strict';

const { DeskError, errorPayload } = require('./errors.cjs');
const { parseManifest } = require('./manifest.cjs');
const { buildRouteSheet, routeSheetName } = require('./route-sheet.cjs');
const { resolvePlatform, publicPlatform, hostTarget } = require('../platform/adapter.cjs');
const seedData = require('../data/seed.json');

const ZONE_SLA = Object.freeze({
  'North Quay': 'Waterfront · dockside access',
  'Old Mill': 'Heritage quarter · narrow lanes',
  'Glasshouse': 'Arcade · freight lifts',
  'Lantern Hill': 'Civic slope · stairs',
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function minutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function windowState(order, dispatchDate) {
  if (order.dispatched) return 'on-the-road';
  if (order.assignedCourierId) return 'staged';
  return 'unassigned';
}

function courierLoad(state, courierId) {
  const orders = state.orders.filter((order) => order.assignedCourierId === courierId);
  return {
    parcels: orders.reduce((sum, order) => sum + order.parcels, 0),
    kg: Math.round(orders.reduce((sum, order) => sum + order.kg, 0) * 100) / 100,
    orderIds: orders.map((order) => order.id),
  };
}

function assertOrder(state, orderId) {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) throw new DeskError('ORDER_NOT_FOUND', `No order matches ${String(orderId)}.`);
  return order;
}

/**
 * Create an isolated dispatch desk.
 * @param {{target?: string, env?: Record<string,string>, store?: {load: Function, save: Function}}} [options]
 */
function createDesk(options = {}) {
  const target = options.target || hostTarget(process.platform);
  let profile;
  try {
    profile = resolvePlatform(target, options.env || process.env);
  } catch (error) {
    if (error && error.code) errorPayload(error);
    throw error;
  }
  const store = options.store || null;
  const listeners = new Set();
  let state;
  let restored = false;
  if (store) {
    const saved = store.load();
    if (saved && saved.schema === 1 && Array.isArray(saved.orders) && Array.isArray(saved.couriers)) {
      state = clone(saved);
      restored = true;
    }
  }
  if (!state) state = clone(seedData);

  function persist() {
    if (store) store.save(clone(state));
    for (const listener of listeners) listener(snapshot());
  }

  function snapshot() {
    const couriers = state.couriers.map((courier) => {
      const load = courierLoad(state, courier.id);
      return {
        ...courier,
        load,
        remaining: {
          parcels: courier.capacity.parcels - load.parcels,
          kg: Math.round((courier.capacity.kg - load.kg) * 100) / 100,
        },
        runs: state.orders.filter((order) => order.assignedCourierId === courier.id && order.dispatched)
          .sort((a, b) => a.dispatchOrder - b.dispatchOrder)
          .map((order) => ({ id: order.id, dispatchOrder: order.dispatchOrder, zone: order.zone, window: order.window, parcels: order.parcels, kg: order.kg })),
      };
    });
    const orders = state.orders.map((order) => {
      const courier = state.couriers.find((item) => item.id === order.assignedCourierId) || null;
      return {
        ...order,
        state: windowState(order),
        zoneHint: ZONE_SLA[order.zone],
        courierName: courier ? courier.name : null,
        windowStart: order.window.split('-')[0],
        windowEnd: order.window.split('-')[1],
      };
    });
    return {
      schema: state.schema,
      coopName: state.coopName,
      dispatchDate: state.dispatchDate,
      restored,
      orders,
      couriers,
      platform: publicPlatform(profile),
      stats: {
        total: orders.length,
        unassigned: orders.filter((order) => order.state === 'unassigned').length,
        staged: orders.filter((order) => order.state === 'staged').length,
        onTheRoad: orders.filter((order) => order.state === 'on-the-road').length,
        parcels: orders.reduce((sum, order) => sum + order.parcels, 0),
        kg: Math.round(orders.reduce((sum, order) => sum + order.kg, 0) * 100) / 100,
      },
    };
  }

  function assign(orderId, courierId) {
    const order = assertOrder(state, orderId);
    if (order.dispatched) {
      throw new DeskError('ALREADY_DISPATCHED', `${order.id} is already on the road. Recall it by resetting the desk before changing its courier.`);
    }
    const courier = state.couriers.find((item) => item.id === courierId);
    if (!courier) throw new DeskError('COURIER_NOT_FOUND', `No courier matches ${String(courierId)}.`);
    if (order.assignedCourierId === courier.id) return { changed: false };
    const load = courierLoad(state, courier.id);
    const needParcels = load.parcels + order.parcels;
    const needKg = Math.round((load.kg + order.kg) * 100) / 100;
    const breaches = [];
    if (needParcels > courier.capacity.parcels) breaches.push('parcels');
    if (needKg > courier.capacity.kg) breaches.push('weight');
    if (breaches.length) {
      const parts = [];
      if (breaches.includes('parcels')) parts.push(`${needParcels} parcels exceeds limit of ${courier.capacity.parcels} (${load.parcels} already loaded, this order adds ${order.parcels})`);
      if (breaches.includes('weight')) parts.push(`${needKg} kg exceeds limit of ${courier.capacity.kg} kg (${load.kg} kg already loaded, this order adds ${order.kg} kg)`);
      throw new DeskError('CAPACITY_EXCEEDED', `${courier.name} cannot take ${order.id}: ${parts.join('; ')}.`, {
        courierId: courier.id,
        breaches,
        wouldLoad: { parcels: needParcels, kg: needKg },
        capacity: courier.capacity,
      });
    }
    order.assignedCourierId = courier.id;
    persist();
    return { changed: true, orderId: order.id, courierId: courier.id };
  }

  function unassign(orderId) {
    const order = assertOrder(state, orderId);
    if (order.dispatched) {
      throw new DeskError('ALREADY_DISPATCHED', `${order.id} is already on the road and cannot be released.`);
    }
    if (!order.assignedCourierId) return { changed: false };
    const previous = order.assignedCourierId;
    order.assignedCourierId = null;
    persist();
    return { changed: true, orderId: order.id, previousCourierId: previous };
  }

  function dispatch(orderId) {
    const order = assertOrder(state, orderId);
    if (order.dispatched) throw new DeskError('ALREADY_DISPATCHED', `${order.id} is already on the road.`);
    if (!order.assignedCourierId) {
      throw new DeskError('NOT_STAGED', `${order.id} has no courier yet. Stage it with a courier before dispatching.`);
    }
    order.dispatched = true;
    const highest = state.orders.reduce((max, item) => Math.max(max, item.dispatchOrder || 0), 0);
    order.dispatchOrder = highest + 1;
    persist();
    return { changed: true, orderId: order.id, dispatchOrder: order.dispatchOrder };
  }

  function importManifest(text) {
    const result = parseManifest(text);
    if (!result.ok) {
      throw new DeskError('MANIFEST_INVALID', `${result.problems.length} problem${result.problems.length === 1 ? '' : 's'} found in the manifest. Nothing was imported.`, {
        problems: result.problems.slice(0, 40).sort((a, b) => a.line - b.line),
      });
    }
    const existing = new Set(state.orders.map((order) => order.id));
    const added = [];
    const skipped = [];
    for (const order of result.orders) {
      if (existing.has(order.id)) {
        skipped.push(order.id);
        continue;
      }
      existing.add(order.id);
      state.orders.push(order);
      added.push(order.id);
    }
    persist();
    return {
      added,
      skipped,
      inFileDuplicates: result.inFileDuplicates,
    };
  }

  function exportRouteSheet() {
    const runs = state.orders.filter((order) => order.dispatched)
      .sort((a, b) => a.dispatchOrder - b.dispatchOrder);
    if (runs.length === 0) throw new DeskError('NOTHING_DISPATCHED', 'Dispatch at least one order before exporting a route sheet.');
    const csv = buildRouteSheet(runs, profile);
    const filename = routeSheetName(state);
    return {
      filename,
      csv,
      lineEnding: profile.lineEnding === '\r\n' ? 'CRLF' : 'LF',
      path: profile.archiveRoot + profile.pathSeparator + filename,
      runs: runs.length,
      bytes: Buffer.byteLength(csv, 'utf8'),
    };
  }

  function reset(nextSeed) {
    state = clone(nextSeed || seedData);
    persist();
    return { changed: true };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const handlers = {
    'desk.bootstrap': () => snapshot(),
    'desk.subscribe': () => ({ supported: false }),
    'order.assign': (payload = {}) => assign(payload.orderId, payload.courierId),
    'order.unassign': (payload = {}) => unassign(payload.orderId),
    'order.dispatch': (payload = {}) => dispatch(payload.orderId),
    'manifest.import': (payload = {}) => importManifest(payload.text),
    'route.export': () => exportRouteSheet(),
    'desk.reset': (payload = {}) => reset(payload.seed),
  };

  /** JSON-in/JSON-out boundary shared by Electron IPC and the HTTP bridge. */
  function invoke(method, payload) {
    try {
      if (!Object.prototype.hasOwnProperty.call(handlers, method)) {
        throw new DeskError('UNKNOWN_METHOD', `No desk method named ${String(method)}.`);
      }
      const result = handlers[method](payload || {});
      if (method === 'desk.bootstrap') return { ok: true, data: result };
      if (method === 'route.export' && options.onExport) {
        return { ok: true, data: { ...result, saved: options.onExport(result) } };
      }
      return { ok: true, data: result };
    } catch (error) {
      const payloadError = errorPayload(error);
      if (payloadError) return { ok: false, error: payloadError };
      throw error;
    }
  }

  return { invoke, subscribe, profile: () => profile, snapshot };
}

module.exports = { createDesk, courierLoad };
