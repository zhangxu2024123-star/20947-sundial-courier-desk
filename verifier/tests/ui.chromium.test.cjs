'use strict';

/*
 * Independent Chromium acceptance suite for order 20947.
 *
 * It drives the candidate's Node preview bridge with a real Playwright-driven
 * Chromium: desktop + narrow viewports, coarse pointer/touch contexts, keyboard
 * shortcuts on the macOS and Linux profiles, focus containment in dialogs,
 * manifest validation and real exported files on disk. Screenshots are saved
 * as evidence (PNG dimensions are read back from the file header).
 *
 * Required: Playwright's playwright-core (SUNDIAL/PW_CORE or a known install)
 * and a Chromium executable (CHROME_EXE or ms-playwright cache).
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');

const WORKSPACE = path.resolve(process.env.SUNDIAL_WORKSPACE || path.join(__dirname, '..', '..', 'solution', 'workspace'));
const RENDERS = path.resolve(process.env.SUNDIAL_RENDERS || path.join(__dirname, '..', 'reports', 'renders-ui'));
const RESULT_FILE = path.resolve(process.env.SUNDIAL_UI_RESULT || path.join(RENDERS, '..', 'ui-checks.json'));
fs.mkdirSync(RENDERS, { recursive: true });
fs.mkdirSync(path.dirname(RESULT_FILE), { recursive: true });

function loadPlaywright() {
  const candidates = [
    process.env.PW_CORE && path.join(process.env.PW_CORE, 'index.js'),
    'D:/vueTemp/node/node_global/node_modules/openclaw/node_modules/playwright-core',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright-core'),
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'node_modules', 'playwright-core'),
    'playwright-core',
  ].filter(Boolean);
  const req = createRequire(__filename);
  for (const candidate of candidates) {
    try { return req(candidate); } catch { /* try next */ }
  }
  throw new Error('playwright-core not found; set PW_CORE to an installed playwright-core directory');
}

function findChromium() {
  const explicit = [process.env.CHROME_EXE, process.env.CHROME_PATH].filter(Boolean);
  for (const candidate of explicit) if (fs.existsSync(candidate)) return candidate;
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
  ].filter(Boolean);
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const dirs = fs.readdirSync(root).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse();
    for (const dir of dirs) {
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const full = path.join(root, dir, rel);
        if (fs.existsSync(full)) return full;
      }
    }
  }
  for (const candidate of [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]) if (fs.existsSync(candidate)) return candidate;
  throw new Error('No Chromium executable found; set CHROME_EXE');
}

const { chromium } = loadPlaywright();
const { startHarnessServer } = require(path.join(WORKSPACE, 'src', 'server', 'harness-server.cjs'));

