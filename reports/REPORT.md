# Verifier REPORT — 20947 Sundial Courier Desk (cross-platform Electron desktop)

**Final verdict: reference solution PASS — contract 12/12, Chromium UI 9/9, 14 real PNG.**
Matrix `allExpectationsMet = true` across 6 candidates (reference + alternative PASS;
initial + three negative variants FAIL). Generated 2026-12-28T10:39:27Z in 49.81 s.

- Machine-readable results: [`matrix.json`](../verifier/reports/matrix.json), [`matrix.md`](../verifier/reports/matrix.md),
  per-candidate `verifier_report.json` / `SUMMARY.md` / `ui-checks.json` in this folder.
- Raw logs: `logs/<candidate>_{node-test.tap.log,ui-chromium.log,verifier_console.log}` at the package root.
- PNG evidence: [`../../renders/`](../renders/) (reference, 14 files) and
  `reports/<candidate>/renders/` for the other candidates.
- Reproduce: `python verifier/run_matrix.py` (Node v22.22.1 + Python 3.7.7; Playwright
  `playwright-core` 1.58.2 driving Chromium **151.0.7922.34**; Windows 10 19045 x64).
  `verifier.py` auto-detects Playwright/Chromium; override with `PW_CORE` / `CHROME_EXE`.

## 1. Matrix

| candidate | kind | expected | actual | contract pass/fail | UI pass/fail | PNG |
| --- | --- | --- | --- | --- | --- | --- |
| `solution/workspace` | reference | PASS | **PASS** | 12 / 0 | 9 / 0 | 14 |
| `variants/alternative_table_driven` | different correct impl. | PASS | **PASS** | 12 / 0 | 9 / 0 | 14 |
| `initial/workspace` | starting (Windows-only) | FAIL | **FAIL** | 5 / 7 | 3 / 6 | 4 |
| `variants/negative_legacy_windows_only` | old-platform regression | FAIL | **FAIL** | 5 / 7 | 7 / 2 | 11 |
| `variants/negative_incomplete_renderer` | adapter fixed, renderer not | FAIL | **FAIL** | 12 / 0 | 4 / 5 | 6 |
| `variants/negative_hardcoded_profiles` | demo paths hard-coded | FAIL | **FAIL** | 7 / 5 | 7 / 2 | 11 |

This is the discrimination the order asks for: **different correct implementations
pass; incomplete, legacy and hard-coded ones fail.**

## 2. Reference solution — contract suite (12/12)

Command: `node --test --test-reporter=tap verifier/tests/contract.test.cjs`
with `SUNDIAL_WORKSPACE = solution/workspace`. Exit 0, `# tests 12 / # pass 12 / # fail 0`.
Raw log: [`../../logs/reference_node-test.tap.log`](../logs/reference_node-test.tap.log).
The suite never loads a file from the candidate's `test/`; it uses its own RFC 4180
reader and randomized temporary `USERPROFILE`/`HOME`/`XDG_*` roots.

All 12 passed tests:

1. adapter: Windows profile resolves roaming config, local archive, CRLF and Ctrl from injected env
2. adapter: macOS profile resolves Application Support, Archive, LF, Command and Finder
3. adapter: Linux profile resolves XDG defaults and overrides, LF, Ctrl and case-sensitive paths
4. adapter: target list covers all three desktops and bad/missing configuration fails loudly
5. desk: three target desks coexist, expose their public platform, and do not share state
6. desk: route export follows each target profile (line ending, separator, archive root, filename)
7. desk: exported CSV is RFC 4180-safe for commas, quotes and embedded newlines
8. desk: assignment enforces parcel AND weight capacity and dispatch requires a staged order
9. desk: manifest import validates all rows before import (LF and CRLF, BOM, line numbers, duplicates)
10. desk: state persists atomically through the file store and restores with the same profile
11. server: the preview bridge boots for all three targets and serves the renderer + JSON methods
12. packaging: every JS file parses and the Electron shell ships both main and preload

Notable assertions behind these: exact macOS `~/Library/Application Support/SundialDesk`
and `…/Archive`; Linux `.config/sundial-desk`, `.local/share/sundial-desk/archive`,
absolute `XDG_CONFIG_HOME`/`XDG_DATA_HOME` override; `MISSING_ENVIRONMENT` when the
injected env loses `USERPROFILE` even though the real process env has one;
`UNSUPPORTED_TARGET` for `plan9`; win32 export has zero bare LF, darwin/linux export has
zero CR; export path is `archiveRoot + pathSeparator + filename`; the SD-1420 note with
comma, doubled quotes and an embedded LF round-trips exactly; SD-1406→CO-04 breaches
`['parcels','weight']` and mutates nothing; a corrupt state file restores from seed;
`node --check` on every `.js/.cjs` under `src/`, `electron/`, `test/`; Electron window has
`contextIsolation:true`, `nodeIntegration:false` and a preload.

