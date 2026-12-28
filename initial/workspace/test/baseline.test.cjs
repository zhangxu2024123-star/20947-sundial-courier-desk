'use strict';

// Baseline tests that shipped with the Windows-only desk. They must keep
// passing after the cross-platform work; they say nothing about macOS/Linux.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDesk, resolvePlatform } = require('../src/api.cjs');
const { createFileStore } = require('../src/storage/file-store.cjs');
const { readCsvRecords } = require('../src/core/manifest.cjs');

const WIN_ENV = {
  USERPROFILE: 'C:\\Users\\tester',
  APPDATA: 'C:\\Users\\tester\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\tester\\AppData\\Local',
};

function desk() {
  return createDesk({ target: 'win32', env: WIN_ENV });
}

test('windows profile uses Roaming config and Local archive folders', () => {
  const p = resolvePlatform('win32', WIN_ENV);
  assert.equal(p.configRoot, 'C:\\Users\\tester\\AppData\\Roaming\\SundialDesk');
  assert.equal(p.archiveRoot, 'C:\\Users\\tester\\AppData\\Local\\SundialDesk\\Archive');
  assert.equal(p.lineEnding, '\r\n');
  assert.equal(p.shortcutLabel, 'Ctrl');
});

test('route sheet on Windows uses CRLF, a BOM-free header and quoted notes', () => {
  const result = desk().invoke('route.export');
  assert.equal(result.ok, true);
  assert.equal(result.data.lineEnding, 'CRLF');
  assert.equal(result.data.runs, 3);
  assert.equal(result.data.filename, 'route-sheet-2026-03-14.csv');
  assert.ok(result.data.csv.endsWith('\r\n'));
  assert.ok(result.data.csv.includes('""Kitchen door""'));
  assert.equal(readCsvRecords(result.data.csv).records.length, 4);
});

test('capacity rules, unassign, dispatch and error codes', () => {
  const d = desk();
  const rejected = d.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-04' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error.code, 'CAPACITY_EXCEEDED');
  assert.equal(d.snapshot().orders.find((order) => order.id === 'SD-1406').state, 'unassigned');
  assert.equal(d.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' }).ok, true);
  assert.equal(d.invoke('order.dispatch', { orderId: 'SD-1406' }).data.dispatchOrder, 4);
  assert.equal(d.invoke('order.unassign', { orderId: 'SD-1406' }).error.code, 'ALREADY_DISPATCHED');
  assert.equal(d.invoke('order.dispatch', { orderId: 'SD-1407' }).error.code, 'NOT_STAGED');
});

test('manifest import is all-or-nothing and keeps quoted newlines', () => {
  const d = desk();
  const invalid = d.invoke('manifest.import', {
    text: 'id,zone,customer,window,parcels,kg,note\r\nSD-1499,Atlantis,Al,09:00-10:00,2,4,ok\r\n',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'MANIFEST_INVALID');
  assert.equal(d.snapshot().stats.total, 12);
  const good = 'id,zone,customer,window,parcels,kg,note\r\n'
    + 'SD-1413,Glasshouse,Pelham Ceramics,09:00-10:30,1,4.5,"Fragile. ""This side up"".\r\nUse lift."\r\n';
  const ok = d.invoke('manifest.import', { text: good });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data.added, ['SD-1413']);
  assert.equal(d.snapshot().orders.find((item) => item.id === 'SD-1413').note, 'Fragile. "This side up".\nUse lift.');
});

test('state survives a file-store round trip', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sundial-baseline-'));
  try {
    const file = path.join(dir, 'dispatch-state.json');
    const first = createDesk({ target: 'win32', env: WIN_ENV, store: createFileStore(file) });
    assert.equal(first.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' }).ok, true);
    const second = createDesk({ target: 'win32', env: WIN_ENV, store: createFileStore(file) });
    assert.equal(second.snapshot().restored, true);
    assert.equal(second.snapshot().orders.find((order) => order.id === 'SD-1406').assignedCourierId, 'CO-02');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
