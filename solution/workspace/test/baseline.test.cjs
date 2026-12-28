'use strict';

// Reference-solution self tests. The independent acceptance suite lives in
// verifier/ at the package root; these tests keep `npm test` useful locally.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDesk, resolvePlatform } = require('../src/api.cjs');
const { createFileStore } = require('../src/storage/file-store.cjs');
const { readCsvRecords } = require('../src/core/manifest.cjs');

const ENV = {
  win32: {
    USERPROFILE: 'C:\\Users\\tester',
    APPDATA: 'C:\\Users\\tester\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\tester\\AppData\\Local',
  },
  darwin: { HOME: '/Users/tester' },
  linux: { HOME: '/home/tester' },
};

function deskFor(target, extra = {}) {
  return createDesk({ target, env: ENV[target], ...extra });
}

test('windows profile: roaming config, local archive, CRLF, Ctrl', () => {
  const p = resolvePlatform('win32', ENV.win32);
  assert.equal(p.configRoot, 'C:\\Users\\tester\\AppData\\Roaming\\SundialDesk');
  assert.equal(p.archiveRoot, 'C:\\Users\\tester\\AppData\\Local\\SundialDesk\\Archive');
  assert.equal(p.lineEnding, '\r\n');
  assert.equal(p.shortcutLabel, 'Ctrl');
  assert.equal(p.revealLabel, 'Show in Explorer');
});

test('macOS profile: Application Support, LF, Command, Finder', () => {
  const p = resolvePlatform('darwin', ENV.darwin);
  assert.equal(p.configRoot, '/Users/tester/Library/Application Support/SundialDesk');
  assert.equal(p.archiveRoot, p.configRoot + '/Archive');
  assert.equal(p.lineEnding, '\n');
  assert.equal(p.shortcutLabel, '⌘');
  assert.equal(p.primaryModifier, 'meta');
  assert.equal(p.revealLabel, 'Reveal in Finder');
});

test('Linux profile: XDG folders, LF and case sensitivity', () => {
  const p = resolvePlatform('linux', ENV.linux);
  assert.equal(p.configRoot, '/home/tester/.config/sundial-desk');
  assert.equal(p.archiveRoot, '/home/tester/.local/share/sundial-desk/archive');
  assert.equal(p.caseSensitive, true);
  const xdg = resolvePlatform('linux', { ...ENV.linux, XDG_CONFIG_HOME: '/tmp/xc', XDG_DATA_HOME: '/tmp/xd' });
  assert.equal(xdg.configRoot, '/tmp/xc/sundial-desk');
  assert.equal(xdg.archiveRoot, '/tmp/xd/sundial-desk/archive');
});

test('missing environment and unknown targets fail loudly', () => {
  assert.throws(() => resolvePlatform('darwin', {}), (error) => error.code === 'MISSING_ENVIRONMENT');
  assert.throws(() => resolvePlatform('plan9', {}), (error) => error.code === 'UNSUPPORTED_TARGET');
});

test('route sheet follows each platform profile', () => {
  for (const [target, ending, sep] of [['win32', '\r\n', '\\'], ['darwin', '\n', '/'], ['linux', '\n', '/']]) {
    const desk = deskFor(target);
    const result = desk.invoke('route.export');
    assert.equal(result.ok, true, target);
    assert.equal(result.data.lineEnding, target === 'win32' ? 'CRLF' : 'LF');
    assert.equal(result.data.runs, 3);
    assert.equal(result.data.filename, 'route-sheet-2026-03-14.csv');
    assert.equal(result.data.path, desk.profile().archiveRoot + sep + result.data.filename);
    assert.equal(result.data.bytes, Buffer.byteLength(result.data.csv, 'utf8'));
    if (target === 'win32') {
      assert.ok(result.data.csv.endsWith('\r\n'));
      assert.equal(result.data.csv.replace(/\r\n/g, '').includes('\n'), false);
    } else {
      assert.equal(result.data.csv.includes('\r'), false);
    }
    assert.ok(result.data.csv.includes('""Kitchen door""'), target + ' quotes must be doubled');
    assert.equal(readCsvRecords(result.data.csv).records.length, 4);
  }
});

