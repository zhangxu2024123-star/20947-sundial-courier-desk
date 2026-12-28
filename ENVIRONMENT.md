# ENVIRONMENT 鈥?20947 Sundial Courier Desk

Measured on the authoring/verification machine on **2026-12-28** (Asia/Shanghai).

## Host and toolchain actually used

| item | value |
| --- | --- |
| OS | Microsoft Windows 10 涓撲笟鐗?10.0.19045 (build 19045), x64 |
| Node | **v22.22.1** at `C:\Program Files\nodejs\node.exe` (npm 10.9.4) |
| Python | 3.7.7 at `C:\Users\ZhangXu\AppData\Local\Programs\Python\Python37\python.exe` |
| Test runner | built-in `node --test --test-reporter=tap` (no test framework dependency) |
| Browser | Playwright-driven Chromium **151.0.7922.34** (`chromium-1234/chrome-win64/chrome.exe` under `%LOCALAPPDATA%\ms-playwright`) |
| Playwright | `playwright-core` 1.58.2 (located through `PW_CORE`; auto-detected from a local install if not set) |
| Electron | runtime 28.3.3 present under `b2_20261228_am/_runtime/electron-28.3.3-win32-x64` 鈥?**not used for acceptance** (see below) |

Environment variables used only for locating tools (none are secrets):

```powershell
$env:PW_CORE   = 'D:\vueTemp\node\node_global\node_modules\openclaw\node_modules\playwright-core'
$env:CHROME_EXE = 'C:\Users\Zhangxu\AppData\Local\ms-playwright\chromium-1234\chrome-win64\chrome.exe'
```

`verifier.py` auto-detects both (`find_pw_core()`, `find_chrome()`), so on this machine
`python verifier/run_matrix.py` works without setting them. On another machine set
`PW_CORE` to an installed `playwright-core` directory and `CHROME_EXE` to a Chromium
or Chrome executable; `SUNDIAL_NODE` can point at another Node 22 binary.

## How the evidence was produced (real commands)

```powershell
cd b2_20261228_am\20947
python verifier\run_matrix.py
# equivalent single runs:
python verifier\verifier.py --workspace solution\workspace --label reference `
    --out-dir verifier\reports\reference --renders renders
python verifier\verifier.py --workspace initial\workspace --label initial `
    --out-dir verifier\reports\initial --renders verifier\reports\initial\renders
```

`run_matrix.py` executes, in order: `reference` 鈫?`initial` 鈫?`alternative_table_driven`
鈫?`negative_legacy_windows_only` 鈫?`negative_incomplete_renderer` 鈫?`negative_hardcoded_profiles`. It took **49.81 s** in the final run (an earlier identical run took 81.32 s) on 2026-12-28; all six expectations
were met. Per-candidate results: [verifier/reports/matrix.json](verifier/reports/matrix.json).

For each candidate `verifier.py` runs exactly two processes from the candidate root:

1. `"<node>" --test --test-reporter=tap "<20947>/verifier/tests/contract.test.cjs"`
   with `SUNDIAL_WORKSPACE=<candidate>` (12 tests).
2. `"<node>" "<20947>/verifier/tests/ui.chromium.test.cjs"` with
   `SUNDIAL_WORKSPACE`, `SUNDIAL_RENDERS`, `SUNDIAL_UI_RESULT`, `PW_CORE`, `CHROME_EXE`
   (9 Chromium checks, 14 PNG for a correct candidate).

The candidate's own `test/` directory is never loaded by the verifier. The UI suite
starts the candidate's `src/server/harness-server.cjs` in-process for each scenario
(real HTTP on `127.0.0.1`, ephemeral port, a fresh scratch state dir per server) and
drives the real renderer through real Chromium contexts 鈥?not mocked DOM.

## Reference run (what the numbers mean)

- contract: exit 0, `# tests 12`, `# pass 12`, `# fail 0`
- UI: exit 0, 9 checks passed, 14 PNG files written to `renders/`
- browser context matrix for the 14 PNG:
  `1440x940@1` (Windows), `900x800@1` (compact), `390x844@2` mobile+touch
  (initial / order open / staged / exported sheet), `820x900@1.5` touch desktop,
  `1280x860@1` macOS (initial + dispatched), `1360x860@1` Linux,
  `1280x860@1` manifest errors + imported, `390x844@1` desktop UA + reduced motion,
  `1440x900@1` iPhone UA (two columns).
- PNG bytes, widths, heights are recorded in
  [verifier/reports/reference/ui-checks.json](verifier/reports/reference/ui-checks.json)
  and re-readable from the PNG headers; e.g. `06_mobile_390_sheet.png` is 780x1688
  (390 CSS px at DPR 2), 213,723 bytes.

## Determinism / isolation

- Every adapter test builds a fresh `fs.mkdtempSync` directory and injects randomized
  `USERPROFILE` / `APPDATA` / `LOCALAPPDATA` / `HOME` / `XDG_*` values, so hard-coded
  demo paths or reading the real process env fail. Temp roots are removed on exit;
  the HTTP UI checks use fresh server scratch directories per scenario.
- No network resources, no CDN fonts, no remote images: the renderer loads only its
  own `app.js`, `style.css`, and same-origin `/api/invoke`.
- Tests write only inside their temp directories and the outputs named on the command
  line (`verifier/reports/**`, `renders/**`, `logs/**`).
- Rerunning `run_matrix.py` overwrites those evidence directories; the timings and
  PNG hashes may differ in bytes where screenshot antialiasing encodes differently,
  but check results and dimensions are stable.

## What is NOT verified (important)

- **Electron app window was not launched for acceptance.** `_runtime/electron-28.3.3-win32-x64/electron.exe --version`
  prints `v18.18.2` on this host, but launching the app crashed on this machine
  during the drafting phase (drafting-agent report, not re-attempted here). The
  final evidence therefore covers the Electron shell only by `node --check`,
  packaging presence, and static security assertions in the contract suite
  (`contextIsolation: true`, `nodeIntegration: false`, preload exists).
- **No macOS or Linux machine was used.** `darwin` and `linux` runs are the same
  Node core + same renderer driven through the preview harness with an injected
  `HOME` (and default preview homes for the CLI `--target` mode). The footer says
  `Local preview bridge 路 Node HTTP harness`; that is not a native OS claim.
- **No physical touch device, no screen reader.** Touch and coarse pointer are
  Chromium emulation (`isMobile`/`hasTouch`/`deviceScaleFactor`); accessibility is
  checked structurally (roles, aria-modal, focus trap, Escape focus return).
- **Electron packaging/installers/signing/auto-update** are out of scope.
- The runtime `electron-28.3.3` is listed as a devDependency only; `node_modules/` is
  excluded from this package and no install is needed for the verifier.

## Rerun checklist

1. `node --version` 鈫?v22.x (the reference logs say v22.22.1).
2. `python verifier/run_matrix.py` 鈫?final line `allExpectationsMet=True`; exit 0.
3. `verifier/reports/matrix.json` 鈫?four FAIL rows contain real failed check names
   (not crashes/timeouts); PASS rows show 12/12 and 9/9.
4. `renders/` 鈫?14 `.png`, all > 5 KB (validated PNG signature + IHDR dimensions).
5. `SHA256SUMS.txt` 鈫?verifies the package tree; zip hash file sits next to the zip.
