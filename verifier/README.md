# verifier/ — independent acceptance kit for 20947

| path | role |
| --- | --- |
| `verifier.py` | single-candidate driver: runs the contract + Chromium UI suites with Node 22, writes logs/report, exit 0 iff PASS |
| `run_matrix.py` | runs reference, initial, correct alternative and 3 negatives; writes `reports/matrix.{json,md}` and top-level `logs/` |
| `tests/contract.test.cjs` | 12 independent `node:test` checks (`node --test --test-reporter=tap`) |
| `tests/ui.chromium.test.cjs` | 9 checks in real Playwright Chromium, 14 PNG for a correct candidate |
| `reports/REPORT.md` | final verification report (start here) |
| `reports/matrix.{json,md}` | expected vs actual for all six candidates |
| `reports/<label>/` | `verifier_report.json`, `SUMMARY.md`, `ui-checks.json`, `logs/`, `renders/` |

## Run

```powershell
# from the package root (the folder containing PROBLEM.md)
python verifier\run_matrix.py
# one candidate, custom output
python verifier\verifier.py --workspace solution\workspace --label reference `
   --out-dir verifier\reports\reference --renders renders

# raw suites without Python (env selection required)
$env:SUNDIAL_WORKSPACE = "$PWD\solution\workspace"
node --test --test-reporter=tap verifier\tests\contract.test.cjs
$env:SUNDIAL_RENDERS = "$PWD\renders"; $env:SUNDIAL_UI_RESULT = "$PWD\verifier\reports\reference\ui-checks.json"
node verifier\tests\ui.chromium.test.cjs
```

Requirements: Node **22** (built on v22.22.1), Python 3.7+ (stdlib only), a
`playwright-core` install and a Chromium executable. `verifier.py` searches common
locations; otherwise set `PW_CORE` (directory containing `index.js`) and `CHROME_EXE`.
`SUNDIAL_NODE` optionally overrides the Node binary.

Environment variables consumed by the suites: `SUNDIAL_WORKSPACE`, `SUNDIAL_RENDERS`,
`SUNDIAL_UI_RESULT`, `PW_CORE`, `CHROME_EXE`.

## PASS rule

- contract: exit 0, exactly 12 tests, 12 pass, 0 fail;
- UI: exit 0, exactly 9 checks, all pass, a UI result JSON without `fatal`, ≥5 PNG read
  back from disk with valid PNG signature and dimensions;
- otherwise the candidate is FAIL. `verifier_report.json.verifierHashes` pins the
  verifier sources used for the run.

## Scope of what this verifier actually launches

It launches **Node** (contract suite + the candidate's HTTP preview bridge) and **Chromium**
(Playwright). It does NOT launch Electron. Electron shell files are covered by
`node --check` + static security assertions only, because `electron.exe` crashes when
starting the app on the authoring machine. darwin/linux profiles are simulated with an
injected `HOME`; they are not native macOS/Linux runs. See `reports/REPORT.md` §6 and
`../ENVIRONMENT.md`.

## Re-running overwrites evidence

`run_matrix.py` clears and rewrites `reports/<label>/`, `renders/` and `logs/*` for the
six known candidates. To try your own workspace without touching them, pass a separate
`--out-dir`/`--renders`. Never edit `verifier/tests/**` or `verifier.py` for a candidate;
the recorded hashes would no longer match the delivered verifier.