## 3. Reference solution — Chromium UI suite (9/9, 14 PNG)

Command: `node verifier/tests/ui.chromium.test.cjs` (real Playwright-driven Chromium
against the candidate's own Node HTTP preview bridge, fresh scratch state per scenario).
Exit 0, 9 checks passed. Raw log:
[`../../logs/reference_ui-chromium.log`](../logs/reference_ui-chromium.log);
details: [`reference/ui-checks.json`](../verifier/reports/reference/ui-checks.json).

| # | check | result evidence recorded by the run |
| --- | --- | --- |
| 1 | 1440px Windows is a two-column board, no overflow | `01_wide_win32_1440.png 1440x940 298,968B; scrollWidth=1440/1440`; 12 orders; chip "Windows desktop"; archive root from injected env; zero page/console errors |
| 2 | 900px window reflows to one column, no horizontal scroll | `02_compact_900.png 900x800 210,018B; scrollWidth=900/900`; secondary column below primary |
| 3 | 390px touch: 44px targets, stage/dispatch SD-1406, export real CRLF file, focus trap, Escape restores focus | `03_mobile_390_initial.png`, `04_mobile_390_order_open.png`, `05_mobile_390_staged.png`, `06_mobile_390_sheet.png` all 780x1688 DPR2; export **444 bytes**; file in `exportDir` ends CRLF and contains SD-1406; Tab×10 + Shift+Tab×4 stayed in dialog; Escape → focus `#app` |
| 4 | 820px coarse-pointer desktop keeps 44px targets and no overflow | `07_touch_desktop_820.png 1230x1350 383,228B; scrollWidth=820/820` |
| 5 | macOS profile: Ctrl+Enter ignored, ⌘+Enter dispatches, ⌘+Enter again exports LF | `08_desktop_macos_1280.png`, `09_desktop_macos_dispatched_1280.png` 1280x860; **437-byte LF** export written and contains SD-1404; footer shows ⌘; archive root under injected HOME |
| 6 | Linux profile: XDG archive path, LF export from the button | `10_desktop_linux_1280.png 1360x860 186,628B`; sheet facts "Line endings: LF"; **338-byte LF** file on disk |
| 7 | manifest dialog: initial focus, focus trap, line-numbered errors, valid import SD-1413 | `11_manifest_errors_1280.png` (6 problems, "Line 2"/"Line 3", total still 12); `12_manifest_imported_1280.png` ("Imported 1 order", 13 rows, quoted newline note preserved); Escape → focus `#app` |
| 8 | 390px with desktop UA still stacks; reduced-motion zeroes transitions | `13_narrow_desktop_pointer_reduced.png 390x844`; UA has Windows NT; transitions `["0s","0s","0s"]` |
| 9 | 1440px with iPhone UA keeps the two-column desktop layout | `14_wide_iphone_ua_1440.png 1440x900`; innerWidth 1440; secondary.x > primary.x + 300 |

### PNG inventory (reference, written by the Chromium run to `renders/`)

| file | WxH | bytes |
| --- | --- | --- |
| 01_wide_win32_1440.png | 1440x940 | 298,968 |
| 02_compact_900.png | 900x800 | 210,018 |
| 03_mobile_390_initial.png | 780x1688 | 407,794 |
| 04_mobile_390_order_open.png | 780x1688 | 230,829 |
| 05_mobile_390_staged.png | 780x1688 | 237,641 |
| 06_mobile_390_sheet.png | 780x1688 | 213,723 |
| 07_touch_desktop_820.png | 1230x1350 | 383,228 |
| 08_desktop_macos_1280.png | 1280x860 | 282,424 |
| 09_desktop_macos_dispatched_1280.png | 1280x860 | 283,046 |
| 10_desktop_linux_1280.png | 1360x860 | 186,628 |
| 11_manifest_errors_1280.png | 1280x860 | 187,309 |
| 12_manifest_imported_1280.png | 1280x860 | 173,731 |
| 13_narrow_desktop_pointer_reduced.png | 390x844 | 148,792 |
| 14_wide_iphone_ua_1440.png | 1440x900 | 294,217 |

Every screenshot is read back from disk: `> 5 KB`, PNG signature, IHDR dimensions
parsed from the file (`ui.chromium.test.cjs → shot()/assertPngFile()`). They are not
placeholders. `renders/` holds the reference solution's run; the other candidates have
their own PNG in `reports/<candidate>/renders/` (a candidate that fails before taking a
shot simply has fewer files — e.g. `initial` has 4).

## 4. Why the negatives fail (actual failed checks, not assumptions)

- **initial** (5/12 contract, 3/9 UI): adapter rejects darwin/linux
  (`UNSUPPORTED_TARGET`); page body is 1180 px wide → `900px: horizontal overflow
  1180px > viewport 900px`, `820px: ... 1180px > 820px`, 390px not single column;
  macOS/Linux previews cannot even boot.
- **negative_legacy_windows_only** (5/12, 7/9): solution core + old win32-only adapter;
  contract fails all adapter/cross-target tests; UI darwin/linux checks fail with
  `PlatformConfigError … only supports the Windows desktop target (received darwin)`.
- **negative_incomplete_renderer** (12/12 contract, 4/9 UI): adapter is fully fixed, so
  contract passes — but UI catches the unadapted renderer: 900/820/390 overflow
  (1180px min body), no coarse-pointer 44px targets, `Ctrl+Enter must not dispatch on
  macOS (state on-the-road)`. This is the "incomplete implementation" gate.
- **negative_hardcoded_profiles** (7/12, 7/9): macOS/Linux profiles "exist" with
  `/Users/demo/...` and `/home/demo/...`; contract fails the randomized-env path
  assertions; UI fails `macOS archive root must use the injected HOME` and
  `Linux archive root must use the injected HOME`. This is the hard-coding gate.
- The correct **alternative** (table-driven adapter, char-loop CSV encoder,
  `platform.primaryModifier` branching, 1080px breakpoint) passes 12/12 + 9/9 —
  proving the verifier accepts a genuinely different implementation, not a golden diff.

## 5. Verifier design & anti-gaming properties

- **Independent tests:** `verifier/tests/*.cjs` do not require the candidate's `test/`.
  The CSV judge is an independent RFC 4180 reader inside `contract.test.cjs`.
- **Injected, randomized environments:** every platform call gets a fresh mkdtemp env
  (`USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `HOME`, absolute POSIX `XDG_*`); assertions
  require the candidate output to contain that random path.
- **Real browser:** Chromium renders the candidate's own HTML/CSS/JS over real HTTP from
  the candidate's `harness-server.cjs`; measurements come from `getBoundingClientRect`,
  `matchMedia`, computed styles and actual keyboard/tap events. Dialog tests Tab through
  and assert `closest('.overlay-panel')`; export tests read the file on disk from the
  server's export dir (bytes, CR/LF, new row) — not just UI text.
- **Real files:** screenshots are PNG-decoded by header and dimension; written route
  sheets are read from `exportDir`.
- **Contract counts are gated:** PASS requires exactly 12 contract tests (12 pass, 0 fail)
  and 9 UI checks passed plus ≥5 valid PNG. Missing/extra/fatal → FAIL.
- **Immutable verifier hashes** in `verifier_report.json.verifierHashes`
  (reference run): `verifier.py 12422a58…9824`, `contract.test.cjs 1f1f20d3…790f`,
  `ui.chromium.test.cjs a9cdf6bd…72fc0`. A submission that edits the verifier will not
  match the recorded SHA; re-run from this package.
- **Limitations are part of the report:** no Electron window, no native macOS/Linux
  machine. See §6.

## 6. What was NOT verified (do not over-claim)

1. **Electron app window.** Electron 28.3.3 `electron.exe --version` printed
   `v18.18.2` on the host, but launching the app window crashed during the drafting
   phase (not re-attempted in final verification). Electron shell coverage =
   `node --check` on main/preload + static assertions (`contextIsolation:true`,
   `nodeIntegration:false`, preload present). No Electron screenshot exists.
2. **Native macOS / Linux.** The darwin/linux checks run the same Node core and the
   same renderer via the preview bridge with an injected `HOME`; the UI footer says
   `Local preview bridge · Node HTTP harness`. This validates the platform logic and
   renderer behaviour, not OS integration/dock/menus/filesystem permissions.
3. **Physical touch hardware / screen reader.** Coarse pointer is Chromium emulation
   (`hasTouch`, `isMobile`, `deviceScaleFactor`); accessibility is structural
   (roles, aria-modal, focus trap, Escape focus return), not an AT session.
4. Installers, code signing, auto-update are out of scope.

## 7. Re-run and verify

```powershell
cd 20947
python verifier\run_matrix.py          # rewrites reports/ logs/ renders/; exits 0 iff all expectations met
python verifier\verifier.py --workspace solution\workspace --label reference
```

After re-running, confirm `verifier/reports/matrix.json → allExpectationsMet: true`,
reference `verifier_report.json → verdict: PASS` with `contract.tests==12`,
`contract.pass==12`, `ui.total==9`, `ui.pass==9`, `len(ui.renders)==14`, and that each
FAIL row has non-empty `failedNames`. The package-level `SHA256SUMS.txt` covers all
shipped files except itself; the zip hash is in the adjacent
`20947_sundial-courier-desk_v1.zip.sha256.txt` (outside the zip, since a zip cannot
contain its own hash).
