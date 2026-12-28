# 20947 HANDOFF — Sundial Courier Desk 跨端适配专家题

状态：完整内部验收通过；尚未平台提交。题目交付：initial（Windows-only 旧版可运行）、solution完整修复、alternative_table_driven不同正确实现PASS、3个负例FAIL；独立verifier真跑 Node+真实Chromium；全部报告在 verifier/reports 与 reports，渲染图在 renders。

**结果**（Node22.22.1, Chromium151.0.7922.34, Playwright-core1.58.2）：solution PASS（contract12/12,UI9/9,14PNG）；alternative_table_driven PASS（12/12,9/9）；initial FAIL（5/12,3/9）；negative_legacy_windows_only FAIL（5/12,7/9）；negative_incomplete_renderer FAIL（12/12,4/9）；negative_hardcoded_profiles FAIL（7/12,7/9）；matrix.json allExpectationsMet=true (6/6 expected)。解压副本复跑 python verifier/run_matrix.py 一致。

**测试覆盖**：随机注入 env、独立RFC4180 CSV解析、三端导出、容量/manifest/persistence/HTTP bridge/Electron安全静态断言；UI真Chromium at 1440/900/390/820、触控44px、macOS⌘ vs Ctrl、Win CRLF vs mac/Linux LF、manifest错误行号/导入SD-1413、dialog focus trap/Escape回焦/reduced-motion、desktop UA@390与iPhone UA@1440证明非UA嗅探。真实PNG14张与EVIDENCE.json尺寸/SHA。

**复跑**：在此包目录执行 `python verifier\run_matrix.py`（约50-80s）。新环境需已装Node22、Playwright-core、Chromium；原验证机固定版本见ENVIRONMENT.md。 
**已知局限**：本机Electron.exe启动崩溃，Electron壳仅node --check+静态安全检查，未跑真实Electron窗口；无macOS/Linux真机，用Node注入HOME/XDG的preview profile与真Chromium验证；触控为模拟非真设备；无真人/外部模型。 
**文档注意**：原代理写的 README/CHANGES/HANDOFF经PowerShell通道出现Mojibake；交付前已由主Agent将这些损坏文档重写为正确UTF-8，代码/测试/报告未因此改动。若需旧轨迹，可在提交记录/会话日志查；本HANDOFF为权威。
