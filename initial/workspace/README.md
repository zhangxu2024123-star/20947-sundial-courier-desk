# Sundial Courier Desk — starting workspace (Windows-only)

An offline dispatch board for a fictional bicycle courier co-op. This is the
original, single-platform version of the product. New work should make it a
proper Electron desktop app on Windows, macOS and Linux **without changing the
dispatch behaviour described in `../PROBLEM.md`**.

## Run

```powershell
node --test test/baseline.test.cjs          # the five Windows baseline tests
node src/server/harness-server.cjs --target win32 --port 0
# prints: SUNDIAL_READY {"url":"http://127.0.0.1:PORT/", ...}
npm start                                   # Electron desktop shell (needs npm install)
```

## What already works

- Couriers, orders, capacity checks, staging, dispatch and the RFC 4180 route
  sheet on **Windows**.
- Importing a courier manifest CSV (LF/CRLF, BOM, quoted fields, quoted line
  breaks) with an all-or-nothing validator.
- Atomic JSON persistence in `%APPDATA%\SundialDesk\dispatch-state.json`.

## What is still Windows-only

- `src/platform/adapter.cjs` rejects every target except `win32`. No macOS or
  Linux folder layout, line ending, shortcut modifier or reveal label exists.
- `src/renderer/style.css` forces a 1180 px wide body and has no narrow-window,
  coarse-pointer or pointer-change rules.
- `src/renderer/app.js` assumes a mouse (`isTouchDevice()` is always false) and
  only recognises Ctrl+Enter.
- The title-bar platform text, shortcut hint and archive path are therefore
  always the Windows ones.

The Electron shell (`electron/main.cjs`, `electron/preload.cjs`) and the Node
HTTP preview harness are already in place and go through the same JSON desk
methods.
