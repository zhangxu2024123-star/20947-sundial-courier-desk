# Verifier run - initial

- **Verdict: FAIL**
- Workspace: `C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\initial\workspace`
- Generated: 2026-12-28T10:38:53.424082+00:00
- Node: `v22.22.1` at `C:\Program Files\nodejs\node.EXE`
- Host: Windows 10 (AMD64)

## Contract suite (`node --test` on `verifier/tests/contract.test.cjs`)

- exit code 1, tests 12, pass 5, fail 7

- FAILED: adapter: macOS profile resolves Application Support, Archive, LF, Command and Finder
- FAILED: adapter: Linux profile resolves XDG defaults and overrides, LF, Ctrl and case-sensitive paths
- FAILED: adapter: target list covers all three desktops and bad/missing configuration fails loudly
- FAILED: desk: three target desks coexist, expose their public platform, and do not share state
- FAILED: desk: route export follows each target profile (line ending, separator, archive root, filename)
- FAILED: desk: manifest import validates all rows before import (LF and CRLF, BOM, line numbers, duplicates)
- FAILED: server: the preview bridge boots for all three targets and serves the renderer + JSON methods

## Chromium UI suite (`verifier/tests/ui.chromium.test.cjs`)

- exit code 1, checks total 9, pass 3, fail 6
- PNG screenshots: 4
  - `01_wide_win32_1440.png` 1440x940 298902 bytes
  - `11_manifest_errors_1280.png` 1280x860 187309 bytes
  - `12_manifest_imported_1280.png` 1280x860 173731 bytes
  - `14_wide_iphone_ua_1440.png` 1440x900 301142 bytes

- PASS: ui: Windows 1440px is a two-column board with Windows profile facts and no overflow - 01_wide_win32_1440.png 1440x940 298902B; scrollWidth=1440/1440
- FAIL: ui: 900px window reflows to a single column without horizontal scrolling - Error: 900px window: horizontal overflow 1180px > viewport 900px |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at assertNoOverflow (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:200:3) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:244:11 |   
- FAIL: ui: 390px touch context stacks, has 44px targets, stages/dispatches SD-1406 and exports a real CRLF file - Error: 390px layout must be a single column |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:261:11 |     at runNextTicks (node:internal/process/task_queues:64:5) |     at process.processImmediate (node:internal/timers:452:9) |     at process.callbackTrampoline (node:internal/a
- FAIL: ui: 820px coarse-pointer window keeps 44px targets and no overflow - Error: 820px touch desktop: horizontal overflow 1180px > viewport 820px |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at assertNoOverflow (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:200:3) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:322:
- FAIL: ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF - PlatformConfigError: Sundial Courier Desk only supports the Windows desktop target (received darwin). |     at resolvePlatform (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\initial\workspace\src\platform\adapter.cjs:33:11) |     at createDesk (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\initial\workspace\src\core\desk.cjs:54:15) |     at startHarnessServer (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b
- FAIL: ui: Linux profile exposes the XDG archive path and exports LF from the UI button - PlatformConfigError: Sundial Courier Desk only supports the Windows desktop target (received linux). |     at resolvePlatform (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\initial\workspace\src\platform\adapter.cjs:33:11) |     at createDesk (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\initial\workspace\src\core\desk.cjs:54:15) |     at startHarnessServer (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2
- PASS: ui: manifest dialog traps focus, reports invalid rows by line, then imports SD-1413 - 11_manifest_errors_1280.png 1280x860 187309B; 12_manifest_imported_1280.png 1280x860 173731B; total=13
- FAIL: ui: 390px with a desktop UA still reflows, and prefers-reduced-motion removes transitions - Error: 390px desktop pointer: horizontal overflow 1180px > viewport 390px |     at assert (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:80:25) |     at assertNoOverflow (C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:200:3) |     at C:\Users\ZhangXu\Documents\deepseek-harness\default-workspace\b2_20261228_am\20947\verifier\tests\ui.chromium.test.cjs:45
- PASS: ui: 1440px with an iPhone UA keeps the two-column desktop layout (capability, not UA) - 14_wide_iphone_ua_1440.png 1440x900 301142B; innerWidth=1440

## Logs

- contract: `logs/node-test.tap.log`
- ui: `logs/ui-chromium.log`
- uiChecks: `ui-checks.json`
