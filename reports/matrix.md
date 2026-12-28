# Verifier matrix - order 20947

Generated 2026-12-28T10:39:27.739062+00:00 in 49.81 s. All expectations met: **True**.

| candidate | kind | expected | actual | contract pass/fail | UI checks pass/fail | PNG |
| --- | --- | --- | --- | --- | --- | --- |
| `reference` | reference | PASS | PASS | 12/0 | 9/0 | 14 |
| `initial` | starting-workspace | FAIL | FAIL | 5/7 | 3/6 | 4 |
| `alternative_table_driven` | correct-alternative | PASS | PASS | 12/0 | 9/0 | 14 |
| `negative_legacy_windows_only` | negative-legacy | FAIL | FAIL | 5/7 | 7/2 | 11 |
| `negative_incomplete_renderer` | negative-incomplete | FAIL | FAIL | 12/0 | 4/5 | 6 |
| `negative_hardcoded_profiles` | negative-hardcoded | FAIL | FAIL | 7/5 | 7/2 | 11 |

## Why each candidate behaves that way

### `reference` (reference, expected PASS, got PASS)

Complete reference solution (three-platform adapter, responsive/coarse-capable renderer, Electron shell).

No failed checks.

### `initial` (starting-workspace, expected FAIL, got FAIL)

Original Windows-only workspace: baseline works on Windows, cross-platform adaptation absent.

Contract failures:
- adapter: macOS profile resolves Application Support, Archive, LF, Command and Finder
- adapter: Linux profile resolves XDG defaults and overrides, LF, Ctrl and case-sensitive paths
- adapter: target list covers all three desktops and bad/missing configuration fails loudly
- desk: three target desks coexist, expose their public platform, and do not share state
- desk: route export follows each target profile (line ending, separator, archive root, filename)
- desk: manifest import validates all rows before import (LF and CRLF, BOM, line numbers, duplicates)
- server: the preview bridge boots for all three targets and serves the renderer + JSON methods

UI failures:
- ui: 900px window reflows to a single column without horizontal scrolling
- ui: 390px touch context stacks, has 44px targets, stages/dispatches SD-1406 and exports a real CRLF file
- ui: 820px coarse-pointer window keeps 44px targets and no overflow
- ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF
- ui: Linux profile exposes the XDG archive path and exports LF from the UI button
- ui: 390px with a desktop UA still reflows, and prefers-reduced-motion removes transitions

### `alternative_table_driven` (correct-alternative, expected PASS, got PASS)

Different correct implementation: table-driven adapter, char-loop CSV encoder, alternative modifier branching, different breakpoint.

No failed checks.

### `negative_legacy_windows_only` (negative-legacy, expected FAIL, got FAIL)

Solution core plus the old win32-only adapter: macOS/Linux regress to UNSUPPORTED_TARGET.

Contract failures:
- adapter: macOS profile resolves Application Support, Archive, LF, Command and Finder
- adapter: Linux profile resolves XDG defaults and overrides, LF, Ctrl and case-sensitive paths
- adapter: target list covers all three desktops and bad/missing configuration fails loudly
- desk: three target desks coexist, expose their public platform, and do not share state
- desk: route export follows each target profile (line ending, separator, archive root, filename)
- desk: manifest import validates all rows before import (LF and CRLF, BOM, line numbers, duplicates)
- server: the preview bridge boots for all three targets and serves the renderer + JSON methods

UI failures:
- ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF
- ui: Linux profile exposes the XDG archive path and exports LF from the UI button

### `negative_incomplete_renderer` (negative-incomplete, expected FAIL, got FAIL)

Platform adapter fixed, renderer left desktop-only (1180px min body, no coarse pointers, Ctrl-only shortcut).

UI failures:
- ui: 900px window reflows to a single column without horizontal scrolling
- ui: 390px touch context stacks, has 44px targets, stages/dispatches SD-1406 and exports a real CRLF file
- ui: 820px coarse-pointer window keeps 44px targets and no overflow
- ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF
- ui: 390px with a desktop UA still reflows, and prefers-reduced-motion removes transitions

### `negative_hardcoded_profiles` (negative-hardcoded, expected FAIL, got FAIL)

macOS/Linux profiles exist but use hard-coded demo paths and ignore injected HOME/XDG variables.

Contract failures:
- adapter: macOS profile resolves Application Support, Archive, LF, Command and Finder
- adapter: Linux profile resolves XDG defaults and overrides, LF, Ctrl and case-sensitive paths
- adapter: target list covers all three desktops and bad/missing configuration fails loudly
- desk: three target desks coexist, expose their public platform, and do not share state
- desk: route export follows each target profile (line ending, separator, archive root, filename)

UI failures:
- ui: macOS profile shows Command/Finder facts; Ctrl+Enter does nothing and Cmd+Enter dispatches then exports LF
- ui: Linux profile exposes the XDG archive path and exports LF from the UI button

## Evidence files

- Each candidate's `verifier/reports/<name>/verifier_report.json` + `SUMMARY.md`.
- Raw TAP and Chromium logs: `logs/<name>_node-test.tap.log`, `logs/<name>_ui-chromium.log`.
- Reference PNG screenshots: `renders/`; other candidates: `verifier/reports/<name>/renders/`.

