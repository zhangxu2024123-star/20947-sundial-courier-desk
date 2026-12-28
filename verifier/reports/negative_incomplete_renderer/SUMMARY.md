# Verifier run - negative_incomplete_renderer

- **Verdict: FAIL**
- Workspace: `C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\variants\negative_incomplete_renderer\workspace`
- Generated: 2026-12-28T10:39:18.695788+00:00
- Node: `v22.22.1` at `C:\Program Files\nodejs\node.EXE`
- Host: Windows 10 (AMD64)

## Contract suite (`node --test` on `verifier/tests/contract.test.cjs`)

- exit code 0, tests 12, pass 12, fail 0


## Chromium UI suite (`verifier/tests/ui.chromium.test.cjs`)

- exit code 1, checks total 9, pass 4, fail 5
- PNG screenshots: 6
  - `01_wide_win32_1440.png` 1440x940 298828 bytes
  - `08_desktop_macos_1280.png` 1280x860 282441 bytes
  - `10_desktop_linux_1280.png` 1360x860 186975 bytes
  - `11_manifest_errors_1280.png` 1280x860 187309 bytes
  - `12_manifest_imported_1280.png` 1280x860 173731 bytes
  - `14_wide_iphone_ua_1440.png` 1440x900 301142 bytes

- PASS: ui: Windows 1440px is a two-column board with Windows profile facts and no overflow - 01_wide_win32_1440.png 1440x940 298828B; scrollWidth=1440/1440
- FAIL: ui: 900px window reflows to a single column without horizontal scrolling - Error: 900px window: horizontal overflow 1180px > viewport 900px |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at assertNoOverflow (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:200:3) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:244:11 |   
- FAIL: ui: 390px touch context stacks, has 44px targets, stages/dispatches SD-1406 and exports a real CRLF file - Error: 390px layout must be a single column |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:261:11 |     at runNextTicks (node:internal/process/task_queues:64:5) |     at process.processImmediate (node:internal/timers:452:9) |     at process.callbackTrampoline (node:internal/a
- FAIL: ui: 820px coarse-pointer window keeps 44px targets and no overflow - Error: 820px touch desktop: horizontal overflow 1180px > viewport 820px |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at assertNoOverflow (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:200:3) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:322:
- FAIL: ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF - Error: Ctrl+Enter must not dispatch on macOS (state on-the-road) |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:352:11 |     at async withPage (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:145:12) |    
- PASS: ui: Linux profile exposes the XDG archive path and exports LF from the UI button - 10_desktop_linux_1280.png 1360x860 186975B; export=338B LF
- PASS: ui: manifest dialog traps focus, reports invalid rows by line, then imports SD-1413 - 11_manifest_errors_1280.png 1280x860 187309B; 12_manifest_imported_1280.png 1280x860 173731B; total=13
- FAIL: ui: 390px with a desktop UA still reflows, and prefers-reduced-motion removes transitions - Error: 390px desktop pointer: horizontal overflow 1180px > viewport 390px |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at assertNoOverflow (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:200:3) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:45
- PASS: ui: 1440px with an iPhone UA keeps the two-column desktop layout (capability, not UA) - 14_wide_iphone_ua_1440.png 1440x900 301142B; innerWidth=1440

## Logs

- contract: `logs/node-test.tap.log`
- ui: `logs/ui-chromium.log`
- uiChecks: `ui-checks.json`
