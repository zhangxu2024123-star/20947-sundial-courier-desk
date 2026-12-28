'use strict';

/*
 * Independent contract suite for order 20947 (Sundial Courier Desk cross-platform).
 *
 * Run with:  node --test --test-reporter=tap contract.test.cjs
 * Target is selected with SUNDIAL_WORKSPACE (defaults to ../../solution/workspace).
 * No file from the candidate's own test/ directory is loaded.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const WORKSPACE = path.resolve(process.env.SUNDIAL_WORKSPACE || path.join(__dirname, '..', '..', 'solution', 'workspace'));
const { createDesk, resolvePlatform, SUPPORTED } = require(path.join(WORKSPACE, 'src', 'api.cjs'));
const { createFileStore } = require(path.join(WORKSPACE, 'src', 'storage', 'file-store.cjs'));
const { startHarnessServer } = require(path.join(WORKSPACE, 'src', 'server', 'harness-server.cjs'));

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'sundial-contract-'));
process.on('exit', () => {
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch { /* best effort */ }
});

let counter = 0;
function scratch(label) {
  counter += 1;
  const dir = path.join(ROOT, `${counter}-${label}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function envFor(target, tag) {
  const base = scratch(`${target}-${tag || 'home'}`);
  if (target === 'win32') {
    const profile = path.join(base, 'profile');
    return {
      USERPROFILE: profile,
      APPDATA: path.join(profile, 'AppData', 'Roaming'),
      LOCALAPPDATA: path.join(profile, 'AppData', 'Local'),
      base,
    };
  }
  return { HOME: path.join(base, 'home-' + Math.random().toString(36).slice(2, 8)), base };
}

function makeDesk(target, extra = {}) {
  const env = extra.env || envFor(target);
  return { desk: createDesk({ target, env, ...extra }), env };
}

function winEnvWith(overrides = {}) {
  return { ...envFor('win32'), ...overrides };
}

/* ---- an independent RFC 4180 reader used to judge exported CSV text ---- */
function independentCsv(text) {
  const records = [];
  let row = [];
  let field = '';
  let quoted = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i += 1; continue;
      }
      field += ch; i += 1; continue;
    }
    if (ch === '"') { quoted = true; i += 1; continue; }
    if (ch === ',') { row.push(field); field = ''; i += 1; continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 2; else i += 1;
      row.push(field); field = ''; records.push(row); row = []; continue;
    }
    field += ch; i += 1;
  }
  if (field !== '' || row.length > 0) { row.push(field); records.push(row); }
  return records;
}

test('adapter: Windows profile resolves roaming config, local archive, CRLF and Ctrl from injected env', () => {
  const env = envFor('win32');
  const p = resolvePlatform('win32', env);
  assert.equal(p.target, 'win32');
  assert.equal(p.label, 'Windows');
  assert.equal(p.configRoot, path.win32.join(env.APPDATA, 'SundialDesk'));
  assert.equal(p.archiveRoot, path.win32.join(env.LOCALAPPDATA, 'SundialDesk', 'Archive'));
  assert.equal(p.lineEnding, '\r\n');
  assert.equal(p.pathSeparator, '\\');
  assert.equal(p.shortcutLabel, 'Ctrl');
  assert.equal(p.primaryModifier, 'ctrl');
  assert.equal(p.shortcutText, 'Ctrl + Enter');
  assert.equal(p.revealLabel, 'Show in Explorer');
  assert.equal(p.caseSensitive, false);
  assert.ok(p.configRoot.includes(path.basename(env.base)), 'adapter must derive paths from the injected env, not a hard-coded home');
  // Windows without APPDATA / LOCALAPPDATA falls back to the classic subfolders.
  const fallback = resolvePlatform('win32', { USERPROFILE: env.USERPROFILE });
  assert.equal(fallback.configRoot, path.win32.join(env.USERPROFILE, 'AppData', 'Roaming', 'SundialDesk'));
  assert.equal(fallback.archiveRoot, path.win32.join(env.USERPROFILE, 'AppData', 'Local', 'SundialDesk', 'Archive'));
});

test('adapter: macOS profile resolves Application Support, Archive, LF, Command and Finder', () => {
  const env = envFor('darwin');
  const p = resolvePlatform('darwin', env);
  assert.equal(p.target, 'darwin');
  assert.equal(p.label, 'macOS');
  assert.equal(p.configRoot, path.posix.join(env.HOME, 'Library', 'Application Support', 'SundialDesk'));
  assert.equal(p.archiveRoot, path.posix.join(p.configRoot, 'Archive'));
  assert.equal(p.lineEnding, '\n');
  assert.equal(p.pathSeparator, '/');
  assert.equal(p.shortcutLabel, '⌘');
  assert.equal(p.primaryModifier, 'meta');
  assert.equal(p.shortcutText, '⌘ + Enter');
  assert.equal(p.revealLabel, 'Reveal in Finder');
  assert.equal(p.caseSensitive, false);
  assert.ok(p.configRoot.includes(path.basename(env.base)), 'macOS profile must follow injected HOME');
});

test('adapter: Linux profile resolves XDG defaults and overrides, LF, Ctrl and case-sensitive paths', () => {
  const env = envFor('linux');
  const p = resolvePlatform('linux', env);
  assert.equal(p.target, 'linux');
  assert.equal(p.label, 'Linux');
  assert.equal(p.configRoot, path.posix.join(env.HOME, '.config', 'sundial-desk'));
  assert.equal(p.archiveRoot, path.posix.join(env.HOME, '.local', 'share', 'sundial-desk', 'archive'));
  assert.equal(p.lineEnding, '\n');
  assert.equal(p.pathSeparator, '/');
  assert.equal(p.shortcutLabel, 'Ctrl');
  assert.equal(p.primaryModifier, 'ctrl');
  assert.equal(p.revealLabel, 'Show in Files');
  assert.equal(p.caseSensitive, true);
  assert.ok(!p.configRoot.includes('SundialDesk'), 'Linux config dir keeps its lower-case name');
  const nonce = Math.random().toString(36).slice(2, 10);
  const overrideEnv = { HOME: env.HOME, XDG_CONFIG_HOME: `/tmp/sundial-xdg-config-${nonce}`, XDG_DATA_HOME: `/tmp/sundial-xdg-data-${nonce}` };
  const xdg = resolvePlatform('linux', overrideEnv);
  assert.equal(xdg.configRoot, path.posix.join(overrideEnv.XDG_CONFIG_HOME, 'sundial-desk'));
  assert.equal(xdg.archiveRoot, path.posix.join(overrideEnv.XDG_DATA_HOME, 'sundial-desk', 'archive'));
  assert.ok(xdg.configRoot.startsWith('/tmp/sundial-xdg-config-'), 'absolute XDG_CONFIG_HOME wins over the HOME default');
});

test('adapter: target list covers all three desktops and bad/missing configuration fails loudly', () => {
  assert.deepEqual([...SUPPORTED].sort(), ['darwin', 'linux', 'win32']);
  for (const target of ['win32', 'darwin', 'linux']) {
    assert.throws(() => resolvePlatform(target, {}), (error) => error.code === 'MISSING_ENVIRONMENT', `${target} without env`);
  }
  assert.throws(() => resolvePlatform('plan9', {}), (error) => error.code === 'UNSUPPORTED_TARGET');
  // Injected env wins over the real process env: dropping USERPROFILE must fail even though the test host has one.
  const previous = process.env.USERPROFILE;
  try {
    process.env.USERPROFILE = 'C:\\should-not-be-used';
    assert.throws(() => resolvePlatform('win32', { APPDATA: 'x', LOCALAPPDATA: 'y' }), (error) => error.code === 'MISSING_ENVIRONMENT');
  } finally {
    if (previous === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = previous;
  }
});

test('desk: three target desks coexist, expose their public platform, and do not share state', () => {
  const win = makeDesk('win32');
  const mac = makeDesk('darwin');
  const lin = makeDesk('linux');
  assert.equal(win.desk.snapshot().platform.target, 'win32');
  assert.equal(win.desk.snapshot().platform.label, 'Windows');
  assert.equal(win.desk.snapshot().platform.lineEnding, 'CRLF');
  assert.equal(mac.desk.snapshot().platform.target, 'darwin');
  assert.equal(mac.desk.snapshot().platform.label, 'macOS');
  assert.equal(mac.desk.snapshot().platform.lineEnding, 'LF');
  assert.equal(mac.desk.snapshot().platform.shortcutLabel, '⌘');
  assert.equal(mac.desk.snapshot().platform.primaryModifier, 'meta');
  assert.equal(lin.desk.snapshot().platform.label, 'Linux');
  assert.equal(lin.desk.snapshot().platform.shortcutLabel, 'Ctrl');
  assert.equal(lin.desk.snapshot().platform.revealLabel, 'Show in Files');
  assert.equal(mac.desk.snapshot().platform.archiveRoot, path.posix.join(mac.env.HOME, 'Library', 'Application Support', 'SundialDesk', 'Archive'));

  const assigned = mac.desk.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' });
  assert.equal(assigned.ok, true);
  assert.equal(mac.desk.snapshot().orders.find((o) => o.id === 'SD-1406').state, 'staged');
  assert.equal(lin.desk.snapshot().orders.find((o) => o.id === 'SD-1406').state, 'unassigned');
  assert.equal(win.desk.snapshot().orders.find((o) => o.id === 'SD-1406').state, 'unassigned');
});

test('desk: route export follows each target profile (line ending, separator, archive root, filename)', () => {
  const t0 = Date.now();
  for (const target of ['win32', 'darwin', 'linux']) {
    const { desk, env } = makeDesk(target);
    const platform = desk.snapshot().platform;
    const result = desk.invoke('route.export');
    assert.equal(result.ok, true, `${target}: ${JSON.stringify(result.error)}`);
    const data = result.data;
    assert.equal(data.filename, 'route-sheet-2026-03-14.csv');
    assert.equal(data.runs, 3);
    assert.equal(data.bytes, Buffer.byteLength(data.csv, 'utf8'));
    assert.equal(data.lineEnding, target === 'win32' ? 'CRLF' : 'LF');
    assert.equal(data.path, platform.archiveRoot + platform.pathSeparator + data.filename);
    if (target === 'win32') {
      assert.ok(data.csv.endsWith('\r\n'), 'win32 sheet ends with CRLF');
      assert.equal(data.csv.replace(/\r\n/g, '').includes('\n'), false, 'win32 sheet uses no bare LF');
    } else {
      assert.ok(data.csv.endsWith('\n'));
      assert.equal(data.csv.includes('\r'), false, `${target} sheet must not contain CR`);
    }
    const rows = independentCsv(data.csv);
    assert.equal(rows.length, 4, `${target}: header + 3 runs`);
    assert.deepEqual(rows[0], ['run_no', 'order_id', 'courier', 'zone', 'window', 'parcels', 'kg', 'note']);
    assert.deepEqual(rows.slice(1).map((row) => [row[0], row[1]]), [['1', 'SD-1401'], ['2', 'SD-1402'], ['3', 'SD-1403']]);
    assert.equal(rows[2][3], 'North Quay');
    assert.equal(rows[2][4], '10:00-11:30');
    assert.equal(rows[2][5], '1');
    assert.equal(rows[2][6], '4.2');
    assert.equal(rows[2][7], 'Chilled box (2-8 C). "Kitchen door" on the east side.');
    assert.ok(data.path.includes(path.basename(env.base)), `${target}: export path is rooted in the injected env`);
  }
  assert.ok(Date.now() - t0 < 10000);
});

test('desk: exported CSV is RFC 4180-safe for commas, quotes and embedded newlines', () => {
  const { desk } = makeDesk('win32');
  const note = 'Ring twice, ask for "Ines".\nUse the side door & keep upright.';
  const csvIn = 'id,zone,customer,window,parcels,kg,note\r\n'
    + 'SD-1420,Old Mill,"Smith, Jones & Co",09:00-10:15,2,7.3,"' + note.replace(/"/g, '""') + '"\r\n';
  const imported = desk.invoke('manifest.import', { text: csvIn });
  assert.equal(imported.ok, true, JSON.stringify(imported.error));
  assert.deepEqual(imported.data.added, ['SD-1420']);
  assert.equal(desk.invoke('order.assign', { orderId: 'SD-1420', courierId: 'CO-02' }).ok, true);
  const dispatched = desk.invoke('order.dispatch', { orderId: 'SD-1420' });
  assert.equal(dispatched.ok, true);
  assert.equal(dispatched.data.dispatchOrder, 4);
  const out = desk.invoke('route.export').data;
  const rows = independentCsv(out.csv);
  assert.equal(rows.length, 5);
  const last = rows[4];
  assert.equal(last.length, 8);
  assert.equal(last[1], 'SD-1420');
  assert.equal(last[2], 'CO-02');
  assert.equal(last[3], 'Old Mill');
  assert.equal(last[6], '7.3');
  assert.equal(last[7], note, 'embedded newline and quotes must round-trip through the exported field');
  assert.ok(out.csv.includes('"Ring twice, ask for ""Ines"".\nUse the side door & keep upright."'), 'quotes doubled inside a quoted field');
});

test('desk: assignment enforces parcel AND weight capacity and dispatch requires a staged order', () => {
  const { desk } = makeDesk('win32');
  const before = desk.snapshot().stats;
  const rejected = desk.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-04' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error.code, 'CAPACITY_EXCEEDED');
  assert.deepEqual([...rejected.error.details.breaches].sort(), ['parcels', 'weight']);
  assert.equal(rejected.error.details.wouldLoad.parcels, 5);
  assert.equal(desk.snapshot().stats.unassigned, before.unassigned, 'a failed assignment mutates nothing');

  assert.equal(desk.invoke('order.dispatch', { orderId: 'SD-1407' }).error.code, 'NOT_STAGED');
  const ok = desk.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' });
  assert.equal(ok.ok, true);
  assert.equal(desk.snapshot().orders.find((o) => o.id === 'SD-1406').state, 'staged');
  assert.equal(desk.invoke('order.dispatch', { orderId: 'SD-1406' }).data.dispatchOrder, 4);
  assert.equal(desk.invoke('order.unassign', { orderId: 'SD-1406' }).error.code, 'ALREADY_DISPATCHED');
  assert.equal(desk.invoke('order.assign', { orderId: 'SD-1401', courierId: 'CO-02' }).error.code, 'ALREADY_DISPATCHED');
  assert.equal(desk.invoke('order.assign', { orderId: 'SD-9999', courierId: 'CO-02' }).error.code, 'ORDER_NOT_FOUND');
  assert.equal(desk.invoke('order.assign', { orderId: 'SD-1407', courierId: 'CO-99' }).error.code, 'COURIER_NOT_FOUND');
  assert.equal(desk.invoke('no.such.method', {}).error.code, 'UNKNOWN_METHOD');
  const freed = desk.invoke('order.unassign', { orderId: 'SD-1404' });
  assert.equal(freed.ok, true);
  assert.equal(desk.snapshot().orders.find((o) => o.id === 'SD-1404').state, 'unassigned');
});

test('desk: manifest import validates all rows before import (LF and CRLF, BOM, line numbers, duplicates)', () => {
  const { desk } = makeDesk('linux');
  const total = desk.snapshot().stats.total;
  const invalid = desk.invoke('manifest.import', {
    text: 'id,zone,customer,window,parcels,kg,note\n'
      + 'SD-1499,Atlantis,Al,09:00-10:00,2,4,ok\n'
      + 'SD-1500,Old Mill,,12:00-11:00,9,-1,\n',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'MANIFEST_INVALID');
  assert.ok(Array.isArray(invalid.error.details.problems));
  const lines = new Set(invalid.error.details.problems.map((p) => p.line));
  assert.ok(lines.has(2), 'row 2 is reported (bad zone)');
  assert.ok(lines.has(3), 'row 3 is reported (bad customer/window/parcels/kg/note)');
  assert.equal(desk.snapshot().stats.total, total, 'invalid manifest imports nothing');

  const text = '\ufeffid,zone,customer,window,parcels,kg,note\r\n'
    + 'SD-1413,Glasshouse,Pelham Ceramics,09:00-10:30,1,4.5,"Fragile. ""This side up"".\r\nUse lift."\r\n'
    + 'SD-1414,Lantern Hill,Bell & Candle,10:00-11:00,1,2.5,Plain note\r\n'
    + 'SD-1413,Glasshouse,Pelham Ceramics,09:00-10:30,1,4.5,In-file duplicate is skipped.\r\n';
  const ok = desk.invoke('manifest.import', { text });
  assert.equal(ok.ok, true, JSON.stringify(ok.error));
  assert.deepEqual(ok.data.added, ['SD-1413', 'SD-1414']);
  assert.deepEqual(ok.data.inFileDuplicates, ['SD-1413']);
  assert.equal(desk.snapshot().stats.total, total + 2);
  assert.equal(desk.snapshot().orders.find((o) => o.id === 'SD-1413').note, 'Fragile. "This side up".\nUse lift.');
  // Re-importing the same file changes nothing.
  const again = desk.invoke('manifest.import', { text });
  assert.equal(again.ok, true);
  assert.deepEqual(again.data.added, []);
  assert.deepEqual(again.data.skipped.sort(), ['SD-1413', 'SD-1414']);
  assert.equal(desk.snapshot().stats.total, total + 2);
});

test('desk: state persists atomically through the file store and restores with the same profile', () => {
  const dir = scratch('store');
  const file = path.join(dir, 'dispatch-state.json');
  const env = envFor('win32');
  const first = createDesk({ target: 'win32', env, store: createFileStore(file) });
  assert.equal(first.snapshot().restored, false);
  assert.equal(first.invoke('order.assign', { orderId: 'SD-1406', courierId: 'CO-02' }).ok, true);
  assert.equal(first.invoke('order.unassign', { orderId: 'SD-1405' }).ok, true);
  assert.ok(fs.existsSync(file));
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(parsed.schema, 1);
  assert.ok(Array.isArray(parsed.orders) && Array.isArray(parsed.couriers));
  const second = createDesk({ target: 'win32', env, store: createFileStore(file) });
  assert.equal(second.snapshot().restored, true);
  assert.equal(second.snapshot().orders.find((o) => o.id === 'SD-1406').assignedCourierId, 'CO-02');
  assert.equal(second.snapshot().orders.find((o) => o.id === 'SD-1405').state, 'unassigned');
  // A corrupt snapshot must not take the desk down: it starts from seed instead.
  fs.writeFileSync(file, '{ not json', 'utf8');
  const third = createDesk({ target: 'win32', env, store: createFileStore(file) });
  assert.equal(third.snapshot().restored, false);
  assert.equal(third.snapshot().stats.total, 12);
});

test('server: the preview bridge boots for all three targets and serves the renderer + JSON methods', async () => {
  for (const target of ['win32', 'darwin', 'linux']) {
    const env = envFor(target, 'server');
    const handle = await startHarnessServer({ target, env });
    try {
      assert.equal(handle.target, target);
      const health = await (await fetch(handle.url + 'api/health')).json();
      assert.equal(health.ok, true);
      assert.equal(health.target, target);
      const html = await (await fetch(handle.url)).text();
      assert.ok(html.includes('Sundial Courier Desk'));
      assert.ok(html.includes('app.js') && html.includes('style.css'));
      const css = await fetch(handle.url + 'style.css');
      assert.equal(css.status, 200);
      assert.ok((css.headers.get('content-type') || '').includes('text/css'));
      const boot = await (await fetch(handle.url + 'api/invoke', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'desk.bootstrap', payload: {} }),
      })).json();
      assert.equal(boot.ok, true);
      assert.equal(boot.data.platform.target, target);
      assert.equal(boot.data.platform.lineEnding, target === 'win32' ? 'CRLF' : 'LF');
      const exported = await (await fetch(handle.url + 'api/invoke', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'route.export', payload: {} }),
      })).json();
      assert.equal(exported.ok, true);
      assert.equal(exported.data.lineEnding, target === 'win32' ? 'CRLF' : 'LF');
      assert.equal(exported.data.path, boot.data.platform.archiveRoot + boot.data.platform.pathSeparator + exported.data.filename);
    } finally {
      await handle.close();
    }
  }
});

test('packaging: every JS file parses and the Electron shell ships both main and preload', () => {
  const files = [];
  for (const dir of ['src', 'electron', 'test']) {
    const abs = path.join(WORKSPACE, dir);
    if (!fs.existsSync(abs)) continue;
    for (const entry of fs.readdirSync(abs, { recursive: true })) {
      const name = String(entry);
      if (!/\.(cjs|js)$/.test(name)) continue;
      files.push(path.join(abs, name));
    }
  }
  assert.ok(files.length >= 8, 'expected source + electron files');
  for (const file of files) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
  for (const rel of ['electron/main.cjs', 'electron/preload.cjs']) {
    assert.ok(fs.existsSync(path.join(WORKSPACE, rel)), `${rel} must exist`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'package.json'), 'utf8'));
  assert.ok(pkg.engines && pkg.engines.node && /22/.test(pkg.engines.node), 'package declares its Node 22 engine');
  const main = fs.readFileSync(path.join(WORKSPACE, 'electron/main.cjs'), 'utf8');
  assert.ok(/contextIsolation\s*:\s*true/.test(main), 'Electron window isolates the renderer context');
  assert.ok(/nodeIntegration\s*:\s*false/.test(main), 'Electron window disables nodeIntegration');
  assert.ok(/preload/.test(main), 'Electron window uses a preload bridge');
});
