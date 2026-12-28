'use strict';

const ROUTE_COLUMNS = Object.freeze(['run_no', 'order_id', 'courier', 'zone', 'window', 'parcels', 'kg', 'note']);

/**
 * RFC 4180 field encoder. Text is always quoted when it contains a comma, a
 * quote, or a line break; embedded quotes are doubled. Plain fields are left
 * bare for readability. Numbers are rendered as decimals with a dot.
 */
function encodeField(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function encodeRecord(fields) {
  return fields.map(encodeField).join(',');
}

function kgText(kg) {
  return Number(kg).toFixed(1);
}

/**
 * @param {Array} orders dispatched orders, already sorted into run order
 * @param {{lineEnding: string}} profile
 * @returns {string}
 */
function buildRouteSheet(orders, profile) {
  const eol = profile.lineEnding;
  const lines = [encodeRecord(ROUTE_COLUMNS)];
  orders.forEach((order, index) => {
    lines.push(encodeRecord([
      index + 1,
      order.id,
      order.assignedCourierId,
      order.zone,
      order.window,
      order.parcels,
      kgText(order.kg),
      order.note,
    ]));
  });
  return lines.join(eol) + eol;
}

function routeSheetName(desk) {
  return `route-sheet-${desk.dispatchDate}.csv`;
}

module.exports = { ROUTE_COLUMNS, encodeField, encodeRecord, buildRouteSheet, routeSheetName };
