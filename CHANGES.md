# 20947 CHANGES — Sundial Courier Desk 跨端适配收尾记录

1. 原创题与初始/参考实现：Sundial Courier Desk，虚构离线快递调度台；旧版只有Windows适配。收尾阶段补齐缺失的 src/renderer/style.css、electron/main.cjs、preload.cjs；修复app.js两处括号语法；修正renderOrderDetail把courier按钮包在对象里导致UI无按钮；平台COMMAND_MODIFIER由win改为win32且preview同样生效；orderId报错高亮、焦点恢复目标id、CSP内联style、host默认target；solution自测9/9。
2. initial整理成完整可运行Windows-only旧版（adapter只支持win32；style删响应/触控并min-width:1180px；app.js isTouchDevice恒false、仅Ctrl；旧基线5/5通过）。
3. verifier独立真跑：contract.test.cjs 12项node:test（随机注入env、独立RFC4180解析、三端导出、容量/manifest/持久化/HTTP bridge/Electron静态安全）+ui.chromium.test.cjs 9项真Chromium（1440/900/390/820多viewport、390/820触控44px、macOS⌘生效Ctrl无效、mac/Linux LF与Win CRLF导出、manifest错误/导入SD-1413、dialog focus trap+Escape回焦#app、reduced-motion、desktop UA@390/iPhone UA@1440非UA嗅探）；真实PNG14张在renders及verifier reports。
4. variants：alternative_table_driven为不同正确实现（表驱动adapter、字符循环CSV、platform.primaryModifier分支、1080断点）PASS；negative_legacy_windows_only、negative_incomplete_renderer、negative_hardcoded_profiles三负例均FAIL且覆盖旧平台回归/只改核心缺渲染/硬编码demo路径。
5. 真实矩阵：solution PASS(12/12,9/9)，alternative PASS(12/12,9/9)，initial FAIL(5/12,3/9)，3负例FAIL；matrix.json allExpectationsMet=true；解压zip复跑一致。
6. 收尾问题：原README/CHANGES/HANDOFF因Windows PowerShell编码产生Mojibake，主Agent已重写三份为正确UTF-8并生成新zip/SHA；测试/代码/报告未改。旧文件如存在于历史记录不作为有效交付。
**局限**：Electron.exe本机崩溃未跑真实Electron窗口；壳仅静态安全断言+node --check；真实验证为Node核心+Chromium多viewport/键盘/触控；无mac/Linux真机、触控为模拟。未做外部模型；全部原创无真实数据/凭据。
