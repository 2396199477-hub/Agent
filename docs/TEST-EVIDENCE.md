# 测试与发布证据索引（TEST-EVIDENCE）— 任务 D3 文档（更新至 fp.15）

- 更新日期：2027-01-01（Asia/Shanghai）
- 当前版本：**`0.3.0-fp.15`**（G4/G5/G6，**真机基础验证通过**，2027-01-01 13:59:50 +08 报告 `(4)`）；当前成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`（314,958 字节，SHA-256 `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`）；当前基线 `release/baselines/fp.15.json`（`device-basic-fp.15`），`fp.14.json`/`fp.13.json`/`fp.11.json` 为历史已验证
- 口径说明：除“真机冒烟（用户报告）”一栏外，下列“通过”均为**本机模拟宿主（假 Cordis 上下文）+ 静态检查 + 本机脚本**的结果，不等同于真机逐项验收。

## 1. 版本证据表

| 版本 | 批次 | 任务数 | 测试数（当时） | selftest 负例 | zip 大小（字节） | zip SHA-256 | 阶段文档 |
|---|---|---|---|---|---|---|---|
| 0.3.0-fp.4 | 基线快照 | — | — | — | 274,039 | `e63cf04e6f573a69db976bd124df9125c3a992772d5a0f55573c40a9d4699070` | `_compare\对比清单.md`、`_compare\P0-P1-改造计划.md` |
| 0.3.0-fp.5 | P0 | 10 | 55 | 6 类（0/2/3/4/5/6） | 282,927 | `b00d4c5251aa4c3cb700349f01f525b6a9c8e94d7f476829837c708923b24142` | 对话与任务总览 |
| 0.3.0-fp.6 | P1 | 4 | 69 | 6 类 | 292,457 | `ebba532eccb24cc2ea9b4357405933318fe33e0d26b8b24ecf80d9ae993427e5` | 对话与任务总览 |
| 0.3.0-fp.7 | T1/T2/T3 | 3 | 80 | 6 类 | 303,091 | `0eb724ead913dcc9ca9e6b350bbb022ae1476a3de572f7e7b60f1308137ef0e5` | `docs/SELF-CHECK-REPORT-fp.7.md` |
| 0.3.0-fp.8 | H1/H2/H3 | 3 | 95 | 6 类 | 304,320 | `dc9dfd720ba5bcac78c2feab1fc2db5163ed9bf58f662ff8d5f245a5a12148ae` | `docs/SELF-CHECK-REPORT-fp.8.md` |
| 0.3.0-fp.9 | B1/B2/B3 | 3 | 103 | 6 类 | 305,948 | `cfdeaf971e8270ce7a0fa6cf5c0dfeffe82f18f5e83b35b51dc9af622bdb77ba` | `docs/SELF-CHECK-REPORT-fp.9.md` |
| 0.3.0-fp.10 | C1/C2/C3 | 3 | 108 | 7 类（0/2/3/4/5/6/7） | 307,086 | `5c0785eb0de9fd3a40ba9c288dcff69c291b596e35d03e3735894ac9ae15e759` | `docs/SELF-CHECK-REPORT-fp.10.md` |
| 0.3.0-fp.11 | A1/A2/A3 | 3 | 115 | 7 类 | 307,616 | `cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051` | `docs/CUMULATIVE-REVIEW-fp.11.md`；真机记录 `docs/DEVICE-RUN-REPORT-fp.11.md` |
| 0.3.0-fp.12 | D1/D2/D3 | 3 | 121 | 7 类 | 307,951 | `720dac03402b88b8d9addc99b6e3b1aa86cee7d731dcf922d9d45a146ec7f31f` | `docs/CUMULATIVE-REVIEW-fp.12.md`；任务文档 D1 `DEVICE-RUN-REPORT-fp.11.md` / D2 `TASK-AB-SCORE.md` / D3 本文件 |
| 0.3.0-fp.13 | E1/E2/E3 | 3 | 130（收尾时 152） | 7 类 | 308,543 | `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486` | `docs/CUMULATIVE-REVIEW-fp.13.md`；**真机基础验证通过** `docs/DEVICE-VERIFY-fp.13.md`、基线 `release/baselines/fp.13.json` |
| 0.3.0-fp.14 | G1/G2/G3 | 3 | 164 | 7 类 | 310,262 | `4717e74bc9045b1c52e63913a063d028724763c7c8e7afcae3dec0601fd11e7c` | `docs/CUMULATIVE-REVIEW-fp.14.md`；**真机基础验证通过** `docs/DEVICE-VERIFY-fp.14.md`；基线 `release/baselines/fp.14.json`（历史已验证） |
| **0.3.0-fp.15（当前，真机基础验证通过）** | **G4/G5/G6** | **3** | **176** | **7 类** | **314,958** | **`c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`** | `docs/CUMULATIVE-REVIEW-fp.15.md`（第 7 节真机补记）；`docs/DEVICE-VERIFY-fp.15.md`；基线 `release/baselines/fp.15.json`；`TASK-G4-COMPATIBILITY.md` / `TASK-G5-STATUS-DIAGNOSTICS.md` / `TASK-G6-INSTALL-AUDIT.md` |

累计：11 个发布批次（P0、P1、fp.7~fp.15），**41 个发布任务**；另有维护批次 F（3）、修复轮 F-R（3）、**G6-R 收尾（3，未升级版本）**与设备验证/收尾记录（见总文档）。fp.15 运行期变更：`combat.mjs`（兼容性矩阵/分类/汇总）、`status.mjs`（diagnose + 中文状态 + compat）、`index.mjs`（report.diagnosis 赋值）；默认设置 25 键未改。**fp.15 已真机基础验证通过（2027-01-01 13:59:50 +08 报告 `(4)`）；当前基线 fp.15（`device-basic-fp.15`），fp.14 为历史已验证基线**。G6-R 收尾（版本仍 `0.3.0-fp.15`）修复 `install-audit.mjs` 漏报、补 4 例异常回归、修正 SHA256SUMS/README/TEST-EVIDENCE 口径；tests 180/180、基线 26 文件/180 用例/changeLog 7 条。

## 2. 真机状态

| 项 | 状态 | 证据 |
|---|---|---|
| fp.11 包真机整体冒烟 | **通过（用户报告，2026-12-31）**：“真机测试了都没有报错，运行正常” | `docs/DEVICE-RUN-REPORT-fp.11.md`；`docs/CUMULATIVE-REVIEW-fp.11.md` 第 8 节 |
| fp.11 逐项验收（`selftest` 字段、`status.json`、可选开关逐项、回退/卸载细节） | **待回填** | `docs/DEVICE-CHECKLIST.md` F 表；`DEVICE-RUN-REPORT-fp.11.md` 第 4 节；`release/baselines/fp.11.json` |
| fp.13 真机基础验证 | **通过**（2026-12-31 23:35:18 +08 报告 `(2)`）：`status.version`/`selftest.version`=`0.3.0-fp.13`、`selftest` 200 且 6/6 通过、`degraded:false`、`status active:true`、13 路由、25 设置键；设备（用户报告）iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6 | `docs/DEVICE-VERIFY-fp.13.md`、`release/baselines/fp.13.json`、`DEVICE-RUN-REPORT-fp.13-intake.md` 第 7 节 |
| fp.14 真机基础验证 | **通过**（2027-01-01 00:43:51 +08 报告 `(3)`）：`status.version`/`selftest.version`=`0.3.0-fp.14`、`selftest` 200 且 6/6 通过、`degraded:false`、`status active:true`、13 路由、25 设置键（默认值）、**`skills:{version:2,total:52,available:52}`（G1 修复真机确认）**；设备（用户报告）iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6；用户报告“14版本真机测试正常”。**G2 真机写入/重启/损坏回退、G3 真机长时间内存曲线未在本次报告验证** | `docs/DEVICE-VERIFY-fp.14.md`、`release/baselines/fp.14.json`、`CUMULATIVE-REVIEW-fp.14.md` 第 7 节 |
| fp.15 真机基础验证 | **通过**（2027-01-01 13:59:50 +08 报告 `(4)`）：`status.version`/`selftest.version`=`0.3.0-fp.15`、selftest 200 且 6/6、`degraded:false`、status active、13 路由、25 设置键默认、`skills 52/52`、`compat` 矩阵（1.2.6/1.2.7/1.2.8，overall unknown）、`diagnosis` 5 条全 info、无 error/warn；设备沿用用户此前报告（iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6）；用户报告“15已通过真机测试”。**G2 真机写/重启/回退、G3 真机长时内存、G6 真机运行未在本次报告验证**；报告 `(4)` 的 `⟦P135⟧` 占位符疑为采集链路遮盖，待确认 | `docs/DEVICE-VERIFY-fp.15.md`、`release/baselines/fp.15.json`、`CUMULATIVE-REVIEW-fp.15.md` 第 7 节 |
| 模型侧 A/B（`skillLibraryChars` 0 vs 4,000/8,000） | **未执行**（请求快照与评分/汇总工具已备齐） | `bench/ab-requests-0.3.0-fp.10.json`、`scripts/ab-score.mjs`、`docs/TASK-AB-SCORE.md` |

## 3. 当前验证命令与最近结果（fp.15）

| 检查 | 命令（在 `dsh-iron-purge-fish-pocket/`） | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | 64/64 文件通过 |
| 发布校验 | `node scripts/verify-release.mjs` | PASS（哈希、结构、版本、逐文件摘要、语法、repo 86/86 字节一致） |
| 负例自测 | `node scripts/verify-release.selftest.mjs` | 7/7（0/2/3/4/5/6/7） |
| 只读冒烟 | `node scripts/smoke-host.mjs` | exit 0（18 必需文件、8 vendor JS、52 技能、21 runtime/64 import 合规） |
| 发布完整性与隐私审计 | `node scripts/release-audit.mjs` | PASS（86 声明文件 ⇄ 87 归档文件；0 开发材料进包；0 隐私/密钥命中） |
| 仓库隐私与历史产物审计 | `node scripts/privacy-audit.mjs` | PASS（历史 12 个归档 / 1038 条目：0 开发材料、0 隐私命中；工作区 179 文本 0 命中；`bench/` 7 个文件已被 `.gitignore` 覆盖且 0 命中） |
| 测试 | `node --test test/*.test.mjs` | 180/180（26 个 `.test.mjs` + helpers，0 skipped；基线 26 文件/180 用例/changeLog 7 条；p18 8 例；`acceptance` 的 `testSummary` 同步记录） |
| 独立回归编排 | `node scripts/acceptance.mjs` | 9/9 结果项通过（syntax/pack/verify/verify-negative/smoke/privacy/tests/test-baseline/release-integrity）；`testSummary` declared/executed/pass=180/180/180、fail 0、skipped 0、baseline 180、match true；`release: archives 12, unchanged=true`；快照 `bench/acceptance-0.3.0-fp.15.json` |
| A/B 汇总器 | `node scripts/ab-score.mjs` | `no-results` → 保持默认 0（尚无 `bench/results/ab-*.json`） |

## 4. 当前运行参数（fp.15）

- 设置键 25 个；新增 9 个均为关闭/中性默认：`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`。
- 路由 16 个处理点 / 13 条路径（`/api/iron-purge/*`）。
- 技能 52 篇（reverse 8 / crack 8 / pentest 13 / redteam 23）；第三方技能许可 5 份。
- 测试 26 个 `.test.mjs` + helpers + `test-baseline.json`（基线 180 用例、changeLog 7 条）；脚本 16 个 `scripts/*.mjs`（含 `soak.mjs`、`install-audit.mjs`）。

## 5. 文档索引（按用途）

| 文档 | 用途 |
|---|---|
| `docs/DEVICE-RUN-REPORT-fp.11.md` | 真机冒烟记录（用户报告）与待回填清单（D1 文档） |
| `docs/TASK-AB-SCORE.md` | A/B 结果汇总器说明（D2 文档） |
| `docs/TEST-EVIDENCE.md` | 本文件（D3 文档） |
| `docs/TASK-E1-PRIVACY-GIT.md` | E1 文档：仓库隐私（历史归档/工作区/bench）+ Git 管理现状与规则 |
| `docs/TASK-E2-ACCEPTANCE-TRUST.md` | E2 文档：验收可信（解析 node:test 汇总，拒绝假通过） |
| `docs/DEVICE-BASELINE.md` + `release/baselines/fp.11.json` | E3 文档 + 机器可读真机基线（device-smoke-fp.11）与版本升级/回滚规则 |
| `docs/CUMULATIVE-REVIEW-fp.13.md` | 累计审查（E1/E2/E3 后） |
| `docs/CUMULATIVE-REVIEW-fp.11.md` / `CUMULATIVE-REVIEW-fp.12.md` | 累计审查（fp.11：A1/A2/A3；fp.12：真机冒烟 + D1/D2/D3） |
| `docs/SELF-CHECK-REPORT-fp.7.md … fp.10.md` | 每 3 个任务后的阶段自检报告 |
| `docs/DEVICE-CHECKLIST.md` | 真机前/真机中只读检查单（A–G） |
| `docs/PROVENANCE.md`、`NOTICE.md` | 借鉴边界与许可 |
| `CHANGELOG.md`、`README.md`、`README.en.md` | 版本记录与中英文说明 |

## 6. 复跑命令

```powershell
$node='<NODE_EXE>'
cd <REPO_ROOT>\dsh-iron-purge-fish-pocket
& $node scripts/syntax-check.mjs
& $node scripts/pack-release.mjs
& $node scripts/verify-release.mjs
& $node scripts/verify-release.selftest.mjs
& $node scripts/smoke-host.mjs
& $node scripts/release-audit.mjs
& $node scripts/privacy-audit.mjs
& $node --test test/*.test.mjs
& $node scripts/acceptance.mjs
& $node scripts/ab-score.mjs
```

预期：syntax 51/51；tests 130/130；verify PASS；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS；acceptance 7/7；ab-score `no-results`（尚未有结果文件时）。

## 7. 维护批次 F（2026-12-31，工程维护，未升级 fp.13）

- 版本不变：`0.3.0-fp.13`；fp.13 zip 与 `SHA256SUMS` 未变（308,543 字节 / `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`）。
- 测试：16 文件/130 用例 → **18 文件/139 用例**（新增 `p9-immutability` 3 例、`p10-integrity` 6 例；基线 `test/test-baseline.json` 记 139 并附变更原因）。
- 校验脚本：`syntax-check` 54/54；`pack-release --check` 为验证构建（不写 release/，`--official` 才正式发布且拒绝覆盖同版本）；`acceptance` 结果项 7 → **9**（`test-baseline`、`release-integrity` 新增），`testSummary` 显示 declared=executed=pass=139、fail=0、skipped=0、baseline=139、match=true、`releaseIntegrity.unchanged=true`；`privacy-audit` PASS（0 命中）。
- Git：Hermes 自带 Git 存在（`%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`，2.56.1.windows.1），已修正 E1 的“无 git”结论；实际仓库未 init/commit；临时仓库验证 tracked 155 文件、`bench/` 0、`release/` 13；未 push、未改远程。
- 任务文档：`TASK-F1-ARCHIVE-IMMUTABILITY.md`、`TASK-F2-TEST-INTEGRITY.md`、`TASK-F3-GIT-VERSION.md`；累计审查：`CUMULATIVE-REVIEW-F.md`。
- **修复轮 F1-R / F2-R（独立复现两个缺陷后修复，仍未升级 fp.13）**：`pack-release.mjs` 严格参数解析（冲突/未知/缺值/重复 → exit 2 写入前失败；三模式互斥）、`--official` 排他创建 `wx` + 原子 SHA256SUMS、`--out` 大小写/穿越保护；`test-baseline.mjs` 重写（拒绝 `--total`、必须真实全绿运行、零测试守卫、原子写失败原文件不变）。新增 `test/p11-fix-regression.test.mjs` 8 例；测试 **139 → 147 用例 / 19 个 `.test.mjs`**；syntax 55/55；acceptance **9/9**（declared/executed/pass 147、fail 0、skipped 0、baseline 147、release unchanged）；10 个历史 zip 与 `SHA256SUMS`（sha256 `5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c`）不变。文档：`TASK-F1R-ARCHIVE-FIX.md`、`TASK-F2R-BASELINE-FIX.md`、`CUMULATIVE-REVIEW-F-R.md`。
- **F1-R 补充收尾（硬链接别名保护，仍未升级 fp.13；当前最终口径）**：`pack-release.mjs --out` 现在拒绝任何已存在的输出目标（普通文件/目录/硬链接/符号链接 → exit 3；`lstatSync` 预检 + `fs.openSync(outPath,"wx")` 独占创建，EEXIST → exit 3，写失败清理本次创建并 exit 5）；修复前复现：硬链接别名使受保护归档由 `11083301…f486` 变为 `bfc295b6…c64`、已有输出被静默覆盖。新增 `test/p12-alias-guard.test.mjs` 5 例；经正式基线更新流程登记 **147 → 152 用例 / 20 个 `.test.mjs`**（changeLog 4 条）；syntax **56/56**；tests **152/152**（0 skipped）；acceptance **9/9**（declared/executed/pass 152、fail 0、skipped 0、baseline 152、match true、release unchanged）；10 个历史 zip 与 `SHA256SUMS` 不变。文档：`TASK-F1R2-ALIAS-FIX.md`、`CUMULATIVE-REVIEW-F-R.md` 第 8 节。
- **稳定快照、本地 Git 基线与 fp.13 真机验证观察期（2026-12-31，未升级 fp.13）**：稳定提交并打标签 `fp.13-stable`（Hermes Git 2.56.1.windows.1，本地仓库，无 remote、未 push）；`git archive` 快照 zip 与本地历史 bundle 存于 `_compare/snapshots/`（清单 `MANIFEST-fp.13-stable.md` 记录 commit、tag、字节数与 SHA-256）；新增 `docs/DEVICE-VERIFY-fp.13.md` 真机基础验证/日常观察记录模板（设备/宿主版本、`status`/`selftest` 加载状态全部待用户真机回填——**当前没有任何 fp.13 真机数据**）。运行期代码、默认设置、版本（`0.3.0-fp.13`）、测试（152/152）与 10 个历史归档均未改；后续仅在出现真实可复现问题时才考虑开发 fp.14。
- **fp.13 真机反馈审核（2026-12-31）**：用户提交 iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6 的使用反馈（正常对话无报错、流式正常）与 `iron-purge-http-selftest-report.md`/`.docx`；报告显示实际运行版本为 **`0.3.0-fp.4`**（53/53 技能、5 条路由、16 个旧设置键、selftest 404），不是 fp.13 → **不构成 fp.13 真机验证证据**，不新增 `fp.13.json` 基线，fp.13 字段仍待重测回填。详见 `DEVICE-RUN-REPORT-fp.13-intake.md`、`DEVICE-VERIFY-fp.13.md`。
- **fp.13 反馈第二次复核（2026-12-31 22:48 +08）**：用户提交 `(1)` 版报告（md/docx 一致），仍为 `0.3.0-fp.4`；第 9 节确认 status API、磁盘 `status.json`、插件目录 `package.json`、`profiles/web/package.json` link、插件管理器日志全部指向 fp.4；另有 fp.2 旧残留目录；`find /home/dsh -iname "*fp.13*"` **未发现 fp.13 插件副本**。根因：fp.13 包未在设备落地/安装。**结论不变：不新增 fp.13 基线，fp.13 仍待按 intake 第 6 节传到设备重装重测**。
- **fp.13 真机基础验证通过（2026-12-31 23:35 +08，第三份 `(2)` 版报告）**：用户重装后提交 `iron-purge-http-selftest-report(2).md`/`.docx`（内容一致）：`status.version`/`selftest.version`=`0.3.0-fp.13`；`GET /selftest` 200、`ok:true`、`degraded:false`、6/6 checks 通过、`failed:[]`；`GET /status` 200、`state.active:true`、`degraded:false`、13 条路由、25 个设置键（9 个新键默认关闭/中性）；技能 `total:53, available:52`；平台 ios/nodemobile Node 24.24.0。设备（用户报告）：iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6；实际宿主 DSH/Cordis 版本字符串未在报告暴露（`tested` 为声明矩阵 0.2.2-rc.5 / 1.2.7、1.2.8）。**已登记 `release/baselines/fp.13.json`（`device-basic-fp.13`，基础验证通过；`fp.11.json` 保留历史）**；记录见 `DEVICE-VERIFY-fp.13.md` 与 `DEVICE-RUN-REPORT-fp.13-intake.md` 第 7 节。未验证：opt-in 逐项、回退/卸载、模型 A/B、实际 DSH/Cordis 版本字符串；进入日常使用观察阶段，仅真实问题才考虑 fp.14。

- **fp.14 G批次最终回归（2026-12-31）**：syntax **60/60**；tests **164/164**（23 个 `.test.mjs` + helpers，0 skipped；基线 164、changeLog 5 条）；acceptance **9/9**（declared/executed/pass 164/164/164、fail 0、skipped 0、baseline 164、match true、`release: archives 11, unchanged=true`）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS（历史 11 归档/950 条目 0 开发材料/0 隐私命中；工作区 165 文本 0 命中；`bench/` 6 文件已忽略且 0 命中）；fp.14 zip 310,262 字节 / `4717e74bc9045b1c52e63913a063d028724763c7c8e7afcae3dec0601fd11e7c`；`SHA256SUMS` 自身 sha256 `335ba04a31093eceece30cb9741163915056ca54974112168496969e4cf0b510`；历史 fp.4~fp.13 哈希不变。fp.14 **待真机验证**（已验证基线仍为 fp.13）。文档：`TASK-G1-SKILL-CATALOG.md`、`TASK-G2-PERSISTENCE-RECOVERY.md`、`TASK-G3-LONG-RUN-STABILITY.md`、`CUMULATIVE-REVIEW-fp.14.md`。

- **fp.15 G4/G5/G6 最终回归（2027-01-01）**：syntax **64/64**；tests **176/176**（26 个 `.test.mjs` + helpers，0 skipped；基线 26 文件/176 用例、changeLog 6 条）；acceptance **9/9**（declared/executed/pass 176/176/176、fail 0、skipped 0、baseline 176、match true；`release: archives 12, unchanged=true`）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS（历史 12 归档/1038 条目 0 开发材料/0 隐私命中；工作区 175 文本 0 命中；`bench/` 7 文件已忽略且 0 命中）；fp.15 zip 314,958 字节 / `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`；`SHA256SUMS` 自身 sha256 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`；历史 fp.4~fp.14 哈希不变。fp.15 **待真机验证**（已验证基线仍为 fp.14 `device-basic-fp.14`）。文档：`TASK-G4-COMPATIBILITY.md`、`TASK-G5-STATUS-DIAGNOSTICS.md`、`TASK-G6-INSTALL-AUDIT.md`、`CUMULATIVE-REVIEW-fp.15.md`。

- **G6-R 收尾（G6-R1/R2/R3，未升级版本，仍 `0.3.0-fp.15`，2027-01-01）**：`scripts/install-audit.mjs` 补全 29 个运行时/随包必需文件（原 7 文件子集漏报 22 个）、`NOT_FILES`（非普通文件）、`SKILLS_DIR_COUNT`（reverse 8 / crack 8 / pentest 13 / redteam 23），JSON 增 `requiredFiles:29`；`test/p18-g6-install-audit.test.mjs` 4→**8 例**（缺失多类别运行时文件、文件被目录替代、总数仍 52 但目录偏移、缺 redteam 目录、缺许可目录/文本，均退出 3）。验收实测：syntax **64/64**；tests **180/180**（26 文件，0 skipped；基线 26 文件/180 用例、changeLog 7 条）；acceptance **9/9**（declared/executed/pass 180/180/180、fail 0、skipped 0、baseline 180、match true；`release: archives 12, unchanged=true`；sha256 `bbb189c8…d5eb`）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS（历史 12 归档/1038 条目 0 开发材料/0 隐私命中；工作区 **179 文本** 0 命中；`bench/` 7 文件已忽略且 0 命中）。版本/归档不变：`0.3.0-fp.15` zip 314,958 字节 / `c355c389…1a73`；`release/SHA256SUMS` 仅 zip 级、自身 `bbb189c8…d5eb`；本轮只改 dev-only 脚本/测试/文档，**未升 fp.16、未改运行期或真机基线**。文档：`TASK-G6R-INSTALL-AUDIT-FIX.md`、`CUMULATIVE-REVIEW-G6R.md`、`TASK-G6-INSTALL-AUDIT.md`（G6-R 节）、`release/README.md`。