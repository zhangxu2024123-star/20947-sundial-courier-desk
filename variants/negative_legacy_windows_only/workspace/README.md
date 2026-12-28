# Sundial Courier Desk — reference solution workspace

An offline dispatch board for a fictional bicycle courier co-op. This is the
completed reference solution for the task in `../PROBLEM.md`.

- **No runtime dependencies.** Node 22 (`node:test`), plain HTML/CSS/JS.
- **Electron shell** (`electron/main.cjs`, `electron/preload.cjs`) uses a
  context-isolated bridge and the same `createDesk` API as everything else.
  Electron is listed only as a devDependency so `npm install` is optional for
  the Node and Chromium checks.
- **Node HTTP preview harness** (`src/server/harness-server.cjs`) serves the
  exact renderer over `127.0.0.1` for automated Chromium checks.

## Run

```powershell
node --test test/baseline.test.cjs          # core self-tests (Node 22)
node src/server/harness-server.cjs --target win32 --port 0
# prints: SUNDIAL_READY {"url":"http://127.0.0.1:PORT/", ...}

npm start                                   # Electron desktop shell (needs npm install + a working Electron)
```

`--target` accepts `win32`, `darwin` or `linux`. The browser preview pins the
platform profile: targets other than `win32` use a synthetic home
(`/Users/sundial-preview` or `/home/sundial-preview`) and are labelled as a
simulated profile in the footer ("Local preview bridge · Node HTTP harness").
That is an adaptation check, **not** a claim to run on macOS or Linux.

## Where the adaptation lives

| File | Role |
| --- | --- |
| `src/platform/adapter.cjs` | The only place that knows Windows/macOS/Linux vocabulary: config + archive roots, line ending, shortcut modifier, reveal label, case sensitivity. |
| `src/core/desk.cjs` | Takes `{target, env, store}`; snapshots carry the public platform profile; export path/EOL come from the profile. |
| `src/core/route-sheet.cjs` | RFC 4180 encoder; line ending is injected by the profile. |
| `src/core/manifest.cjs` | CSV parser accepting LF, CRLF, lone CR and BOM; validates every row before import. |
| `src/renderer/style.css` | Width-driven layout, `(pointer: coarse)` touch targets, reduced-motion support; paths wrap so no window scrolls sideways. |
| `src/renderer/app.js` | Uses `matchMedia` capability queries and the profile's primary modifier (Ctrl or ⌘); never sniffs the user agent. |
| `electron/main.cjs` | Desktop shell: window, single-instance lock, IPC, archive export, reveal-in-folder. |

## Known environment limits

Electron.exe crashes on the authoring machine before opening a window.
Electron code is syntax-checked only (`node --check`), not launched. The
acceptance evidence is the Node contract suite plus the Playwright Chromium
suite across viewports, keyboard and touch — see `../ENVIRONMENT.md` and
`../verifier/reports/REPORT.md`.
