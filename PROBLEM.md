# 20947 — Sundial Courier Desk: cross-platform Electron dispatch board

**Order:** B5 跨端适配 · Electron 桌面端 · 专家 · #11934 ($110)
**Starting workspace:** [`initial/workspace/`](initial/workspace/) · **Reference solution:** [`solution/workspace/`](solution/workspace/) · **Verifier:** [`verifier/verifier.py`](verifier/verifier.py)

---

## 1. Scenario

Sundial Courier Co-op runs a small bicycle-courier dispatch board, "Sundial Courier
Desk". It is an offline desktop tool: one window, no network, no accounts. The
product launched as a **Windows-only** Electron app; the co-op now has dispatchers on
macOS and Linux laptops, and they also use small windows and touch screens. Your job
is the **cross-platform adaptation** of the existing app without breaking what
already works.

The starting workspace is a complete, runnable Windows-only version of the desk.
Everything about the dispatch domain is already there and covered by baseline tests.
What is missing is the part of the product that assumes "Windows desktop, mouse,
wide window".

The fictional company, couriers, customers and orders are original sample data.
There is no network dependency and no real customer data.

## 2. Starting workspace

```
initial/workspace/
  package.json                      Node >= 22, electron devDependency, npm scripts
  electron/main.cjs, preload.cjs    hardened Electron window + context bridge (already wired)
  src/api.cjs                       public API: createDesk, resolvePlatform, SUPPORTED
  src/core/desk.cjs                 desk use-cases, capacity checks, snapshots
  src/core/manifest.cjs             RFC 4180-ish CSV reader + manifest validator
  src/core/route-sheet.cjs          route sheet CSV encoder
  src/core/errors.cjs               DeskError + JSON error payloads
  src/data/seed.json                12 orders, 4 couriers (fictional)
  src/platform/adapter.cjs          the Windows-only platform profile (the main gap)
  src/renderer/{index.html,app.js,style.css}   dependency-free renderer (desktop layout)
  src/server/harness-server.cjs     Node HTTP preview bridge used by automated Chromium checks
  src/storage/file-store.cjs        atomic JSON persistence
  test/baseline.test.cjs            5 baseline tests (must stay green)
  README.md                         how to run the starting app
```

Run it:

```powershell
node --test test/baseline.test.cjs
node src/server/harness-server.cjs --target win32 --port 0   # prints SUNDIAL_READY {...url...}
npm start                                                     # Electron shell (needs npm install)
```

## 3. What already works and must not regress

The following behaviour is the product. The reference solution keeps it and the
verifier re-checks all of it; you may move code, but the observable contract stays.

**Desk methods** (`createDesk({ target, env, store })` returns `{ invoke, subscribe,
profile, snapshot }`; `invoke(method, payload)` returns `{ ok: true, data }` or
`{ ok: false, error: { code, message, details? } }`):

| method | behaviour |
| --- | --- |
| `desk.bootstrap` | full snapshot: schema, coopName, dispatchDate, restored, orders, couriers, platform, stats |
| `order.assign` | assign a not-yet-dispatched order to a courier. Capacity is checked on **both** `parcels` and `kg` and includes every order already assigned to that courier. Rejects with `CAPACITY_EXCEEDED` (details: `courierId`, `breaches`, `wouldLoad`, `capacity`) without mutating state. Same courier is a no-op `{ changed:false }`. Dispatched orders → `ALREADY_DISPATCHED`. Unknown order → `ORDER_NOT_FOUND`; unknown courier → `COURIER_NOT_FOUND`. |
| `order.unassign` | release a staged order back to the unassigned queue; dispatched → `ALREADY_DISPATCHED`; unassigned is a no-op |
| `order.dispatch` | only a staged order can be dispatched (`NOT_STAGED` otherwise); assigns the next `dispatchOrder`; already dispatched → `ALREADY_DISPATCHED` |
| `manifest.import` | parse a CSV manifest with header exactly `id,zone,customer,window,parcels,kg,note`; accept LF, CRLF, lone CR and a UTF-8 BOM; quoted fields may contain commas, doubled quotes and embedded newlines. Validate **every** row before importing anything. Any invalid row → `MANIFEST_INVALID` with `details.problems[]` entries `{line, field, message}` (line numbers refer to the source text). Valid rows are all appended except ids already on the board (reported in `skipped`) or duplicates inside the file (first wins, reported in `inFileDuplicates`). |
| `route.export` | if nothing is dispatched → `NOTHING_DISPATCHED`. Otherwise a UTF-8 CSV: header `run_no,order_id,courier,zone,window,parcels,kg,note`; only dispatched orders, sorted by `dispatchOrder`; `run_no` from 1; `kg` with one decimal. RFC 4180 quoting: fields containing `,`, `"`, CR or LF are quoted, inner quotes doubled. Returns `{ filename: 'route-sheet-<dispatchDate>.csv', csv, lineEnding, path, runs, bytes }`. |
| unknown method | `{ ok:false, error:{ code:'UNKNOWN_METHOD' } }` (never throw across `invoke`) |

