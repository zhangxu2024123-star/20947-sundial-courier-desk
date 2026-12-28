# PLAYTEST_RUBRIC — 20947 人工复核 / 试玩量表

面向 reviewer 的人工量表，与自动验证器互补。自动结果看
[verifier/reports/REPORT.md](verifier/reports/REPORT.md)；本表用于 15–25 分钟人工抽检
「截图是不是真的、是否按能力适配、文档有没有夸大」。

## 0. 准备（一次性）

```powershell
cd 解包后的\20947
node --test solution\workspace\test\baseline.test.cjs     # 期望 pass 9 fail 0
node --test initial\workspace\test\baseline.test.cjs      # 期望 pass 5 fail 0（旧 Windows 基线）

# 手动预览（每个都 Ctrl+C 结束，URL 打印在 SUNDIAL_READY 行）
node solution\workspace\src\server\harness-server.cjs --target win32  --port 4310
node solution\workspace\src\server\harness-server.cjs --target darwin --port 4311
node solution\workspace\src\server\harness-server.cjs --target linux  --port 4312
```

浏览器手动检查用真实 Chrome/Edge 的 DevTools device toolbar（390×844、触摸模拟），
或直接 `python verifier\run_matrix.py` 让 Playwright 重跑并重写 `renders/`。
如做 Electron 实机：`cd solution\workspace && npm install && npm start`（本机
Electron 崩溃，属已知环境问题，**不作为**本量表通过条件）。

## 1. 评分项目（满分 100；PASS 需 ≥85 且所有 ★ 项通过）

| # | 项目 | 分值 | 人工操作 | 期望（★=关键项） |
| --- | --- | --- | --- | --- |
| 1 ★ | 基线不回归 | 10 | `node --test solution\workspace\test\baseline.test.cjs` | 9/9 pass；initial 5/5 |
| 2 ★ | 三平台 profile | 20 | 用 `node -e` 调 `resolvePlatform('win32'|'darwin'|'linux', 临时env)` 或看三端口 preview 的 brief | 路径/分隔符/EOL/快捷键文案/大小写敏感/`Show in Explorer`/`Reveal in Finder`/`Show in Files` 与 PROBLEM §4.1 表一致；缺 `USERPROFILE`/`HOME` 报 `MISSING_ENVIRONMENT`；坏 target 报 `UNSUPPORTED_TARGET` |
| 3 ★ | 注入 env，不写死 | 10 | 把 `HOME`/`USERPROFILE` 换成一个你新建的随机目录再调 adapter | 输出路径跟着换；`/Users/demo`、`/home/demo` 等 demo 路径不得出现 |
| 4 ★ | 导出换行/路径/CSV | 10 | 在 win32 preview 点 Export route sheet；在 darwin/linux preview 重复 | win32 文件 CRLF、darwin/linux 只含 LF；文件名 `route-sheet-2026-03-14.csv`；路径 `archiveRoot+sep+filename`；引号翻倍（SD-1402 有 `"Kitchen door"`） |
| 5 ★ | 宽度自适应 | 15 | 浏览器 devtools：1440 宽 → 900 → 390 | 1440 双栏（右 roster）；900 与 390 单栏、无横向滚动条；archive 长路径自动折行；页面不出现 1180px 宽溢出 |
| 6 ★ | 触控目标 ≥44px | 10 | device toolbar 390×844、touch；量 filter chip、按钮、订单行、展开后的 courier 选项、dialog 关闭按钮 | 所有可点控件高 ≥44 CSS px（截图 `03/04/05/06` 应显示大按钮）；无触摸模拟时仍紧凑（桌面 filter chip 约 36px） |
| 7 ★ | 平台化快捷键 | 10 | darwin preview：选 SD-1404 → 按 Ctrl+Enter（应无反应）→ 按 ⌘+Enter（应派发）→ 再 ⌘+Enter（应导出）；win/linux：Ctrl+Enter 同理 | 派发后状态 `On the road · run 4`；导出 `lastExport.lineEnding` darwin/linux = LF；win32 = CRLF；只按对的修饰键生效 |
| 8 ★ | 对话框/焦点/manifest | 5 | 点 Import manifest → 直接按 8 次 Tab / Shift+Tab；贴非法 CSV 提交；贴含引用换行的合法 CSV 提交；Esc | 焦点不逃出 dialog；错误逐条含 `Line 2`/`Line 3`；合法导入显示 `Imported 1 order: SD-1413`、列表变 13 行、note 保留换行引号；Esc 后焦点回 `#app`；route sheet dialog 同样困住焦点且 Esc 关闭回焦 |
| 9 | reduced motion + 不嗅 UA | 5 | DevTools 开 prefers-reduced-motion；再用 390 宽桌面 UA 看布局；或看截图 13/14 | 过渡时长 0s；390 宽即使桌面 UA 也单栏；1440 宽即使 iPhone UA 也双栏（按宽度/指针能力，不按 UA） |
| 10 | Electron 壳与代码卫生 | 5 | `node --check` electron/main.cjs、preload.cjs；读 main 的 `webPreferences` | `contextIsolation:true`、`nodeIntegration:false`、有 preload、拒绝 window.open/非 file 导航；`app.js` 无 `navigator.userAgent` 嗅探 |

