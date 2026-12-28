'use strict';
// Alternative correct CSV writer: character-by-character quoting instead of
// the reference regex/replace pair. Same RFC 4180 output.

const ROUTE_COLUMNS = Object.freeze(['run_no', 'order_id', 'courier', 'zone', 'window', 'parcels', 'kg', 'note']);
const MUST_QUOTE = new Set([',', '"', '\r', '\n']);

function encodeField(value) {
  const text = value === null || value === undefined ? '' : String(value);
  let needsQuotes = false;
  for (const character of text) {
    if (MUST_QUOTE.has(character)) { needsQuotes = true; break; }
  }
  if (!needsQuotes) return text;
  const pieces = ['"'];
  for (const character of text) pieces.push(character === '"' ? '""' : character);
  pieces.push('"');
  return pieces.join('');
}

function encodeRecord(fields) {
  return fields.map(encodeField).join(',');
}

function kgText(kg) {
  return Number(kg).toFixed(1);
}

function buildRouteSheet(orders, profile) {
  const lines = [encodeRecord(ROUTE_COLUMNS)];
  for (let index = 0; index < orders.length; index += 1) {
    const order = orders[index];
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
  }
  return lines.join(profile.lineEnding) + profile.lineEnding;
}

function routeSheetName(desk) {
  return `route-sheet-${desk.dispatchDate}.csv`;
}

module.exports = { ROUTE_COLUMNS, encodeField, encodeRecord, buildRouteSheet, routeSheetName };
