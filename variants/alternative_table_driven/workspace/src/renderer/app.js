/* Sundial Courier Desk renderer. No framework and no network: all text enters
 * the DOM through textContent, never through HTML injection. Adaptation is
 * driven by element capability (width available to the component, declared
 * pointer/focus behaviour), never by sniffing the user agent. */
(() => {
  'use strict';

  const bridge = (() => {
    const desktop = window.sundialDesktop;
    if (desktop && typeof desktop.invoke === 'function') {
      return {
        mode: 'electron',
        invoke: (method, payload) => desktop.invoke(method, payload),
        onState: (listener) => (typeof desktop.onState === 'function' ? desktop.onState(listener) : () => {}),
        revealRoute: typeof desktop.revealRoute === 'function' ? (name) => desktop.revealRoute(name) : null,
      };
    }
    return {
      mode: 'preview',
      async invoke(method, payload) {
        const response = await fetch('/api/invoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ method, payload: payload || {} }),
          credentials: 'same-origin',
        });
        if (!response.ok) return { ok: false, error: { code: 'BRIDGE_ERROR', message: `Preview bridge answered ${response.status}.` } };
        return response.json();
      },
      onState: () => () => {},
      revealRoute: null,
    };
  })();

  const state = {
    desk: null,
    filter: 'all',
    zone: 'all',
    selectedOrderId: null,
    sheetOpen: false,
    drawerOpen: false,
    manifestOpen: false,
    manifestText: '',
    manifestDraft: null,
    manifestTouched: false,
    lastError: null,
    lastExport: null,
    liveMessage: '',
    focusAfterRender: null,
    overlays: { sheet: false, drawer: false, manifest: false },
  };

  const app = document.getElementById('app');
  const noticeRegion = document.getElementById('notice-region');
  const platformName = document.getElementById('platform-name');
  const saveLabel = document.getElementById('save-label');
  const saveState = document.getElementById('save-state');
  const coarseQuery = window.matchMedia('(pointer: coarse)');
  const anyCoarseQuery = window.matchMedia('(any-pointer: coarse)');
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, String(value));
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function svg(path) {
    const ns = 'http://www.w3.org/2000/svg';
    const node = document.createElementNS(ns, 'svg');
    node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('aria-hidden', 'true');
    node.setAttribute('focusable', 'false');
    node.setAttribute('class', 'icon');
    const shape = document.createElementNS(ns, 'path');
    shape.setAttribute('d', path);
    shape.setAttribute('fill', 'none');
    shape.setAttribute('stroke', 'currentColor');
    shape.setAttribute('stroke-width', '1.8');
    shape.setAttribute('stroke-linecap', 'round');
    shape.setAttribute('stroke-linejoin', 'round');
    node.append(shape);
    return node;
  }

  const ICONS = {
    search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16.5 16.5L21 21',
    sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8',
    close: 'M6 6l12 12M18 6L6 18',
    chevron: 'M9 6l6 6l-6 6',
    arrow: 'M5 12h14M13 6l6 6l-6 6',
    down: 'M12 5v14M6 13l6 6l6-6',
    package: 'M4 8l8-4l8 4v8l-8 4l-8-4zM4 8l8 4l8-4M12 12v8',
    sheet: 'M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7',
    plus: 'M12 5v14M5 12h14',
    clock: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16M12 8v4l3 2',
    check: 'M5 12l5 5L20 7',
  };

  const COMMAND_MODIFIER = { win32: 'ctrl', darwin: 'meta', linux: 'ctrl' };

  function platform() {
    return state.desk ? state.desk.platform : null;
  }

  function isTouchDevice() {
    // Alternative capability probe: one explicit media query instead of the
    // two cached MediaQueryList objects used by the reference.
    return window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(any-pointer: coarse)').matches;
  }

  async function call(method, payload) {
    const response = await bridge.invoke(method, payload);
    if (!response.ok) {
      const error = new Error(response.error.message);
      error.code = response.error.code;
      error.details = response.error.details;
      throw error;
    }
    return response.data;
  }

  function applyState(desk) {
    state.desk = desk;
    platformName.textContent = `${desk.platform.label} desktop`;
    document.documentElement.dataset.platform = desk.platform.target;
    if (state.selectedOrderId && !desk.orders.some((order) => order.id === state.selectedOrderId)) state.selectedOrderId = null;
    render();
  }

  async function refresh() {
    try {
      const desk = await call('desk.bootstrap');
      applyState(desk);
      saveLabel.textContent = desk.restored ? 'Local desk restored' : 'Local desk ready';
      saveState.dataset.state = 'ready';
    } catch (error) {
      saveLabel.textContent = 'Desk unavailable';
      saveState.dataset.state = 'error';
      renderFatal(error);
    }
  }

  function renderFatal(error) {
    app.replaceChildren(el('section', { class: 'loading-card fatal', role: 'alert' },
      el('h2', { text: 'The dispatch desk could not open.' }),
      el('p', { text: error.message }),
      el('button', { class: 'btn primary', type: 'button', onclick: () => refresh() }, 'Try again')));
  }

  function announce(message) {
    state.liveMessage = message;
    const region = document.getElementById('live-announcer');
    if (region) region.textContent = message;
  }

  function showError(error) {
    state.lastError = {
      code: error.code || 'ERROR',
      message: error.message,
      details: error.details || null,
      orderId: error.orderId || null,
    };
    render();
  }

  function clearError() {
    state.lastError = null;
  }

  function courierById(id) {
    return state.desk.couriers.find((courier) => courier.id === id) || null;
  }

  function orderById(id) {
    return state.desk.orders.find((order) => order.id === id) || null;
  }

  function filteredOrders() {
    const query = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
    return state.desk.orders.filter((order) => {
      if (state.filter === 'TODAY') {
        if (order.state === 'unassigned') return false;
      } else if (state.filter !== 'all' && order.state !== state.filter) return false;
      if (state.zone !== 'all' && order.zone !== state.zone) return false;
      if (!query) return true;
      return [order.id, order.customer, order.zone, order.note, order.window].some((field) => field.toLowerCase().includes(query));
    });
  }

  const FILTERS = [
    { id: 'all', label: 'All orders' },
    { id: 'TODAY', label: 'Today’s runs' },
    { id: 'unassigned', label: 'Unassigned' },
    { id: 'staged', label: 'Staged' },
    { id: 'on-the-road', label: 'On the road' },
  ];

  function renderFilters() {
    const wrap = el('div', { class: 'filter-row', role: 'group', 'aria-label': 'Filter orders by stage' });
    for (const item of FILTERS) {
      const count = state.desk.orders.filter((order) => {
        if (item.id === 'all') return true;
        if (item.id === 'TODAY') return order.state !== 'unassigned';
        return order.state === item.id;
      }).length;
      wrap.append(el('button', {
        class: 'filter-chip', type: 'button', 'data-filter': item.id, 'aria-pressed': String(state.filter === item.id),
        onclick: () => { state.filter = item.id; render(); },
      }, el('span', { text: item.label }), el('span', { class: 'filter-count', text: String(count) })));
    }
    return wrap;
  }

  function renderToolbar() {
    const touch = isTouchDevice();
    const importButton = el('button', {
      class: 'btn ghost', type: 'button', 'data-action': 'open-manifest',
      onclick: () => openManifest(),
    }, svg(ICONS.plus), 'Import manifest');
    const exportButton = el('button', {
      class: 'btn primary', type: 'button', 'data-action': 'export-route',
      onclick: () => exportRouteSheet(true),
    }, svg(ICONS.sheet), 'Export route sheet');
    return el('div', { class: 'toolbar card' },
      el('div', { class: 'search-field' },
        svg(ICONS.search),
        el('input', {
          id: 'search-input', type: 'search', placeholder: 'Search orders, customers, notes', 'aria-label': 'Search orders',
          autocomplete: 'off', enterkeyhint: 'search', value: (document.getElementById('search-input')?.value || ''),
          oninput: () => { state.focusAfterRender = { id: 'search-input', select: true }; render(); },
        })),
      el('label', { class: 'zone-field' }, el('span', { class: 'sr-only', text: 'Filter by zone' }),
        el('select', {
          id: 'zone-select', 'aria-label': 'Filter by zone', 'data-touch': touch ? 'true' : null,
          onchange: (event) => { state.zone = event.target.value; render(); },
        },
        el('option', { value: 'all', text: 'All zones' }),
        el('option', { value: 'North Quay', text: 'North Quay' }),
        el('option', { value: 'Old Mill', text: 'Old Mill' }),
        el('option', { value: 'Glasshouse', text: 'Glasshouse' }),
        el('option', { value: 'Lantern Hill', text: 'Lantern Hill' }))),
      el('div', { class: 'toolbar-actions' }, importButton, exportButton));
  }

  function renderRoutePreview() {
    const runCouriers = state.desk.couriers.filter((courier) => courier.runs.length > 0);
    const total = state.desk.stats.onTheRoad;
    if (total === 0) {
      return el('section', { class: 'route-panel card', 'aria-label': 'Route preview', id: 'route-preview-anchor', tabindex: '-1' },
        el('h2', { text: 'Route sheet' }),
        el('p', { class: 'empty-note', text: 'Dispatch a staged order and its run will line up here in road order.' }));
    }
    return el('section', { class: 'route-panel card', 'aria-label': 'Route preview', id: 'route-preview-anchor', tabindex: '-1' },
      el('div', { class: 'route-head' },
        el('h2', { text: 'Next run sheet' }),
        el('span', { class: 'route-total', text: `${total} on the road` })),
      el('ol', { class: 'run-steps' }, runCouriers.map((courier) => el('li', { class: 'run-step', 'data-courier': courier.id },
        el('span', { class: 'run-driver', text: courier.name }),
        el('span', { class: 'run-route', text: courier.runs.map((run, index) => `${run.id} ${run.zone}`).join('  ›  ') }),
        el('span', { class: 'run-load', text: courier.runs.length === 1 ? '1 stop' : `${courier.runs.length} stops` })))),
      el('button', {
        class: 'btn link', type: 'button', 'data-action': 'view-sheet',
        onclick: () => openSheet(),
      }, 'View sheet', svg(ICONS.arrow)));
  }

  function renderStats() {
    const stats = state.desk.stats;
    return el('div', { class: 'stat-strip', role: 'group', 'aria-label': 'Desk totals' },
      el('div', { class: 'stat' }, el('span', { class: 'stat-label', text: 'Orders' }), el('strong', { class: 'stat-value', 'data-stat': 'total', text: String(stats.total) })),
      el('div', { class: 'stat' }, el('span', { class: 'stat-label', text: 'Needs a courier' }), el('strong', { class: 'stat-value warm', 'data-stat': 'unassigned', text: String(stats.unassigned) })),
      el('div', { class: 'stat' }, el('span', { class: 'stat-label', text: 'On the road' }), el('strong', { class: 'stat-value cool', 'data-stat': 'onTheRoad', text: String(stats.onTheRoad) })),
      el('div', { class: 'stat' }, el('span', { class: 'stat-label', text: 'Total weight' }), el('strong', { class: 'stat-value', 'data-stat': 'kg', text: `${stats.kg} kg` })));
  }

  function statusText(order) {
    if (order.state === 'on-the-road') return `On the road · run ${order.dispatchOrder}`;
    if (order.state === 'staged') return 'Staged with a courier';
    return 'Needs a courier';
  }

  function renderOrder(order) {
    const selected = state.selectedOrderId === order.id;
    const highlighted = state.lastError && state.lastError.orderId === order.id;
    return el('li', { class: `order-row ${selected ? 'is-selected' : ''} ${highlighted ? 'has-error' : ''}`, 'data-order-id': order.id, 'data-state': order.state },
      el('button', {
        class: 'order-open', type: 'button', id: `order-${order.id}-open`, 'data-action': 'select-order', 'aria-pressed': String(selected),
        onclick: () => { clearError(); state.selectedOrderId = selected ? null : order.id; render(); },
      },
      el('span', { class: 'order-id', text: order.id }),
      el('span', { class: 'order-main' },
        el('span', { class: 'order-customer', text: order.customer }),
        el('span', { class: 'order-meta', text: `${order.window} · ${order.parcels} parcels · ${order.kg} kg` })),
      el('span', { class: 'order-right' },
        el('span', { class: `status-pill state-${order.state}`, text: statusText(order) }),
        el('span', { class: 'order-zone', text: order.courierName ? `${order.zone} · ${order.courierName}` : order.zone }))),
      selected ? renderOrderDetail(order) : null);
  }

  function renderOrderDetail(order) {
    const available = state.desk.couriers;
    return el('div', { class: 'order-detail', 'data-detail-for': order.id },
      el('div', { class: 'detail-head' },
        el('div', {}, el('span', { class: 'eyebrow', text: 'Delivery note' }), el('p', { class: 'order-note', text: `“${order.note}”` })),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Hide order details', onclick: () => { state.selectedOrderId = null; render(); } }, svg(ICONS.close))),
      el('p', { class: 'zone-hint', text: order.zoneHint }),
      order.state === 'unassigned' || order.state === 'staged' ? el('div', { class: 'assign-panel' },
        el('p', { class: 'assign-label', id: `assign-label-${order.id}`, text: order.state === 'staged' ? 'Staged with this courier — pick another to move it.' : 'Choose a courier with room for this order.' }),
        el('div', { class: 'courier-options', role: 'group', 'aria-labelledby': `assign-label-${order.id}` },
          available.map((courier) => {
            const fitsParcels = courier.remaining.parcels >= order.parcels;
            const fitsKg = courier.load.kg + order.kg <= courier.capacity.kg + 1e-9;
            const fits = fitsParcels && fitsKg;
            const current = order.assignedCourierId === courier.id;
            const reasons = !fits
              ? [fitsParcels ? null : `${courier.remaining.parcels} parcel slots free`, fitsKg ? null : `${Math.max(0, Math.round((courier.capacity.kg - courier.load.kg) * 100) / 100)} kg free`].filter(Boolean).join(', ')
              : 'room available';
            return el('button', {
                class: `courier-option ${current ? 'is-current' : ''} ${fits ? '' : 'is-full'}`,
                type: 'button', 'data-assign-courier': courier.id, 'data-fits': String(fits),
                'aria-pressed': String(current),
                'aria-label': `${courier.name}, ${courier.vehicle}. ${current ? 'Currently staged.' : reasons}`,
                onclick: () => assign(order.id, courier.id),
              },
              el('span', { class: 'courier-avatar', 'aria-hidden': 'true', text: courier.name.split(' ').map((part) => part[0]).join('') }),
              el('span', { class: 'courier-copy' },
                el('strong', { text: courier.name }),
                el('small', { text: `${courier.vehicle} · ${courier.remaining.parcels} slots · ${Math.max(0, courier.remaining.kg)} kg free` })),
              el('span', { class: 'courier-fit', text: current ? 'Staged' : fits ? 'Fits' : 'No room' }));
          })),
        order.state === 'staged' ? el('div', { class: 'assign-actions' },
          el('button', { class: 'btn ghost', type: 'button', 'data-action': 'unassign', onclick: () => unassign(order.id) }, 'Release to unassigned'),
          el('button', { class: 'btn primary', type: 'button', 'data-action': 'dispatch-order', onclick: () => dispatchOrder(order.id) }, 'Dispatch order')) : null)
        : el('p', { class: 'dispatched-note', text: `${order.courierName} has this order on run ${order.dispatchOrder}. ` }),
      state.lastError && state.lastError.orderId === order.id ? el('p', { class: 'inline-error', role: 'alert', text: state.lastError.message }) : null);
  }

  function renderOrders() {
    const orders = filteredOrders();
    if (orders.length === 0) {
      return el('section', { class: 'orders-panel card', 'aria-label': 'Order queue' },
        el('div', { class: 'empty-state' },
          el('span', { class: 'empty-icon' }, svg(ICONS.package)),
          el('h3', { text: 'No orders match this view' }),
          el('p', { text: 'Try another filter or clear the search to see the whole queue again.' }),
          el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.filter = 'all'; state.zone = 'all'; render(); } }, 'Clear filters')));
    }
    return el('section', { class: 'orders-panel card', 'aria-label': 'Order queue' },
      el('ul', { class: 'order-list', 'aria-label': 'Orders', 'data-count': String(orders.length) }, orders.map((order) => renderOrder(order))));
  }

  function renderCourierRoster() {
    const items = state.desk.couriers.map((courier) => {
      const parcelRatio = Math.min(1, courier.load.parcels / courier.capacity.parcels);
      const kgRatio = Math.min(1, courier.load.kg / courier.capacity.kg);
      const parcelMeter = el('div', { class: 'meter-row' },
        el('span', { class: 'meter-label', text: 'Parcels' }),
        el('span', {
          class: 'meter-track', role: 'meter', 'aria-label': `${courier.name} parcels loaded`,
          'aria-valuemin': '0', 'aria-valuemax': String(courier.capacity.parcels),
          'aria-valuenow': String(courier.load.parcels),
          'aria-valuetext': `${courier.load.parcels} of ${courier.capacity.parcels} parcels`,
        }, el('span', { class: 'meter-fill', style: `--fill:${Math.round(parcelRatio * 100)}%` })),
        el('span', { class: 'meter-value', text: `${courier.load.parcels}/${courier.capacity.parcels}` }));
      const weightMeter = el('div', { class: 'meter-row' },
        el('span', { class: 'meter-label', text: 'Weight' }),
        el('span', {
          class: 'meter-track', role: 'meter', 'aria-label': `${courier.name} weight loaded`,
          'aria-valuemin': '0', 'aria-valuemax': String(courier.capacity.kg),
          'aria-valuenow': String(courier.load.kg),
          'aria-valuetext': `${courier.load.kg} of ${courier.capacity.kg} kg`,
        }, el('span', { class: 'meter-fill', style: `--fill:${Math.round(kgRatio * 100)}%` })),
        el('span', { class: 'meter-value', text: `${courier.load.kg}/${courier.capacity.kg} kg` }));
      return el('li', { class: 'roster-item', 'data-courier-id': courier.id },
        el('div', { class: 'roster-top' },
          el('strong', { text: courier.name }),
          el('span', { class: 'roster-vehicle', text: `${courier.vehicle} · ${courier.runs.length} on the road` })),
        el('div', { class: 'meter-group', role: 'group', 'aria-label': `${courier.name} load` }, parcelMeter, weightMeter));
    });
    return el('section', { class: 'roster-panel card', 'aria-label': 'Courier loads' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'Courier capacity' }), el('span', { class: 'panel-aside', text: `${state.desk.couriers.length} couriers on shift` })),
      el('ul', { class: 'roster-list' }, items));
  }

  function renderDeskBrief() {
    const p = platform();
    return el('section', { class: 'brief-card card', 'aria-label': 'Desk brief' },
      el('span', { class: 'eyebrow', text: 'Desk brief' }),
      el('h2', { text: `Good morning, dispatch.` }),
      el('p', { text: `${state.desk.stats.unassigned} of ${state.desk.stats.total} orders still need a courier. Stage them against real vehicle capacity, then send the run.` }),
      el('dl', { class: 'brief-facts' },
        el('div', {}, el('dt', { text: 'Dispatch date' }), el('dd', { text: state.desk.dispatchDate })),
        el('div', {}, el('dt', { text: 'Desktop profile' }), el('dd', { text: `${p.label} · ${p.lineEnding} route sheets` })),
        el('div', { class: 'brief-wide' }, el('dt', { text: 'Archive folder' }), el('dd', { class: 'mono', 'data-field': 'archive-root', text: p.archiveRoot }))));
  }

  function renderFooter() {
    const p = platform();
    return el('footer', { class: 'desk-footer', 'aria-label': 'Shortcuts and platform' },
      p ? el('p', { title: 'Keyboard shortcut for this desktop profile' },
        el('kbd', { text: p.shortcutLabel }), ' + ', el('kbd', { text: 'Enter' }), ` dispatches the staged order or exports the route sheet. `,
        el('span', { class: 'footer-profile', 'data-field': 'platform-target', text: `Profile: ${p.target} (${p.label})` })) : null,
      el('p', { class: 'footer-mode', 'data-field': 'bridge-mode', text: bridge.mode === 'electron' ? 'Electron desktop shell' : 'Local preview bridge · Node HTTP harness' }));
  }

  function render() {
    if (!state.desk) return;
    const priorSearch = document.getElementById('search-input');
    const searchHadFocus = state.focusAfterRender && state.focusAfterRender.id === 'search-input';
    const savedQuery = priorSearch ? priorSearch.value : '';
    const oldZone = document.getElementById('zone-select');
    const focusedId = document.activeElement && document.activeElement.id;

    const main = el('div', { class: 'desk-layout' },
      el('div', { class: 'primary-column' },
        renderDeskBrief(),
        renderStats(),
        renderFilters(),
        renderToolbar(),
        renderOrders(),
        renderRoutePreview()),
      el('aside', { class: 'secondary-column' }, renderCourierRoster(), renderFooter()));
    app.replaceChildren(main);
    const search = document.getElementById('search-input');
    if (search) search.value = savedQuery;
    const zone = document.getElementById('zone-select');
    if (zone) zone.value = state.zone;

    renderOverlays();

    // Restore focus deliberately after full re-renders.
    if (state.focusAfterRender && state.focusAfterRender.id) {
      const target = document.getElementById(state.focusAfterRender.id);
      if (target) {
        target.focus({ preventScroll: true });
        if (state.focusAfterRender.select && typeof target.setSelectionRange === 'function') {
          try { target.setSelectionRange(savedQuery.length, savedQuery.length); } catch { /* search inputs may not support selection */ }
        }
      }
      state.focusAfterRender = null;
    } else if (state.overlayFocus) {
      const wanted = state.overlayFocus;
      state.overlayFocus = null;
      const target = document.getElementById(wanted);
      if (target) target.focus();
    }
    if (searchHadFocus) search.focus({ preventScroll: true });
    if (focusedId && document.activeElement !== document.getElementById(focusedId)) {
      const target = document.getElementById(focusedId);
      if (target && !target.closest('[hidden]')) target.focus({ preventScroll: true });
    }
  }

  /* ---------- overlays: route sheet, manifest, courier drawer ---------- */

  function openManifest() {
    state.manifestOpen = true;
    state.lastError = null;
    state.overlayFocus = 'manifest-input';
    render();
  }

  function openSheet() {
    state.sheetOpen = true;
    state.lastError = null;
    state.overlayFocus = 'sheet-close';
    render();
  }

  function renderOverlays() {
    const region = document.getElementById('overlay-region') || (() => {
      const node = el('div', { id: 'overlay-region' });
      document.body.append(node);
      return node;
    })();
    const live = document.getElementById('live-announcer') || (() => {
      const node = el('span', { id: 'live-announcer', class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
      document.body.append(node);
      return node;
    })();
    live.textContent = state.liveMessage;
    const nodes = [];
    if (state.sheetOpen) nodes.push(renderSheetOverlay());
    if (state.manifestOpen) nodes.push(renderManifestOverlay());
    region.replaceChildren(...nodes);
    document.documentElement.classList.toggle('has-overlay', nodes.length > 0);
  }

  function renderSheetOverlay() {
    const preview = state.lastExport;
    const p = platform();
    const lines = preview ? preview.csv.replace(/\r\n/g, '\n').split('\n').filter((line) => line.length > 0) : [];
    return el('div', { class: 'overlay-backdrop', 'data-overlay': 'sheet', onclick: (event) => { if (event.target === event.currentTarget) closeSheet(); } },
      el('section', { class: 'overlay-panel sheet-panel card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title', 'data-sheet-mode': preview ? 'exported' : 'planned' },
        el('header', { class: 'overlay-head' },
          el('div', {}, el('span', { class: 'eyebrow', text: preview ? 'Route sheet · exported' : 'Route sheet · on the road' }), el('h2', { id: 'sheet-title', text: preview ? preview.filename : `route-sheet-${state.desk.dispatchDate}.csv` })),
          el('button', { class: 'icon-btn', id: 'sheet-close', type: 'button', 'aria-label': 'Close route sheet', onclick: () => closeSheet() }, svg(ICONS.close))),
        preview ? el('div', { class: 'sheet-facts' },
          el('span', { text: `${preview.runs} runs` }), el('span', { text: `${preview.bytes} bytes UTF-8` }), el('span', { text: `Line endings: ${preview.lineEnding}` })) : null,
        preview && preview.saved && preview.saved.written ? el('p', { class: 'sheet-saved', role: 'status', text: `Saved to ${preview.path}` }) : null,
        preview ? el('pre', { class: 'sheet-source', id: 'sheet-source', tabindex: '0', 'aria-label': 'Exported CSV source', text: lines.join(preview.lineEnding === 'CRLF' ? '\r\n' : '\n') + (preview.lineEnding === 'CRLF' ? '\r\n' : '\n') }) : renderSheetPreviewTable(),
        el('footer', { class: 'overlay-foot' },
          bridge.revealRoute && preview ? el('button', { class: 'btn ghost', type: 'button', onclick: () => bridge.revealRoute(preview.filename) }, p.revealLabel) : null,
          el('button', { class: 'btn primary', type: 'button', onclick: () => closeSheet() }, 'Done'))));
  }

  function renderSheetPreviewTable() {
    const runs = state.desk.orders
      .filter((order) => order.state === 'on-the-road')
      .sort((a, b) => a.dispatchOrder - b.dispatchOrder);
    const headCells = ['Run', 'Order', 'Courier', 'Zone', 'Window', 'Parcels', 'kg']
      .map((label) => el('th', { scope: 'col', text: label }));
    const bodyRows = runs.map((order, index) => el('tr', {},
      el('td', { text: String(index + 1) }),
      el('td', { class: 'mono', text: order.id }),
      el('td', { text: order.courierName }),
      el('td', { text: order.zone }),
      el('td', { text: order.window }),
      el('td', { text: String(order.parcels) }),
      el('td', { text: Number(order.kg).toFixed(1) })));
    const hint = `Export writes an RFC 4180 CSV with ${platform().lineEnding === 'CRLF' ? 'CRLF' : 'LF'} line endings for the ${platform().label} desktop profile.`;
    return el('div', { class: 'sheet-table-wrap' },
      el('table', { class: 'sheet-table' },
        el('thead', {}, el('tr', {}, headCells)),
        el('tbody', {}, bodyRows)),
      el('p', { class: 'sheet-hint', text: hint }));
  }

  function renderManifestOverlay() {
    const draft = state.manifestDraft;
    return el('div', { class: 'overlay-backdrop', 'data-overlay': 'manifest', onclick: (event) => { if (event.target === event.currentTarget) closeManifest(); } },
      el('section', { class: 'overlay-panel manifest-panel card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'manifest-title' },
        el('header', { class: 'overlay-head' },
          el('div', {}, el('span', { class: 'eyebrow', text: 'Bulk intake' }), el('h2', { id: 'manifest-title', text: 'Import courier manifest' })),
          el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close manifest import', onclick: () => closeManifest() }, svg(ICONS.close))),
        el('p', { class: 'manifest-help', text: 'Paste CSV rows with the header shown below. Each order needs an id, one of the four zones, a full name, a 24-hour window, 1–6 parcels, weight up to 60 kg and a handling note. Everything is checked before any row is imported.' }),
        el('code', { class: 'manifest-schema', text: 'id,zone,customer,window,parcels,kg,note' }),
        el('label', { class: 'sr-only', for: 'manifest-input', text: 'Manifest CSV text' }),
        el('textarea', {
          id: 'manifest-input', class: 'manifest-input', rows: '7', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off',
          enterkeyhint: 'enter',
          placeholder: 'SD-1413,Glasshouse,Pelham Ceramics,09:00-10:30,1,4.5,\u0022Fragile: mark \u0022\u0022this side up\u0022\u0022.\u0022',
          oninput: (event) => { state.manifestText = event.target.value; state.manifestTouched = true; },
          onchange: (event) => { state.manifestText = event.target.value; },
        }),
        el('div', { class: 'manifest-actions' },
          el('button', { class: 'btn ghost', type: 'button', onclick: () => { closeManifest(); } }, 'Cancel'),
          el('button', { class: 'btn primary', type: 'button', 'data-action': 'submit-manifest', onclick: () => submitManifest() }, 'Validate and import')),
        draft && draft.ok && draft.added.length > 0 ? el('p', { class: 'manifest-result', role: 'status', text: `Imported ${draft.added.length} order${draft.added.length === 1 ? '' : 's'}: ${draft.added.join(', ')}.${draft.skipped.length ? ` Already on the board: ${draft.skipped.join(', ')}.` : ''}` }) : null,
        draft && draft.ok && draft.added.length === 0 ? el('p', { class: 'manifest-result', role: 'status', text: `Nothing new to add. Already on the board: ${draft.skipped.join(', ')}.` }) : null,
        state.lastError && state.lastError.code === 'MANIFEST_INVALID' ? el('div', { class: 'manifest-problems', role: 'alert', 'data-manifest-errors': String(state.lastError.details.problems.length) },
          el('p', { class: 'manifest-problem-head', text: state.lastError.message }),
          el('ul', {}, state.lastError.details.problems.map((problem) => el('li', { text: `Line ${problem.line} · ${problem.field}: ${problem.message}` })))) : null
      ));
  }

  function closeSheet() {
    state.sheetOpen = false;
    state.overlayFocus = state.lastExport ? 'app' : 'route-preview-anchor';
    render();
  }

  function closeManifest() {
    state.manifestOpen = false;
    state.manifestDraft = null;
    state.manifestTouched = false;
    state.overlayFocus = 'app';
    render();
  }

  function closeOverlays() {
    if (state.manifestOpen) closeManifest();
    else if (state.sheetOpen) closeSheet();
  }

  /* ---------- actions ---------- */

  async function assign(orderId, courierId) {
    clearError();
    try {
      const result = await call('order.assign', { orderId, courierId });
      const desk = await call('desk.bootstrap');
      state.focusAfterRender = { id: `order-${orderId}-open` };
      applyState(desk);
      announce(result.changed ? `${orderId} staged with ${courierById(courierId).name}.` : `${orderId} was already staged with that courier.`);
    } catch (error) {
      if (error.code === 'CAPACITY_EXCEEDED') error.orderId = orderId;
      showError(error);
      announce(error.message);
    }
  }

  async function unassign(orderId) {
    clearError();
    try {
      await call('order.unassign', { orderId });
      applyState(await call('desk.bootstrap'));
      announce(`${orderId} released back to the unassigned queue.`);
      state.focusAfterRender = { id: `order-${orderId}-open` };
      render();
    } catch (error) { showError(error); announce(error.message); }
  }

  async function dispatchOrder(orderId) {
    clearError();
    try {
      const result = await call('order.dispatch', { orderId });
      applyState(await call('desk.bootstrap'));
      announce(`${orderId} is on the road as run ${result.dispatchOrder}.`);
      state.focusAfterRender = { id: `order-${orderId}-open` };
      render();
    } catch (error) { showError(error); announce(error.message); }
  }

  async function submitManifest() {
    clearError();
    try {
      const result = await call('manifest.import', { text: state.manifestText });
      state.manifestDraft = { ok: true, ...result };
      state.manifestTouched = false;
      announce(`${result.added.length} new orders imported.`);
      const desk = await call('desk.bootstrap');
      state.manifestText = '';
      applyState(desk);
    } catch (error) {
      state.manifestDraft = { ok: false };
      showError(error);
      announce(error.message);
      state.focusAfterRender = { id: 'manifest-input' };
      render();
      restoreManifestDraft();
    }
  }

  function restoreManifestDraft() {
    const input = document.getElementById('manifest-input');
    if (input) input.value = state.manifestText;
  }

  async function exportRouteSheet(openAfter) {
    clearError();
    try {
      const result = await call('route.export');
      state.lastExport = result;
      if (openAfter) { state.sheetOpen = true; state.overlayFocus = 'sheet-close'; }
      render();
      announce(`Route sheet exported as ${result.filename} with ${result.lineEnding} line endings.`);
    } catch (error) {
      state.lastExport = null;
      showError(error);
      announce(error.message);
      render();
    }
  }

  async function dispatchStagedOrExport() {
    const order = state.selectedOrderId ? orderById(state.selectedOrderId) : null;
    if (order && order.state === 'staged') await dispatchOrder(order.id);
    else if (state.desk.stats.onTheRoad > 0) await exportRouteSheet(false);
  }

  document.addEventListener('keydown', (event) => {
    if (!state.desk) return;
    if (event.key === 'Escape') {
      if (state.manifestOpen || state.sheetOpen) { event.preventDefault(); closeOverlays(); }
      else if (state.selectedOrderId) { event.preventDefault(); state.selectedOrderId = null; render(); }
      return;
    }
    if (event.key === 'Tab' && (state.manifestOpen || state.sheetOpen)) {
      const panel = document.querySelector('.overlay-panel');
      if (!panel) return;
      const focusables = Array.from(panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((node) => !node.disabled);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
      return;
    }
    const active = document.activeElement;
    const inTextEntry = active && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && active.type !== 'search'));
    const wantsMeta = state.desk.platform.primaryModifier === 'meta';
    const primaryPressed = wantsMeta ? event.metaKey : event.ctrlKey;
    const otherPressed = wantsMeta ? event.ctrlKey : event.metaKey;
    if (event.key === 'Enter' && primaryPressed && !otherPressed && !event.altKey && !event.shiftKey && !state.sheetOpen && !state.manifestOpen) {
      if (inTextEntry) return;
      event.preventDefault();
      dispatchStagedOrExport();
    }
  });

  // Keep the toolbar controls usable when the pointer type changes live.
  const onPointerChange = () => { if (state.desk) render(); };
  if (typeof coarseQuery.addEventListener === 'function') coarseQuery.addEventListener('change', onPointerChange);
  if (typeof anyCoarseQuery.addEventListener === 'function') anyCoarseQuery.addEventListener('change', onPointerChange);

  bridge.onState((desk) => {
    if (desk && desk.schema === 1) {
      state.lastExport = null;
      applyState(desk);
    }
  });

  refresh();
})();
