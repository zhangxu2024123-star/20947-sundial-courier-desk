# variants/ — correct alternative + negative controls

All four are full workspace copies (only the listed files differ from
`solution/workspace`; node_modules is never packaged). Each has a `meta.json` with
expected/actual and the failed check names from the last matrix run.

| variant | kind | expected | actual | differs from solution in |
| --- | --- | --- | --- | --- |
| `alternative_table_driven` | correct-alternative | PASS | PASS 12/12 + 9/9 | `src/platform/adapter.cjs` data-table rewrite; `src/core/route-sheet.cjs` char-loop encoder; `src/renderer/app.js` modifier branching; `src/renderer/style.css` breakpoint 1080px |
| `negative_legacy_windows_only` | negative-legacy | FAIL | FAIL 5/12 + 7/9 | `src/platform/adapter.cjs` ← initial win32-only adapter |
| `negative_incomplete_renderer` | negative-incomplete | FAIL | FAIL 12/12 + 4/9 | `src/renderer/style.css` + `src/renderer/app.js` ← initial desktop-only renderer (adapter stays fixed) |
| `negative_hardcoded_profiles` | negative-hardcoded | FAIL | FAIL 7/12 + 7/9 | `src/platform/adapter.cjs` hard-codes `/Users/demo/...` and `/home/demo/...`, ignores `HOME`/`XDG_*` |

Run one:

```powershell
python verifier\verifier.py --workspace variants\negative_incomplete_renderer\workspace `
  --label negative_incomplete_renderer `
  --out-dir verifier\reports\negative_incomplete_renderer `
  --renders verifier\reports\negative_incomplete_renderer\renders
```

Expected failure signatures (see `verifier/reports/matrix.md`):

- legacy → darwin/linux throw `UNSUPPORTED_TARGET` / `PlatformConfigError`; contract
  adapter tests fail.
- incomplete renderer → contract still 12/12, UI fails with 1180px horizontal overflow at
  900/820/390, `Ctrl+Enter must not dispatch on macOS`, missing touch target sizing.
- hard-coded → randomized injected `HOME` is not in the archive path; contract path
  assertions fail; UI says "must use the injected HOME".

`alternative_table_driven` is the positive control: a structurally different correct
solution that still passes every check (so the verifier is not a golden-diff judge).