const checks = [];
const shotFiles = [];
const temps = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(fn, timeoutMs, label) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) { lastError = error; }
    await sleep(100);
  }
  throw new Error(`timed out after ${timeoutMs} ms waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

async function check(name, fn) {
  try {
    const detail = await fn();
    checks.push({ name, ok: true, detail: detail || '' });
    process.stdout.write(`ok - ${name}\n`);
  } catch (error) {
    const message = String((error && error.stack) || error).split('\n').slice(0, 6).join(' | ');
    checks.push({ name, ok: false, error: message });
    process.stdout.write(`not ok - ${name}\n    ${message}\n`);
  }
}

async function shot(page, name) {
  const destination = path.join(RENDERS, name);
  await page.screenshot({ path: destination });
  const buffer = fs.readFileSync(destination);
  assert(buffer.length > 5000, `${name} looks empty (${buffer.length} bytes)`);
  assert(buffer.slice(1, 4).toString('ascii') === 'PNG', `${name} is not a PNG`);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  shotFiles.push({ file: name, bytes: buffer.length, width, height });
  return `${name} ${width}x${height} ${buffer.length}B`;
}

function tempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

async function withServer(options, fn) {
  const handle = await startHarnessServer(options);
  try {
    return await fn(handle);
  } finally {
    await handle.close();
  }
}

async function withPage(browser, contextOptions, url, fn) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('.order-row', { timeout: 15000 });
    return await fn(page, { pageErrors, consoleErrors });
  } finally {
    await context.close();
  }
}

async function metrics(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { x: box.x, y: box.y, top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width, height: box.height };
    };
    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      primary: rect('.primary-column'),
      secondary: rect('.secondary-column'),
      coarse: matchMedia('(pointer: coarse)').matches,
      anyCoarse: matchMedia('(any-pointer: coarse)').matches,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      ua: navigator.userAgent,
      platformText: document.getElementById('platform-name') ? document.getElementById('platform-name').textContent : null,
      archive: document.querySelector('[data-field="archive-root"]') ? document.querySelector('[data-field="archive-root"]').textContent : null,
      footer: document.querySelector('.desk-footer') ? document.querySelector('.desk-footer').textContent : null,
      brief: document.querySelector('.brief-facts') ? document.querySelector('.brief-facts').textContent : null,
      profile: document.querySelector('[data-field="platform-target"]') ? document.querySelector('[data-field="platform-target"]').textContent : null,
      orderCount: document.querySelectorAll('.order-row').length,
    };
  });
}

async function controlSizes(page, selectors) {
  return page.evaluate((list) => {
    const rows = [];
    for (const selector of list) {
      for (const node of document.querySelectorAll(selector)) {
        const box = node.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) continue;
        rows.push({ selector, label: (node.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 36), h: Math.round(box.height * 10) / 10, w: Math.round(box.width * 10) / 10 });
      }
    }
    return rows;
  }, selectors);
}

function assertTouchSizes(rows) {
  assert(rows.length > 0, 'no visible controls were measured');
  const small = rows.filter((row) => row.h < 43.5);
  assert(small.length === 0, `controls below 44 CSS px everywhere in coarse-pointer mode: ${JSON.stringify(small.slice(0, 5))}`);
}

function assertNoOverflow(m, where) {
  assert(m.scrollWidth <= m.innerWidth + 1, `${where}: horizontal overflow ${m.scrollWidth}px > viewport ${m.innerWidth}px`);
}

function assertPngFile(render, name) {
  const saved = shotFiles.find((entry) => entry.file === name);
  assert(saved && saved.width >= 300 && saved.height >= 300, 'screenshot missing ' + name);
  assert(typeof render === 'string' && render.includes(name), 'screenshot return value missing ' + name);
}

async function main() {
  const executablePath = findChromium();
  const browser = await chromium.launch({ headless: true, executablePath });
  process.stdout.write(`browser ${browser.version()} | ${executablePath}\n`);
  process.stdout.write(`workspace ${WORKSPACE}\n`);

  try {
    /* 1. wide Windows desktop */
    await check('ui: Windows 1440px is a two-column board with Windows profile facts and no overflow', async () => {
      const home = tempDir('sundial-ui-win-');
      return withServer({ target: 'win32', env: { USERPROFILE: path.join(home, 'profile'), APPDATA: path.join(home, 'roaming'), LOCALAPPDATA: path.join(home, 'local') } }, async (handle) => {
        return withPage(browser, { viewport: { width: 1440, height: 940 }, deviceScaleFactor: 1, colorScheme: 'dark' }, handle.url, async (page, contextLog) => {
          const m = await metrics(page);
          assert(m.orderCount === 12, `expected 12 seed orders, saw ${m.orderCount}`);
          assert(m.platformText === 'Windows desktop', `platform chip was ${JSON.stringify(m.platformText)}`);
          assert(m.archive && m.archive.endsWith('\\SundialDesk\\Archive'), `Windows archive root missing: ${JSON.stringify(m.archive)}`);
          assert(m.archive.includes(path.basename(home)), 'archive root must come from the injected USERPROFILE/LOCALAPPDATA');
          assert(m.footer.includes('Ctrl'), 'footer should advertise Ctrl shortcut');
          assert(m.brief && m.brief.includes('Windows') && m.brief.includes('CRLF route sheets'), `brief should state the Windows/CRLF profile: ${JSON.stringify(m.brief)}`);
          assert(m.primary && m.secondary && m.secondary.x > m.primary.x + 300, 'expected side-by-side primary and secondary columns');
          assertNoOverflow(m, 'win32 1440');
          assert(contextLog.pageErrors.length === 0, `page errors: ${contextLog.pageErrors.join(' ; ')}`);
          assert(contextLog.consoleErrors.length === 0, `console errors: ${contextLog.consoleErrors.join(' ; ')}`);
          const render = await shot(page, '01_wide_win32_1440.png');
          assertPngFile(render, '01_wide_win32_1440.png');
          return `${render}; scrollWidth=${m.scrollWidth}/${m.innerWidth}`;
        });
      });
    });

    /* 2. compact width: one column */
    await check('ui: 900px window reflows to a single column without horizontal scrolling', async () => {
      return withServer({ target: 'win32' }, async (handle) => {
        return withPage(browser, { viewport: { width: 900, height: 800 }, deviceScaleFactor: 1, colorScheme: 'dark' }, handle.url, async (page) => {
          const m = await metrics(page);
          assertNoOverflow(m, '900px window');
          assert(m.secondary.top >= m.primary.bottom - 4, `secondary column should sit below (top ${m.secondary.top} vs primary bottom ${m.primary.bottom})`);
          assert(m.secondary.x < m.primary.x + 50, 'a 900px window should not keep the wide two-column grid');
          const render = await shot(page, '02_compact_900.png');
          assertPngFile(render, '02_compact_900.png');
          return `${render}; scrollWidth=${m.scrollWidth}/${m.innerWidth}`;
        });
      });
    });

    /* 3. phone-sized touch: tap, stage, dispatch, export, dialog focus */
    await check('ui: 390px touch context stacks, has 44px targets, stages/dispatches SD-1406 and exports a real CRLF file', async () => {
      return withServer({ target: 'win32' }, async (handle) => {
        return withPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' }, handle.url, async (page, contextLog) => {
          const m = await metrics(page);
          assertNoOverflow(m, '390px touch');
          assert(m.coarse === true, 'a touch context must report a coarse pointer');
          assert(m.secondary.top >= m.primary.bottom - 4, '390px layout must be a single column');
          assertTouchSizes(await controlSizes(page, ['.filter-chip', '.btn', '.order-open']));
          const first = await shot(page, '03_mobile_390_initial.png');
          assertPngFile(first, '03_mobile_390_initial.png');

          await page.locator('.order-row[data-order-id="SD-1406"] .order-open').tap();
          await page.waitForSelector('.order-detail');
          const detailSizes = await controlSizes(page, ['.courier-option', '.icon-btn']);
          assert(detailSizes.some((row) => row.selector === '.courier-option'), 'courier options should be visible after selecting SD-1406');
          assertTouchSizes(detailSizes);
          const second = await shot(page, '04_mobile_390_order_open.png');
          assertPngFile(second, '04_mobile_390_order_open.png');

          await page.locator('[data-assign-courier="CO-02"]').tap();
          await page.waitForSelector('.order-row[data-order-id="SD-1406"][data-state="staged"]', { timeout: 5000 });
          const third = await shot(page, '05_mobile_390_staged.png');
          assertPngFile(third, '05_mobile_390_staged.png');
          await page.locator('.order-row[data-order-id="SD-1406"] [data-action="dispatch-order"]').tap();
          await page.waitForSelector('.order-row[data-order-id="SD-1406"][data-state="on-the-road"]', { timeout: 5000 });
          assert(handle.desk.snapshot().stats.onTheRoad === 4, 'desk snapshot should now have 4 orders on the road');

          await page.locator('[data-action="export-route"]').tap();
          await page.waitForSelector('.overlay-panel[data-sheet-mode="exported"]', { timeout: 5000 });
          await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'sheet-close', null, { timeout: 3000 });
          const sheetText = await page.locator('#sheet-source').textContent();
          assert(sheetText.includes('SD-1406') && sheetText.includes('CO-02') && sheetText.includes('run_no'), 'exported sheet source should contain the new run');
          const exportState = await (await fetch(handle.url + 'api/export-state')).json();
          assert(exportState.lastExport && exportState.lastExport.lineEnding === 'CRLF', 'win32 export must report CRLF');
          const written = path.join(handle.exportDir, exportState.lastExport.filename);
          assert(fs.existsSync(written), 'route sheet was not written to the export directory');
          const writtenText = fs.readFileSync(written, 'utf8');
          assert(writtenText.endsWith('\r\n') && writtenText.includes('SD-1406'), 'written win32 file must be CRLF and contain SD-1406');
          const fourth = await shot(page, '06_mobile_390_sheet.png');
          assertPngFile(fourth, '06_mobile_390_sheet.png');

          for (let i = 0; i < 10; i += 1) {
            await page.keyboard.press('Tab');
            const inside = await page.evaluate(() => !!(document.activeElement && document.activeElement.closest('.overlay-panel')));
            assert(inside, `Tab #${i + 1} escaped the open route-sheet dialog`);
          }
          for (let i = 0; i < 4; i += 1) {
            await page.keyboard.press('Shift+Tab');
            const inside = await page.evaluate(() => !!(document.activeElement && document.activeElement.closest('.overlay-panel')));
            assert(inside, `Shift+Tab #${i + 1} escaped the open route-sheet dialog`);
          }
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('.overlay-panel'), null, { timeout: 3000 });
          const focusAfter = await page.evaluate(() => document.activeElement && document.activeElement.id);
          assert(focusAfter === 'app', `Escape should return focus to #app, got ${JSON.stringify(focusAfter)}`);
          assert(contextLog.pageErrors.length === 0, `page errors: ${contextLog.pageErrors.join(' ; ')}`);
          return `${first}; ${second}; ${third}; ${fourth}; export bytes=${fs.statSync(written).size}`;
        });
      });
    });

    /* 4. touch on a tablet-width desktop window */
    await check('ui: 820px coarse-pointer window keeps 44px targets and no overflow', async () => {
      return withServer({ target: 'win32' }, async (handle) => {
        return withPage(browser, { viewport: { width: 820, height: 900 }, deviceScaleFactor: 1.5, hasTouch: true, colorScheme: 'dark' }, handle.url, async (page) => {
          const m = await metrics(page);
          assert(m.coarse === true, '820px hasTouch context must report coarse pointer');
          assertNoOverflow(m, '820px touch desktop');
          assertTouchSizes(await controlSizes(page, ['.filter-chip', '.btn', '.order-open']));
          const render = await shot(page, '07_touch_desktop_820.png');
          assertPngFile(render, '07_touch_desktop_820.png');
          return `${render}; scrollWidth=${m.scrollWidth}/${m.innerWidth}`;
        });
      });
    });

    /* 5. macOS profile: real Meta shortcut, Ctrl ignored, LF export */
    await check('ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF', async () => {
      const home = tempDir('sundial-ui-mac-');
      return withServer({ target: 'darwin', env: { HOME: home } }, async (handle) => {
        return withPage(browser, { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, colorScheme: 'dark' }, handle.url, async (page) => {
          const m = await metrics(page);
          assert(m.platformText === 'macOS desktop', `platform chip was ${JSON.stringify(m.platformText)}`);
          assert(m.archive && m.archive.includes('Library/Application Support/SundialDesk/Archive'), `macOS archive root wrong: ${JSON.stringify(m.archive)}`);
          assert(m.archive.startsWith(home), 'macOS archive root must use the injected HOME');
          assert(m.footer.includes('⌘'), 'footer must advertise the Command shortcut');
          assert(m.brief && m.brief.includes('macOS') && m.brief.includes('LF route sheets'), `brief must advertise the macOS/LF profile: ${JSON.stringify(m.brief)}`);
          assert(m.profile.includes('darwin'), `profile footer should say darwin, got ${JSON.stringify(m.profile)}`);
          assertNoOverflow(m, 'macOS 1280');
          const render = await shot(page, '08_desktop_macos_1280.png');
          assertPngFile(render, '08_desktop_macos_1280.png');

          await page.click('.order-row[data-order-id="SD-1404"] .order-open');
          await page.waitForSelector('.order-detail');
          await page.keyboard.press('Control+Enter');
          await sleep(450);
          const stillStaged = await page.getAttribute('.order-row[data-order-id="SD-1404"]', 'data-state');
          assert(stillStaged === 'staged', `Ctrl+Enter must not dispatch on macOS (state ${stillStaged})`);
          await page.keyboard.press('Meta+Enter');
          await page.waitForSelector('.order-row[data-order-id="SD-1404"][data-state="on-the-road"]', { timeout: 5000 });
          const dispatched = await shot(page, '09_desktop_macos_dispatched_1280.png');
          assertPngFile(dispatched, '09_desktop_macos_dispatched_1280.png');
          await page.keyboard.press('Meta+Enter');
          const exportState = await waitFor(async () => {
            const payload = await (await fetch(handle.url + 'api/export-state')).json();
            return payload.lastExport;
          }, 4000, 'Meta+Enter export on macOS');
          assert(exportState.lineEnding === 'LF', `macOS export should be LF, got ${exportState.lineEnding}`);
          const written = path.join(handle.exportDir, exportState.filename);
          const writtenText = fs.readFileSync(written, 'utf8');
          assert(!writtenText.includes('\r'), 'macOS route sheet file must not contain CR');
          assert(writtenText.includes('SD-1404'), 'macOS route sheet should include the newly dispatched order');
          return `${render}; ${dispatched}; export=${writtenText.length}B LF`;
        });
      });
    });

    /* 6. Linux profile: LF export via the button, XDG-ish defaults, Ctrl footer */
    await check('ui: Linux profile exposes the XDG archive path and exports LF from the UI button', async () => {
      const home = tempDir('sundial-ui-linux-');
      return withServer({ target: 'linux', env: { HOME: home } }, async (handle) => {
        return withPage(browser, { viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, colorScheme: 'dark' }, handle.url, async (page) => {
          const m = await metrics(page);
          assert(m.platformText === 'Linux desktop', `platform chip was ${JSON.stringify(m.platformText)}`);
          assert(m.archive && m.archive.includes('/.local/share/sundial-desk/archive'), `Linux archive root wrong: ${JSON.stringify(m.archive)}`);
          assert(m.archive.startsWith(home), 'Linux archive root must use the injected HOME');
          assert(m.footer.includes('Ctrl'), 'Linux footer must advertise Ctrl');
          assert(m.brief && m.brief.includes('Linux') && m.brief.includes('LF route sheets'), `brief must advertise the Linux/LF profile: ${JSON.stringify(m.brief)}`);
          assert(m.profile.includes('linux'), `profile footer should say linux, got ${JSON.stringify(m.profile)}`);
          await page.locator('[data-action="export-route"]').click();
          await page.waitForSelector('.overlay-panel[data-sheet-mode="exported"]', { timeout: 5000 });
          const facts = await page.locator('.sheet-facts').textContent();
          assert(facts.includes('Line endings: LF'), `sheet facts should say LF, got ${JSON.stringify(facts)}`);
          const exportState = await (await fetch(handle.url + 'api/export-state')).json();
          assert(exportState.lastExport && exportState.lastExport.lineEnding === 'LF', 'linux export must report LF');
          const written = path.join(handle.exportDir, exportState.lastExport.filename);
          const writtenText = fs.readFileSync(written, 'utf8');
          assert(!writtenText.includes('\r') && writtenText.includes('SD-1401'), 'linux route sheet must be LF-only');
          const render = await shot(page, '10_desktop_linux_1280.png');
          assertPngFile(render, '10_desktop_linux_1280.png');
          return `${render}; export=${writtenText.length}B LF`;
        });
      });
    });

    /* 7. manifest dialog: initial focus, focus trap, invalid error lines, valid import */
    await check('ui: manifest dialog traps focus, reports invalid rows by line, then imports SD-1413', async () => {
      return withServer({ target: 'win32' }, async (handle) => {
        return withPage(browser, { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, colorScheme: 'dark' }, handle.url, async (page) => {
          await page.locator('[data-action="open-manifest"]').click();
          await page.waitForSelector('#manifest-input');
          await waitFor(async () => (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'manifest-input', 3000, 'manifest textarea focus');
          for (let i = 0; i < 8; i += 1) {
            await page.keyboard.press('Tab');
            const inside = await page.evaluate(() => !!(document.activeElement && document.activeElement.closest('.overlay-panel')));
            assert(inside, `manifest Tab #${i + 1} escaped the dialog`);
          }
          await page.keyboard.press('Shift+Tab');
          assert(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest('.overlay-panel'))), 'Shift+Tab escaped the manifest dialog');

          const bad = 'id,zone,customer,window,parcels,kg,note\nSD-1501,Atlantis,Al,09:00-10:00,2,4,ok\nSD-1502,Old Mill,,12:00-11:00,9,-1,\n';
          await page.fill('#manifest-input', bad);
          await page.locator('[data-action="submit-manifest"]').click();
          await page.waitForSelector('[data-manifest-errors]', { timeout: 5000 });
          const errorText = await page.locator('.manifest-problems').textContent();
          assert(errorText.includes('Line 2') && errorText.includes('Line 3'), `error list should name lines 2 and 3: ${JSON.stringify(errorText.slice(0, 200))}`);
          assert(handle.desk.snapshot().stats.total === 12, 'invalid manifest must not import any row');
          const badRender = await shot(page, '11_manifest_errors_1280.png');
          assertPngFile(badRender, '11_manifest_errors_1280.png');

          const good = 'id,zone,customer,window,parcels,kg,note\nSD-1413,Glasshouse,"Pelham Ceramics",09:00-10:30,1,4.5,"Fragile. ""This side up"".\nUse lift."\n';
          await page.fill('#manifest-input', good);
          await page.locator('[data-action="submit-manifest"]').click();
          await page.waitForSelector('.manifest-result', { timeout: 5000 });
          const resultText = await page.locator('.manifest-result').textContent();
          assert(resultText.includes('Imported 1 order') && resultText.includes('SD-1413'), `import result wrong: ${JSON.stringify(resultText)}`);
          assert(handle.desk.snapshot().stats.total === 13, 'valid manifest should add exactly one order');
          assert(handle.desk.snapshot().orders.find((order) => order.id === 'SD-1413').note === 'Fragile. "This side up".\nUse lift.', 'quoted newline note should survive import');
          assert(await page.locator('.order-row').count() === 13, 'UI list should show 13 orders after import');
          const goodRender = await shot(page, '12_manifest_imported_1280.png');
          assertPngFile(goodRender, '12_manifest_imported_1280.png');
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('.overlay-panel'), null, { timeout: 3000 });
          const focusAfter = await page.evaluate(() => document.activeElement && document.activeElement.id);
          assert(focusAfter === 'app', `Escape should return focus to #app after manifest, got ${JSON.stringify(focusAfter)}`);
          return `${badRender}; ${goodRender}; total=${handle.desk.snapshot().stats.total}`;
        });
      });
    });

    /* 8. narrow window with a desktop UA + reduced motion: width and preference driven */
    await check('ui: 390px with a desktop UA still reflows, and prefers-reduced-motion removes transitions', async () => {
      return withServer({ target: 'win32' }, async (handle) => {
        return withPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false, isMobile: false, reducedMotion: 'reduce', colorScheme: 'dark' }, handle.url, async (page) => {
          const m = await metrics(page);
          assert(m.ua.includes('Windows NT'), 'this context should keep a desktop UA');
          assert(m.coarse === false, 'mouse context should not report coarse pointer');
          assert(m.reduced === true, 'reduced-motion media query should match');
          assertNoOverflow(m, '390px desktop pointer');
          assert(m.secondary.top >= m.primary.bottom - 4, '390px with desktop UA must still stack by width, not by UA');
          const durations = await page.evaluate(() => ['.btn', '.filter-chip', '.card'].map((selector) => getComputedStyle(document.querySelector(selector)).transitionDuration));
          assert(durations.every((value) => parseFloat(value) === 0), `reduced motion should zero transitions, got ${JSON.stringify(durations)}`);
          const render = await shot(page, '13_narrow_desktop_pointer_reduced.png');
          assertPngFile(render, '13_narrow_desktop_pointer_reduced.png');
          return `${render}; ua=desktop; transitions=${JSON.stringify(durations)}`;
        });
      });
    });

    /* 9. wide viewport with an iPhone UA must keep the desktop layout (no UA sniffing) */
    await check('ui: 1440px with an iPhone UA keeps the two-column desktop layout (capability, not UA)', async () => {
      return withServer({ target: 'win32' }, async (handle) => {
        return withPage(browser, {
          viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, colorScheme: 'dark',
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        }, handle.url, async (page) => {
          const m = await metrics(page);
          assert(m.ua.includes('iPhone'), 'this context should carry an iPhone UA');
          assert(m.innerWidth >= 1400, `expected a 1440 wide layout viewport, got ${m.innerWidth}`);
          assert(m.secondary.x > m.primary.x + 300, 'wide iPhone-UA window must keep the two-column layout');
          assertNoOverflow(m, 'wide iPhone UA');
          const render = await shot(page, '14_wide_iphone_ua_1440.png');
          assertPngFile(render, '14_wide_iphone_ua_1440.png');
          return `${render}; innerWidth=${m.innerWidth}`;
        });
      });
    });
  } finally {
    await browser.close();
    for (const dir of temps) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }

  const passed = checks.filter((item) => item.ok).length;
  const failed = checks.length - passed;
  const summary = {
    workspace: WORKSPACE,
    generatedAt: new Date().toISOString(),
    node: process.version,
    renders: shotFiles,
    checks,
    totals: { total: checks.length, pass: passed, fail: failed },
  };
  fs.writeFileSync(RESULT_FILE, JSON.stringify(summary, null, 2), 'utf8');
  process.stdout.write(`UI_RESULT ${JSON.stringify({ file: RESULT_FILE, ...summary.totals, renders: shotFiles.length })}\n`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  const summary = {
    workspace: WORKSPACE, generatedAt: new Date().toISOString(), node: process.version, renders: shotFiles, checks,
    fatal: String((error && error.stack) || error), totals: { total: checks.length, pass: checks.filter((item) => item.ok).length, fail: checks.filter((item) => !item.ok).length + 1 },
  };
  try { fs.writeFileSync(RESULT_FILE, JSON.stringify(summary, null, 2), 'utf8'); } catch { /* ignore */ }
  process.stderr.write(`UI_FATAL ${String((error && error.stack) || error)}\n`);
  process.exitCode = 1;
});