Seed expectations: 12 orders, 4 couriers; orders SD-1401..SD-1403 are already
dispatched on runs 1–3; SD-1404 and SD-1405 are staged; 7 orders need a courier;
totals 105.4 kg. The known capacity examples: SD-1406 (3 parcels, 14.0 kg) does not
fit CO-04 (would be 5 parcels and 22.6 kg against 3 parcels / 20 kg); CO-02 has
room for it. SD-1402's note contains double quotes and must round-trip as
`"Chilled box (2-8 C). ""Kitchen door"" on the east side."`.

**Persistence:** when a `store` (`createFileStore(path)` → `{load, save, filePath}`)
is injected, every successful mutation is saved atomically; a new desk with the same
store restores state and reports `restored: true`. A corrupt JSON snapshot must not
crash the desk; it starts from the seed and reports `restored: false`.

**Electron shell:** `electron/main.cjs` owns the window and the IPC; `preload.cjs`
exposes exactly `window.sundialDesktop` with `invoke(method, payload)`,
`onState(listener)`, `revealRoute(filename)`. The window must keep
`contextIsolation: true`, `nodeIntegration: false` and a preload bridge. The
renderer must work through this bridge when present and fall back to the Node HTTP
preview bridge (`/api/invoke`) otherwise. Do not change the public method names or
the `window.sundialDesktop` contract.

## 4. What you must add

### 4.1 Platform profile (Windows, macOS, Linux)

`resolvePlatform(target, env)` in `src/platform/adapter.cjs` must return the full
profile for all three targets from the **injected** env object only (never read
`process.env` inside it; `createDesk({target, env})` passes the environment in).
`SUPPORTED` must be `['win32', 'darwin', 'linux']` (any order), `hostTarget(platform)`
maps a supported `process.platform` value to itself, and `publicPlatform(profile)` is
the subset the UI sees (`target, label, configRoot, archiveRoot, lineEnding` as
`'CRLF'|'LF'`, `pathSeparator, primaryModifier, shortcutLabel, shortcutText,
revealLabel`).

| | Windows `win32` | macOS `darwin` | Linux `linux` |
| --- | --- | --- | --- |
| required env | `USERPROFILE` | `HOME` | `HOME` |
| config root | `APPDATA\SundialDesk`, or `USERPROFILE\AppData\Roaming\SundialDesk` if `APPDATA` is unset/blank | `<HOME>/Library/Application Support/SundialDesk` | `XDG_CONFIG_HOME` if it is an absolute POSIX path, else `<HOME>/.config`; then `/sundial-desk` |
| archive root | `LOCALAPPDATA\SundialDesk\Archive`, or `USERPROFILE\AppData\Local\SundialDesk\Archive` if unset/blank | `<configRoot>/Archive` | `XDG_DATA_HOME` if absolute, else `<HOME>/.local/share`; then `/sundial-desk/archive` |
| `label` | `Windows` | `macOS` | `Linux` |
| `lineEnding` | `\r\n` | `\n` | `\n` |
| `pathSeparator` | `\` | `/` | `/` |
| `caseSensitive` | `false` | `false` | `true` |
| `primaryModifier` | `ctrl` | `meta` | `ctrl` |
| `shortcutLabel` / `shortcutText` | `Ctrl` / `Ctrl + Enter` | `⌘` / `⌘ + Enter` | `Ctrl` / `Ctrl + Enter` |
| `revealLabel` | `Show in Explorer` | `Reveal in Finder` | `Show in Files` |

Errors: unsupported target → `PlatformConfigError` with `code:'UNSUPPORTED_TARGET'`;
missing/blank required variable → `code:'MISSING_ENVIRONMENT'`. Windows/macOS/Linux
values must be derived from whatever `env` is passed (tests use randomized temporary
homes), never from hard-coded demo paths.

`createDesk` without a target uses `hostTarget(process.platform)` and the real
environment. Distinct desks must not share state.

### 4.2 Route sheet and archive path follow the profile

`route.export` must use `profile.lineEnding` between and after records: CRLF on
Windows, LF on macOS/Linux (no stray `\r`). The returned `path` is
`archiveRoot + pathSeparator + filename`, and `lineEnding` is `'CRLF'` or `'LF'`.
`src/core` must not hard-code `\r\n`, `\\`, `Ctrl`, `Explorer` or Windows folders.
`src/server/harness-server.cjs --target ...` must accept all three targets; when
`startHarnessServer({target, env})` is used, the supplied `env` wins over the
preview default homes (the HTTP preview for darwin/linux defaults to
`/Users/sundial-preview` and `/home/sundial-preview` and says it is a simulated
profile in the footer).

### 4.3 Renderer: adapt by capability, not by user agent

- **Window width:** no horizontal page scrolling from 390 px to 1440 px and beyond.
  The wide layout is two columns (primary board + courier roster aside); at compact
  widths (~900 px and below, breakpoint of your choice around 1080–1120 px) it
  becomes one column with the roster below the board. Long paths (`archiveRoot`) and
  long notes wrap instead of stretching a grid cell.
- **Pointer capability:** with a coarse pointer (`(pointer: coarse)` /
  `(any-pointer: coarse)`, e.g. `hasTouch: true`) interactive targets are at least
  **44 CSS px tall**: filter chips, `.btn` buttons, order rows' open buttons,
  courier-option buttons, icon buttons and the toolbar inputs/select. The
  `#zone-select[data-touch="true"]` hook may be used. A mouse context keeps compact
  desktop sizing. Layout must not change because of the UA string: a 390 px window
  with a desktop UA still stacks; a 1440 px window with an iPhone UA still shows two
  columns.
