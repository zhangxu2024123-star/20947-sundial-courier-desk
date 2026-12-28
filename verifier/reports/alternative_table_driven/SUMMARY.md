# Verifier run - alternative_table_driven

- **Verdict: PASS**
- Workspace: `C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\variants\alternative_table_driven\workspace`
- Generated: 2026-12-28T10:39:02.757408+00:00
- Node: `v22.22.1` at `C:\Program Files\nodejs\node.EXE`
- Host: Windows 10 (AMD64)

## Contract suite (`node --test` on `verifier/tests/contract.test.cjs`)

- exit code 0, tests 12, pass 12, fail 0


## Chromium UI suite (`verifier/tests/ui.chromium.test.cjs`)

- exit code 0, checks total 9, pass 9, fail 0
- PNG screenshots: 14
  - `01_wide_win32_1440.png` 1440x940 298977 bytes
  - `02_compact_900.png` 900x800 210018 bytes
  - `03_mobile_390_initial.png` 780x1688 407794 bytes
  - `04_mobile_390_order_open.png` 780x1688 230829 bytes
  - `05_mobile_390_staged.png` 780x1688 237641 bytes
  - `06_mobile_390_sheet.png` 780x1688 213723 bytes
  - `07_touch_desktop_820.png` 1230x1350 383228 bytes
  - `08_desktop_macos_1280.png` 1280x860 282547 bytes
  - `09_desktop_macos_dispatched_1280.png` 1280x860 283170 bytes
  - `10_desktop_linux_1280.png` 1360x860 186636 bytes
  - `11_manifest_errors_1280.png` 1280x860 187309 bytes
  - `12_manifest_imported_1280.png` 1280x860 173731 bytes
  - `13_narrow_desktop_pointer_reduced.png` 390x844 148792 bytes
  - `14_wide_iphone_ua_1440.png` 1440x900 294217 bytes

- PASS: ui: Windows 1440px is a two-column board with Windows profile facts and no overflow - 01_wide_win32_1440.png 1440x940 298977B; scrollWidth=1440/1440
- PASS: ui: 900px window reflows to a single column without horizontal scrolling - 02_compact_900.png 900x800 210018B; scrollWidth=900/900
- PASS: ui: 390px touch context stacks, has 44px targets, stages/dispatches SD-1406 and exports a real CRLF file - 03_mobile_390_initial.png 780x1688 407794B; 04_mobile_390_order_open.png 780x1688 230829B; 05_mobile_390_staged.png 780x1688 237641B; 06_mobile_390_sheet.png 780x1688 213723B; export bytes=444
- PASS: ui: 820px coarse-pointer window keeps 44px targets and no overflow - 07_touch_desktop_820.png 1230x1350 383228B; scrollWidth=820/820
- PASS: ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF - 08_desktop_macos_1280.png 1280x860 282547B; 09_desktop_macos_dispatched_1280.png 1280x860 283170B; export=437B LF
- PASS: ui: Linux profile exposes the XDG archive path and exports LF from the UI button - 10_desktop_linux_1280.png 1360x860 186636B; export=338B LF
- PASS: ui: manifest dialog traps focus, reports invalid rows by line, then imports SD-1413 - 11_manifest_errors_1280.png 1280x860 187309B; 12_manifest_imported_1280.png 1280x860 173731B; total=13
- PASS: ui: 390px with a desktop UA still reflows, and prefers-reduced-motion removes transitions - 13_narrow_desktop_pointer_reduced.png 390x844 148792B; ua=desktop; transitions=["0s","0s","0s"]
- PASS: ui: 1440px with an iPhone UA keeps the two-column desktop layout (capability, not UA) - 14_wide_iphone_ua_1440.png 1440x900 294217B; innerWidth=1440

## Logs

- contract: `logs/node-test.tap.log`
- ui: `logs/ui-chromium.log`
- uiChecks: `ui-checks.json`
