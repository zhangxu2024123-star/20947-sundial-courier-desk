# 20947 · Sundial Courier Desk — B5 跨端适配（Electron 桌面端 · 专家）交付包 v1

原创虚构的离线快递调度台 Sundial Courier Desk：Electron 桌面壳 + 原生 HTML/CSS/JS 渲染层 + Node 核心，原版只在 Windows 可跑；任务将其改造成 Windows / macOS / Linux 三端可用，同时适配宽窄窗口与触控、平台化快捷键、CSV 导出 CRLF/LF、路径/存储/权限适配，且不破坏原有调度业务。题面见 `PROBLEM.md` 与各 workspace 的说明；`initial/workspace` 为故意 Windows-only 的 v1，`solution/workspace` 为完整参考实现，`variants/alternative_table_driven` 为不同正确实现，另有3个定向负例。

**真实实测（Node v22.22.1 + 真实 Chromium 151.0.7922.34 / Playwright-core 1.58.2，2026-12-28）**：solution **PASS，12/12 contract + 9/9 UI**；alternative_table_driven **PASS，12/12 + 9/9**；initial **FAIL，5/12 + 3/9**（旧 Windows 行为可运行但跨端契约失败）；negative_legacy_windows_only FAIL 5/12 +7/9；negative_incomplete_renderer FAIL12/12+4/9；negative_hardcoded_profiles FAIL7/12+7/9；`verifier/reports/matrix.json` `allExpectationsMet=true`。解压zip到临时目录复跑 `python verifier/run_matrix.py` 同样全6项符合预期。

证据：`verifier/reports/`逐候选 verifier_report/SUMMARY/ui-checks/logs与总 REPORT.md；`renders/` 14张真实PNG（1440/900/390/820 viewport、390&820触控44px、macOS⌘/Ctrl、Win CRLF与mac/Linux LF导出、focus trap、reduced-motion、UA vs viewport）；`logs/`19个原始运行日志；`EVIDENCE.json`记录PNG尺寸/字节/SHA；根 SHA256SUMS 245行；文档 README/PROBLEM/ENVIRONMENT/RIGHTS/CHANGES/HANDOFF/PLAYTEST_RUBRIC/verifier REPORT。
**验证口径/局限**：Electron.exe 在本机启动崩溃，未做真实Electron窗口/原生IPC验收，壳仅 node --check + 静态安全断言（contextIsolation:true,nodeIntegration:false,preload）；真实验证为 Node 主进程核心 + Chromium真实多viewport/键盘/触控渲染。无 macOS/Linux 真机；darwin/linux 用注入 HOME/XDG 的 Node HTTP preview profile 同核心同渲染层真跑，footer注明 Local preview bridge。触控为Chromium模拟非实体设备。无真人评分、无第三方素材。全部原创虚构无真实数据/凭据，授权AI训练评测改写。

目录：`initial/`、`solution/`（含参考）、`variants/`、`verifier/`、`renders/`、`reports/`、`logs/`、`EVIDENCE.json`、`SHA256SUMS.txt`。
