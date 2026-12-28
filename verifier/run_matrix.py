#!/usr/bin/env python3
"""Run verifier.py over reference, initial, the correct alternative and negatives.

Produces:
  verifier/reports/<candidate>/verifier_report.json + SUMMARY.md + logs + renders
  logs/<candidate>_node-test.tap.log, logs/<candidate>_ui-chromium.log
  verifier/reports/matrix.json, verifier/reports/matrix.md

Exit code 0 only when every candidate behaves as declared in CANDIDATES
(reference + alternative PASS; initial + negatives FAIL).
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

VERIFIER = Path(__file__).resolve().parent
ROOT = VERIFIER.parent
LOGS = ROOT / "logs"
REPORTS = VERIFIER / "reports"

CANDIDATES = [
    {
        "name": "reference", "kind": "reference", "expected": "PASS",
        "workspace": ROOT / "solution" / "workspace",
        "out": REPORTS / "reference", "renders": ROOT / "renders",
        "description": "Complete reference solution (three-platform adapter, responsive/coarse-capable renderer, Electron shell).",
    },
    {
        "name": "initial", "kind": "starting-workspace", "expected": "FAIL",
        "workspace": ROOT / "initial" / "workspace",
        "out": REPORTS / "initial", "renders": REPORTS / "initial" / "renders",
        "description": "Original Windows-only workspace: baseline works on Windows, cross-platform adaptation absent.",
    },
    {
        "name": "alternative_table_driven", "kind": "correct-alternative", "expected": "PASS",
        "workspace": ROOT / "variants" / "alternative_table_driven" / "workspace",
        "out": REPORTS / "alternative_table_driven", "renders": REPORTS / "alternative_table_driven" / "renders",
        "description": "Different correct implementation: table-driven adapter, char-loop CSV encoder, alternative modifier branching, different breakpoint.",
    },
    {
        "name": "negative_legacy_windows_only", "kind": "negative-legacy", "expected": "FAIL",
        "workspace": ROOT / "variants" / "negative_legacy_windows_only" / "workspace",
        "out": REPORTS / "negative_legacy_windows_only", "renders": REPORTS / "negative_legacy_windows_only" / "renders",
        "description": "Solution core plus the old win32-only adapter: macOS/Linux regress to UNSUPPORTED_TARGET.",
    },
    {
        "name": "negative_incomplete_renderer", "kind": "negative-incomplete", "expected": "FAIL",
        "workspace": ROOT / "variants" / "negative_incomplete_renderer" / "workspace",
        "out": REPORTS / "negative_incomplete_renderer", "renders": REPORTS / "negative_incomplete_renderer" / "renders",
        "description": "Platform adapter fixed, renderer left desktop-only (1180px min body, no coarse pointers, Ctrl-only shortcut).",
    },
    {
        "name": "negative_hardcoded_profiles", "kind": "negative-hardcoded", "expected": "FAIL",
        "workspace": ROOT / "variants" / "negative_hardcoded_profiles" / "workspace",
        "out": REPORTS / "negative_hardcoded_profiles", "renders": REPORTS / "negative_hardcoded_profiles" / "renders",
        "description": "macOS/Linux profiles exist but use hard-coded demo paths and ignore injected HOME/XDG variables.",
    },
]


def relative(path: Path) -> str:
    try:
        return path.resolve().relative_to(ROOT.resolve()).as_posix()
    except ValueError:
        return str(path)


def main() -> int:
    LOGS.mkdir(parents=True, exist_ok=True)
    REPORTS.mkdir(parents=True, exist_ok=True)
    rows = []
    started_all = time.time()
    for candidate in CANDIDATES:
        name = candidate["name"]
        out = candidate["out"]
        renders = candidate["renders"]
        if out.exists():
            shutil.rmtree(out)
        if candidate["kind"] == "reference" and renders.exists():
            shutil.rmtree(renders)
        out.mkdir(parents=True, exist_ok=True)
        renders.mkdir(parents=True, exist_ok=True)
        command = [
            sys.executable, str(VERIFIER / "verifier.py"),
            "--workspace", str(candidate["workspace"]),
            "--label", name,
            "--out-dir", str(out),
            "--renders", str(renders),
        ]
        print(f"\n=== [{name}] expected {candidate['expected']} :: {relative(candidate['workspace'])}")
        started = time.time()
        completed = subprocess.run(command, cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        elapsed = round(time.time() - started, 2)
        console_log = LOGS / f"{name}_verifier_console.log"
        console_log.write_text(completed.stdout or "", encoding="utf-8")
        print((completed.stdout or "").strip())
        report = None
        report_path = out / "verifier_report.json"
        try:
            report = json.loads(report_path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            print(f"[matrix] missing/invalid report for {name}: {exc}")
        verdict = report["verdict"] if report else "ERROR"
        ok = verdict == candidate["expected"]
        for source, target_name in (("node-test.tap.log", f"{name}_node-test.tap.log"), ("ui-chromium.log", f"{name}_ui-chromium.log")):
            src = out / "logs" / source
            if src.exists():
                shutil.copyfile(src, LOGS / target_name)
        row = {
            "name": name, "kind": candidate["kind"], "description": candidate["description"],
            "expected": candidate["expected"], "verdict": verdict, "expectationMet": ok,
            "workspace": relative(candidate["workspace"]),
            "report": relative(report_path) if report_path.exists() else None,
            "rendersDir": relative(renders),
            "elapsedSeconds": elapsed, "verifierExitCode": completed.returncode,
            "contract": None, "ui": None,
            "logs": {
                "console": relative(console_log),
                "nodeTest": relative(LOGS / f"{name}_node-test.tap.log"),
                "uiChromium": relative(LOGS / f"{name}_ui-chromium.log"),
            },
        }
        if report:
            row["contract"] = {
                "tests": report["contract"].get("tests"), "pass": report["contract"].get("pass"),
                "fail": report["contract"].get("fail"), "exitCode": report["contract"].get("exitCode"),
                "failedNames": report["contract"].get("failedNames", []),
            }
            row["ui"] = {
                "total": report["ui"].get("total"), "pass": report["ui"].get("pass"),
                "fail": report["ui"].get("fail"), "exitCode": report["ui"].get("exitCode"),
                "failedNames": [item.get("name") for item in report["ui"].get("checks", []) if not item.get("ok")],
                "renders": len(report["ui"].get("renders", [])), "fatal": report["ui"].get("fatal"),
            }
        rows.append(row)

    matrix = {
        "schema": "sundial-verifier-matrix/1",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "elapsedSeconds": round(time.time() - started_all, 2),
        "allExpectationsMet": all(row["expectationMet"] for row in rows),
        "candidates": rows,
    }
    (REPORTS / "matrix.json").write_text(json.dumps(matrix, ensure_ascii=False, indent=2), encoding="utf-8")

    md = [
        "# Verifier matrix - order 20947",
        "",
        f"Generated {matrix['generatedAt']} in {matrix['elapsedSeconds']} s. All expectations met: **{matrix['allExpectationsMet']}**.",
        "",
        "| candidate | kind | expected | actual | contract pass/fail | UI checks pass/fail | PNG |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        contract = row.get("contract") or {}
        ui = row.get("ui") or {}
        md.append(
            f"| `{row['name']}` | {row['kind']} | {row['expected']} | {row['verdict']} | "
            f"{contract.get('pass')}/{contract.get('fail')} | {ui.get('pass')}/{ui.get('fail')} | {ui.get('renders', 0)} |"
        )
    md += ["", "## Why each candidate behaves that way", ""]
    for row in rows:
        md.append(f"### `{row['name']}` ({row['kind']}, expected {row['expected']}, got {row['verdict']})")
        md.append("")
        md.append(row["description"])
        md.append("")
        failed_contract = (row.get("contract") or {}).get("failedNames") or []
        failed_ui = (row.get("ui") or {}).get("failedNames") or []
        if failed_contract:
            md.append("Contract failures:")
            md += [f"- {item}" for item in failed_contract]
            md.append("")
        if failed_ui:
            md.append("UI failures:")
            md += [f"- {item}" for item in failed_ui]
            md.append("")
        if not failed_contract and not failed_ui:
            md.append("No failed checks.")
            md.append("")
    md += ["## Evidence files", "",
           "- Each candidate's `verifier/reports/<name>/verifier_report.json` + `SUMMARY.md`.",
           "- Raw TAP and Chromium logs: `logs/<name>_node-test.tap.log`, `logs/<name>_ui-chromium.log`.",
           "- Reference PNG screenshots: `renders/`; other candidates: `verifier/reports/<name>/renders/`.",
           ""]
    (REPORTS / "matrix.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    print("\n=== MATRIX ===")
    for row in rows:
        print(f"{row['name']:32s} expected={row['expected']:4s} verdict={row['verdict']:4s} expectationMet={row['expectationMet']}")
    print(f"allExpectationsMet={matrix['allExpectationsMet']}")
    return 0 if matrix["allExpectationsMet"] else 1


if __name__ == "__main__":
    sys.exit(main())