- **Keyboard:** primary shortcut is **Ctrl+Enter** on Windows/Linux and **⌘+Enter**
  on macOS (read `platform.primaryModifier`; do not hard-code ctrl for every
  target). With a staged order selected, the shortcut dispatches it; otherwise when
  there are orders on the road it exports the route sheet. On macOS `Ctrl+Enter`
  must do nothing. `Escape` closes a dialog/overlay (then clears the selection);
  `Tab`/`Shift+Tab` stay inside an open dialog (route sheet or manifest) and closing
  an overlay returns focus to the page / route preview.
- **Dialogs:** route sheet and manifest overlays are `role="dialog"`,
  `aria-modal="true"`, labelled by their title; focus moves into the dialog on open.
  The manifest dialog focuses its textarea first, keeps the typed text when a
  validation error is shown, lists each problem with its line number, and on a
  valid manifest closes nothing but reports `Imported N order(s): ...` and updates
  the list (e.g. 13 rows after importing SD-1413).
- **Reduced motion:** with `prefers-reduced-motion: reduce`, transitions are zeroed.
- Touch + narrow flows must work end to end: tap an unassigned order (SD-1406),
  choose CO-02, dispatch it, export the route sheet (CRLF file written by the
  harness) and show its source in the dialog; on Linux/darwin profiles the exported
  source and the file on disk use LF.
- Do not use `navigator.userAgent` sniffing. The existing renderer uses
  `matchMedia` capability queries; keep it that way.

### 4.4 Electron desktop shell

Keep the hardened shell working after the adapter changes:
`electron/main.cjs` resolves the host profile through the adapter, creates the
window with `contextIsolation: true`, `nodeIntegration: false`, a preload bridge and
sandbox, wires `sundial:invoke` / `sundial:state` / `sundial:reveal`, writes the
exported sheet into `profile.archiveRoot`, and denies in-window navigation/new
windows. `electron/preload.cjs` exposes only the three verbs above. All JS files,
including the Electron ones, must pass `node --check`.

### 4.5 Constraints

- Node **22** (the verifier was run with v22.22.1). The renderer is plain
  HTML/CSS/JS (no framework, no network).
- Do not edit anything under `verifier/`. You may add tests, but the verifier uses
  its own independent suites.
- The starting `test/baseline.test.cjs` must keep passing; add tests if useful.
- Do not add runtime dependencies to `src/` — Node built-ins only are needed.
- Keep the output deterministic and offline: no telemetry, no network.

## 5. Acceptance

The independent verifier runs two suites against your workspace:

1. **Contract suite** — `node --test --test-reporter=tap verifier/tests/contract.test.cjs`
   (12 tests): all three platform profiles from injected/randomized env, missing-env
   and unsupported-target errors, three coexisting desks, route export line
   endings/paths/filenames/quoting, capacity + staging rules, manifest validation
   and line numbers, persistence round-trip and corrupt-file recovery, HTTP preview
   bridge for all targets, syntax + Electron shell security checks.
2. **Chromium UI suite** — Playwright-driven real Chromium against your Node preview
   bridge (9 checks, 14 PNG screenshots): 1440 px Windows layout, 900 px reflow,
   390 px touch flow (tap → stage → dispatch → export → dialog focus trap → Escape),
   820 px touch desktop, macOS ⌘ shortcut (and Ctrl ignored) + LF export, Linux LF
   export from the button, manifest dialog errors/import, 390 px desktop-UA + reduced
   motion, 1440 px iPhone-UA layout. Checks that a dialog cannot be escaped by Tab,
   no horizontal overflow, and 44 px touch targets are included.

Reference solution result: **12/12 contract, 9/9 UI, 14 PNG → PASS**.
A different correct implementation (`variants/alternative_table_driven`) also
passes. The starting workspace and three negative variants fail. Details:
[`verifier/reports/matrix.md`](verifier/reports/matrix.md) and
[`verifier/reports/REPORT.md`](verifier/reports/REPORT.md).

## 6. Environment honesty / out of scope

- Electron 28.3.3's `electron.exe --version` runs on the authoring host (it printed
  `v18.18.2`), but launching the app window crashed on this machine during the
  drafting phase. **No Electron window, macOS machine or Linux machine was used for
  acceptance.** Electron is covered by `node --check` + static shell assertions; the
  cross-platform UI evidence comes from Chromium contexts driven against the Node
  HTTP preview bridge with the same renderer and the same desk core. Darwin/Linux
  profiles are simulated with injected `HOME` paths and the preview's
  "Local preview bridge · Node HTTP harness" footer label.
- No installers, code signing, auto-update, native menus/dock integration, or real
  OS-level file-association behaviour are in scope. Do not claim them.
