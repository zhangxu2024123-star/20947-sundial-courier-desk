#!/usr/bin/env python3
"""Independent verifier for order 20947 - Sundial Courier Desk cross-platform.

Usage (from anywhere):

    python verifier/verifier.py --workspace solution/workspace --label reference
    python verifier/verifier.py --workspace initial/workspace --label initial \\
        --out-dir verifier/reports/initial --renders verifier/reports/initial/renders
    python verifier/run_matrix.py

What it does
------------
1. Runs the independent Node 22 contract suite (verifier/tests/contract.test.cjs)
   with `node --test --test-reporter=tap`; the candidate's own test/ is never used.
2. Runs the independent Playwright Chromium suite (verifier/tests/ui.chromium.test.cjs)
   which boots the candidate's Node HTTP preview bridge, drives a real Chromium
   across desktop/narrow/touch contexts, keyboard profiles and dialogs, and
   writes real PNG screenshots.
3. Saves raw logs, structured results and a report under the output directory,
   then exits 0 only when both suites pass.

The verifier never launches Electron: Electron.exe crashes on the authoring
machine (see ENVIRONMENT.md). The Electron shell is covered only by node --check
plus presence/security assertions in the contract suite. Chromium preview runs
are clearly labelled as Node HTTP harness runs, not native OS or Electron runs.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform as py_platform
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

VERIFIER_DIR = Path(__file__).resolve().parent
PKG_ROOT = VERIFIER_DIR.parent
TESTS_DIR = VERIFIER_DIR / "tests"
CONTRACT_TEST = TESTS_DIR / "contract.test.cjs"
UI_TEST = TESTS_DIR / "ui.chromium.test.cjs"
EXPECTED_UI_CHECKS = 9


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def find_node(explicit: str | None) -> tuple[str, str]:
    node = explicit or os.environ.get("SUNDIAL_NODE") or shutil.which("node")
    if not node:
        raise SystemExit("node was not found on PATH; pass --node <path-to-node-22>")
    try:
        out = subprocess.run([node, "--version"], capture_output=True, text=True, timeout=30)
    except Exception as exc:  # noqa: BLE001
        raise SystemExit(f"cannot run node at {node}: {exc}")
    version = (out.stdout or out.stderr).strip()
    if out.returncode != 0:
        raise SystemExit(f"node --version failed for {node}: {version}")
    return node, version


def find_pw_core() -> str | None:
    candidates: list[str] = []
    if os.environ.get("PW_CORE"):
        candidates.append(os.environ["PW_CORE"])
    appdata = os.environ.get("APPDATA", "")
    local = os.environ.get("LOCALAPPDATA", "")
    candidates += [
        "D:/vueTemp/node/node_global/node_modules/openclaw/node_modules/playwright-core",
        str(Path(appdata) / "npm" / "node_modules" / "playwright-core") if appdata else "",
        str(Path(local) / "ms-playwright" / "node_modules" / "playwright-core") if local else "",
    ]
    for candidate in candidates:
        if candidate and (Path(candidate) / "index.js").exists():
            return candidate
    return None


def find_chrome() -> str | None:
    for key in ("CHROME_EXE", "CHROME_PATH"):
        value = os.environ.get(key)
        if value and Path(value).exists():
            return value
    roots = [os.environ.get("PLAYWRIGHT_BROWSERS_PATH"), str(Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright") if os.environ.get("LOCALAPPDATA") else "", str(Path.home() / ".cache" / "ms-playwright")]
    for root in roots:
        if not root or not Path(root).is_dir():
            continue
        dirs = sorted([d for d in Path(root).iterdir() if d.is_dir() and re.match(r"chromium-\d+$", d.name)], key=lambda d: d.name, reverse=True)
        for directory in dirs:
            for rel in ("chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"):
                full = directory / rel
                if full.exists():
                    return str(full)
    for candidate in (
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ):
        if Path(candidate).exists():
            return candidate
    return None


def run_process(command: list[str], cwd: Path, env: dict[str, str], log_path: Path, timeout: int) -> tuple[int, float, str]:
    started = time.time()
    try:
        completed = subprocess.run(
            command, cwd=str(cwd), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            timeout=timeout, encoding="utf-8", errors="replace",
        )
        code = completed.returncode
        output = completed.stdout or ""
    except subprocess.TimeoutExpired as exc:
        code = 124
        partial = exc.stdout or ""
        if isinstance(partial, bytes):
            partial = partial.decode("utf-8", "replace")
        output = partial + f"\n[TIMEOUT after {timeout}s]\n"
    elapsed = round(time.time() - started, 2)
    log_path.parent.mkdir(parents=True, exist_ok=True)
    log_path.write_text(f"$ {' '.join(command)}\n# cwd: {cwd}\n# elapsed: {elapsed}s\n# exit: {code}\n\n{output}", encoding="utf-8")
    return code, elapsed, output


def parse_tap(output: str) -> dict:
    def number(pattern: str) -> int | None:
        match = re.search(pattern, output, re.MULTILINE)
        return int(match.group(1)) if match else None

    failed = [m.group(1).strip() for m in re.finditer(r"^not ok \d+ - (.+)$", output, re.MULTILINE)]
    passed_names = [m.group(1).strip() for m in re.finditer(r"^ok \d+ - (.+)$", output, re.MULTILINE)]
    return {
        "tests": number(r"^# tests (\d+)$"),
        "pass": number(r"^# pass (\d+)$"),
        "fail": number(r"^# fail (\d+)$"),
        "cancelled": number(r"^# cancelled (\d+)$"),
        "failedNames": failed,
        "passedNames": passed_names,
    }


def read_json(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return None


def write_summary_md(report: dict, destination: Path) -> None:
    lines = [
        f"# Verifier run - {report['label']}",
        "",
        f"- **Verdict: {report['verdict']}**",
        f"- Workspace: `{report['workspace']}`",
        f"- Generated: {report['generatedAt']}",
        f"- Node: `{report['node']['version']}` at `{report['node']['path']}`",
        f"- Host: {report['host']['system']} {report['host']['release']} ({report['host']['machine']})",
        "",
        "## Contract suite (`node --test` on `verifier/tests/contract.test.cjs`)",
        "",
        f"- exit code {report['contract']['exitCode']}, tests {report['contract'].get('tests')}, pass {report['contract'].get('pass')}, fail {report['contract'].get('fail')}",
        "",
    ]
    for name in report["contract"].get("failedNames", []):
        lines.append(f"- FAILED: {name}")
    lines += ["", "## Chromium UI suite (`verifier/tests/ui.chromium.test.cjs`)", "",
              f"- exit code {report['ui']['exitCode']}, checks total {report['ui'].get('total')}, pass {report['ui'].get('pass')}, fail {report['ui'].get('fail')}",
              f"- PNG screenshots: {len(report['ui'].get('renders', []))}"]
    for render in report["ui"].get("renders", []):
        lines.append(f"  - `{render.get('file')}` {render.get('width')}x{render.get('height')} {render.get('bytes')} bytes")
    lines.append("")
    for item in report["ui"].get("checks", []):
        if item.get("ok"):
            lines.append(f"- PASS: {item.get('name')} - {item.get('detail', '')}")
        else:
            lines.append(f"- FAIL: {item.get('name')} - {str(item.get('error', ''))[:500]}")
    if report["ui"].get("fatal"):
        lines += ["", "UI FATAL: " + str(report["ui"]["fatal"])[:1000]]
    lines += ["", "## Logs", ""]
    for name, rel in report.get("logs", {}).items():
        lines.append(f"- {name}: `{rel}`")
    destination.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Independent verifier for order 20947")
    parser.add_argument("--workspace", default=str(PKG_ROOT / "solution" / "workspace"))
    parser.add_argument("--label", default=None)
    parser.add_argument("--out-dir", default=None, help="report output dir (default verifier/reports/<label>)")
    parser.add_argument("--renders", default=None, help="directory for Chromium PNG evidence")
    parser.add_argument("--node", default=None)
    parser.add_argument("--timeout-contract", type=int, default=300)
    parser.add_argument("--timeout-ui", type=int, default=600)
    args = parser.parse_args(argv)

    workspace = Path(args.workspace).resolve()
    label = args.label or workspace.parent.name or "candidate"
    out_dir = Path(args.out_dir).resolve() if args.out_dir else (VERIFIER_DIR / "reports" / label).resolve()
    renders = Path(args.renders).resolve() if args.renders else (out_dir / "renders").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    renders.mkdir(parents=True, exist_ok=True)
    logs_dir = out_dir / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)

    missing = [str(rel) for rel in ("package.json", "src/api.cjs", "src/server/harness-server.cjs", "src/renderer/app.js", "src/renderer/style.css") if not (workspace / rel).exists()]
    if missing:
        print(f"workspace is missing required files: {missing}", file=sys.stderr)
        return 2

    node, node_version = find_node(args.node)
    env = os.environ.copy()
    env["SUNDIAL_WORKSPACE"] = str(workspace)
    env["SUNDIAL_RENDERS"] = str(renders)
    env["SUNDIAL_UI_RESULT"] = str(out_dir / "ui-checks.json")
    pw_core = find_pw_core()
    chrome = find_chrome()
    if pw_core:
        env["PW_CORE"] = pw_core
    if chrome:
        env["CHROME_EXE"] = chrome
    env.setdefault("NODE_OPTIONS", "")

    print(f"[verifier] label={label} workspace={workspace}")
    print(f"[verifier] node {node_version} at {node}")

    contract_code, contract_elapsed, contract_out = run_process(
        [node, "--test", "--test-reporter=tap", str(CONTRACT_TEST)],
        workspace, env, logs_dir / "node-test.tap.log", args.timeout_contract,
    )
    tap = parse_tap(contract_out)
    print(f"[verifier] contract exit={contract_code} tests={tap.get('tests')} pass={tap.get('pass')} fail={tap.get('fail')} ({contract_elapsed}s)")
    for name in tap["failedNames"]:
        print(f"           contract FAIL: {name}")

    ui_result_path = out_dir / "ui-checks.json"
    if ui_result_path.exists():
        ui_result_path.unlink()
    ui_code, ui_elapsed, ui_out = run_process(
        [node, str(UI_TEST)], workspace, env, logs_dir / "ui-chromium.log", args.timeout_ui,
    )
    ui_result = read_json(ui_result_path) or {}
    ui_checks = ui_result.get("checks", [])
    ui_total = ui_result.get("totals", {}).get("total")
    ui_pass = ui_result.get("totals", {}).get("pass")
    ui_fail = ui_result.get("totals", {}).get("fail")
    ui_renders = ui_result.get("renders", [])
    ui_fatal = ui_result.get("fatal")
    print(f"[verifier] ui exit={ui_code} total={ui_total} pass={ui_pass} fail={ui_fail} png={len(ui_renders)} ({ui_elapsed}s)")
    for item in ui_checks:
        if not item.get("ok"):
            print(f"           ui FAIL: {item.get('name')} :: {str(item.get('error', ''))[:300]}")
    if ui_fatal:
        print(f"           ui FATAL: {str(ui_fatal)[:500]}")

    contract_ok = (
        contract_code == 0 and tap.get("tests") == 12 and tap.get("pass") == 12 and tap.get("fail") == 0
    )
    ui_ok = (
        ui_code == 0 and ui_total == EXPECTED_UI_CHECKS and ui_pass == EXPECTED_UI_CHECKS
        and ui_fail == 0 and not ui_fatal and len(ui_renders) >= 5
    )
    verdict = "PASS" if (contract_ok and ui_ok) else "FAIL"

    reports = {
        "contract": {
            "command": f'"{node}" --test --test-reporter=tap "{CONTRACT_TEST}"',
            "exitCode": contract_code, "elapsedSeconds": contract_elapsed, **tap,
        },
        "ui": {
            "command": f'"{node}" "{UI_TEST}"',
            "exitCode": ui_code, "elapsedSeconds": ui_elapsed,
            "total": ui_total, "pass": ui_pass, "fail": ui_fail,
            "checks": ui_checks, "renders": ui_renders, "fatal": ui_fatal,
            "expectedChecks": EXPECTED_UI_CHECKS,
        },
    }
    report = {
        "schema": "sundial-verifier-report/1",
        "label": label,
        "verdict": verdict,
        "workspace": str(workspace),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "node": {"path": node, "version": node_version},
        "host": {
            "system": py_platform.system(), "release": py_platform.release(),
            "machine": py_platform.machine(), "python": sys.version.split()[0],
            "platform": sys.platform,
        },
        "browser": {"executable": chrome or "not found", "playwrightCore": pw_core or "not found"},
        "contract": reports["contract"],
        "ui": reports["ui"],
        "logs": {
            "contract": "logs/node-test.tap.log",
            "ui": "logs/ui-chromium.log",
            "uiChecks": "ui-checks.json",
        },
        "verifierHashes": {
            "verifier.py": sha256_file(Path(__file__).resolve()),
            "tests/contract.test.cjs": sha256_file(CONTRACT_TEST),
            "tests/ui.chromium.test.cjs": sha256_file(UI_TEST),
        },
        "limitations": [
            "Electron shell was not launched: Electron.exe crashes on the authoring machine. Electron is covered by node --check plus static presence/security assertions only.",
            "Chromium UI checks run against the Node HTTP preview bridge on the Windows host; darwin/linux profiles are simulated with injected HOME paths, not native macOS/Linux runs.",
        ],
    }
    report_path = out_dir / "verifier_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    write_summary_md(report, out_dir / "SUMMARY.md")
    print(f"[verifier] VERDICT {verdict} | report {report_path}")
    return 0 if verdict == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