test('capacity rules, unassign, dispatch and error codes are unchanged', () => {
  const desk = deskFor('win32');
  const before = desk.snapshot().stats;
  const rejected = desk.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-04' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error.code, 'CAPACITY_EXCEEDED');
  assert.deepEqual(rejected.error.details.breaches, ['parcels', 'weight']);
  assert.equal(desk.snapshot().stats.unassigned, before.unassigned);

  assert.equal(desk.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' }).ok, true);
  assert.equal(desk.snapshot().orders.find((order) => order.id === 'SD-1406').state, 'staged');
  assert.equal(desk.invoke('order.dispatch', { orderId: 'SD-1406' }).data.dispatchOrder, 4);
  assert.equal(desk.invoke('order.unassign', { orderId: 'SD-1406' }).error.code, 'ALREADY_DISPATCHED');
  assert.equal(desk.invoke('order.dispatch', { orderId: 'SD-1407' }).error.code, 'NOT_STAGED');
  assert.equal(desk.invoke('order.assign', { orderId: 'SD-9999', courierId: 'CO-02' }).error.code, 'ORDER_NOT_FOUND');
  assert.equal(desk.invoke('nope.method', {}).error.code, 'UNKNOWN_METHOD');
});

test('manifest import is all-or-nothing and keeps quoted newlines', () => {
  const desk = deskFor('linux');
  const invalid = desk.invoke('manifest.import', {
    text: 'id,zone,customer,window,parcels,kg,note\r\nSD-1499,Atlantis,Al,09:00-10:00,2,4,ok\r\n',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'MANIFEST_INVALID');
  assert.equal(desk.snapshot().stats.total, 12);

  const good = '\ufeffid,zone,customer,window,parcels,kg,note\r\n'
    + 'SD-1413,Glasshouse,"Pelham Ceramics",09:00-10:30,1,4.5,"Fragile. ""This side up"".\r\nUse lift."\r\n'
    + 'SD-1413,Glasshouse,Pelham Ceramics,09:00-10:30,1,4.5,Duplicate row is skipped.\r\n';
  const ok = desk.invoke('manifest.import', { text: good });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data.added, ['SD-1413']);
  assert.deepEqual(ok.data.inFileDuplicates, ['SD-1413']);
  assert.equal(desk.snapshot().stats.total, 13);
  const order = desk.snapshot().orders.find((item) => item.id === 'SD-1413');
  assert.equal(order.note, 'Fragile. "This side up".\nUse lift.');
  assert.equal(desk.invoke('order.assign', { orderId: 'SD-1413', courierId: 'CO-02' }).ok, true);
  assert.equal(desk.invoke('order.dispatch', { orderId: 'SD-1413' }).ok, true);
  const exported = desk.invoke('route.export').data.csv;
  assert.ok(exported.includes('"Fragile. ""This side up"".\nUse lift."'));
});

test('state survives a file-store round trip and restores as a new desk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sundial-selftest-'));
  try {
    const file = path.join(dir, 'dispatch-state.json');
    const first = deskFor('win32', { store: createFileStore(file) });
    assert.equal(first.snapshot().restored, false);
    assert.equal(first.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' }).ok, true);
    const second = deskFor('win32', { store: createFileStore(file) });
    assert.equal(second.snapshot().restored, true);
    const order = second.snapshot().orders.find((item) => item.id === 'SD-1406');
    assert.equal(order.assignedCourierId, 'CO-02');
    assert.equal(order.state, 'staged');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('three target desks coexist without sharing state', () => {
  const desks = { win32: deskFor('win32'), darwin: deskFor('darwin'), linux: deskFor('linux') };
  assert.equal(desks.darwin.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' }).ok, true);
  assert.equal(desks.darwin.snapshot().orders.find((o) => o.id === 'SD-1406').state, 'staged');
  assert.equal(desks.linux.snapshot().orders.find((o) => o.id === 'SD-1406').state, 'unassigned');
  assert.equal(desks.win32.snapshot().platform.target, 'win32');
  assert.equal(desks.darwin.snapshot().platform.label, 'macOS');
  assert.equal(desks.linux.snapshot().platform.label, 'Linux');
});