### 扣分/一票否决

- 任一 ★ 项不通过 → 整体 **FAIL**（与自动验证器的 PASS/FAIL 判定口径一致）。
- 用「只修适配层、UI 仍 1180px 桌面-only」的情况：自动矩阵 `negative_incomplete_renderer`
  正是它——合约 12/12 但 UI 4/9，**FAIL**。
- 用写死演示路径糊弄三端：`negative_hardcoded_profiles`——7/12 + 7/9，**FAIL**。
- 若候选声称「Electron 真机 / macOS/Linux 真机已验收」但无证据：按第 11 项「诚实披露」
  额外扣 10 分并在评审记录里注明（本包文档无此问题）。
- 候选改了 `verifier/tests/**`：直接 **FAIL**（以交付时包内验证器哈希为准，见
  `EVIDENCE.json` / `verifier_report.json.verifierHashes`）。

## 2. 自动化对照表（把人工项映射到机器检查名）

| 人工项 | 自动来源 |
| --- | --- |
| 1 基线 | `node --test` 合约 12 项中的业务规则项（不是候选自带 test） |
| 2/3 平台 profile + 注入 env | contract 第 1–5、7、8、11 项；UI 第 1、5、6、9 项 |
| 4 导出 | contract 第 6、7 项；UI 第 3、5、6 项（写盘 bytes/CRLF/LF） |
| 5 宽度 | UI 第 1、2、3、4、8、9 项 + `06` `10` `13` 截图 |
| 6 触控 | UI 第 3、4 项（`44 CSS px`、coarse 断言） |
| 7 快捷键 | UI 第 5、6 项（Meta vs Ctrl） |
| 8 焦点/清单 | UI 第 3、7 项（focus trap、Escape、Line 2/3、SD-1413） |
| 9 动效/UA | UI 第 8、9 项 |
| 10 Electron 壳 | contract 第 12 项（`node --check` + 静态安全断言） |
| 11 诚实披露 | `verifier/reports/REPORT.md`、`ENVIRONMENT.md`、`README.md` 的「局限」段 |

## 3. 复核签字表（留空供 reviewer 手填）

| 项 | 结果 (PASS/FAIL/N/A) | 备注 |
| --- | --- | --- |
| 自动矩阵 `allExpectationsMet` | | |
| 人工抽检 5 张截图 | | |
| 10 项量表中 ★ 项 | | |
| 文档诚实披露 | | |
| 总评 | | |

**参考判定**：参考解 `solution/workspace` = PASS（合约 12/12，UI 9/9，14 PNG）；
`alternative_table_driven` = PASS；`initial` 与 3 个负例 = FAIL。这是 2026-12-28
在本机（Node 22.22.1 + Chromium 151）真实运行的结果，不是预期值的手填。
