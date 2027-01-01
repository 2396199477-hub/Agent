# 累计审查报告 · 0.3.0-fp.15（G4 Fish Pocket 版本兼容性 / G5 状态可视化与中文诊断 / G6 安装升级卸载与旧版残留检查）

- 审查日期：2027-01-01（Asia/Shanghai）
- 当前版本：**`0.3.0-fp.15`**（G4/G5/G6，**待真机验证**）；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`（314,958 字节；SHA-256 `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`）
- 已验证真机基线仍为 **`device-basic-fp.14`**（`release/baselines/fp.14.json`，2027-01-01 00:43:51 +08 报告 `(3)` 通过）；fp.15 含运行期改动（combat/status/index），**真机待验证**，按 `DEVICE-BASELINE.md` fp.15 通过后才新增 `release/baselines/fp.15.json`（不覆盖 fp.14）。
- 累计：10 个发布批次（P0/P1/fp.7-15 中 fp.15 为新批）→ 现为 11 个发布批次、41 个发布任务；另有维护批次 F（3）、修复轮 F-R（3）与设备验证记录。审查环境：本机模拟宿主 + 静态检查 + 本机脚本（Node v24.22.3）；不联网、不调模型、不写宿主。

## 0. 结论速览

| 项 | 状态 |
|---|---|
| **G4 Fish Pocket 版本兼容性检查** | `combat.mjs`：`TESTED_POCKET` 增加真机已验证的 **`1.2.6`** → `["1.2.6","1.2.7","1.2.8"]`（1.2.6 来自 fp.13 报告 `(2)` 与 fp.14 报告 `(3)` 在 iPhone 15 / iOS 27.3 上 selftest 6/6 通过）；新增 `parseVersion`、`compareVersions`、`classifyHostCompat`（verified / untested-newer / untested-older / untested / unknown + 中文说明）、`describeCompatibility`（overall verified/untested/partial-unknown/unknown）；`probeSeams` 增 `compat`（诚实 unknown，不伪造宿主版本）；`p16` 4 例通过。文档 `TASK-G4-COMPATIBILITY.md` |
| **G5 状态可视化 / 中文诊断 / 故障定位** | `status.mjs` 新增 `diagnose(report)`（error/warn/info 规则：`STATUS_MISSING`、`SELFTEST_MISSING`、`SELFTEST_DEGRADED`、`SELFTEST_OK`、`TOGGLE_READ_FAILED`、`STATE_ERROR`、`TOGGLE_DEFAULT`、`SKILLS_UNLOADED`、`SKILLS_MISMATCH`、`SKILLS_EMPTY`、`SKILLS_OK`、`ROUTES_INCOMPLETE`、`COMPAT_UNKNOWN`、`HEALTHY`，每条有中文 message + action）；`formatStatus` 保留旧行并新增 `自检摘要`、`设置摘要`、`兼容性`、`诊断:` 段落；`buildStatus` 增 `compat`；`index._refreshStatus` 写入 `diagnosis` 到 `/status` JSON 与 `status.json`。`p17` 4 例通过。文档 `TASK-G5-STATUS-DIAGNOSTICS.md` |
| **G6 安装/升级/卸载/旧版残留检查** | 新增 dev-only `scripts/install-audit.mjs`：`--root` 扫描插件目录（名称/版本/技能数）、`--profile` 解析 `link:` 判定当前生效安装、`--expect` 校验版本；检查必要文件、技能 52、许可 5、旧版残留 `OLD_VERSION_RESIDUE`、悬空链接 `DANGLING_LINK`、版本不符 `VERSION_MISMATCH`、多目录歧义 `AMBIGUOUS_INSTALL`；中文诊断/建议；退出码 0/2/3/4/5；只读不删文件。`p18` 4 例通过（干净安装→残留→清理、版本不符/缺文件/缺技能、卸载悬空链接→清 link、歧义、用法错误）。文档 `TASK-G6-INSTALL-AUDIT.md` |
| 版本/打包 | `0.3.0-fp.15`；`pack-release --official` 生成 fp.15 zip（314,958 字节 / `c355c389…1a73`），`release/SHA256SUMS` 增行（自身 sha256 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`）；fp.4~fp.14 全部保留、哈希不变（fp.14 `4717e74b…1e7c` 仍为已验证基线包）。运行期改动：`combat.mjs`、`status.mjs`、`index.mjs`（仅 `report.diagnosis` 赋值与 import）；默认设置 25 键与取值不变。 |
| 本轮最终回归（模拟环境） | 见第 4 节实测（syntax、tests、pack --check、verify、selftest、smoke、release-audit、privacy-audit、acceptance）。 |
| 失败项 | 模拟环境：无（新测试首轮 2 处断言/诊断补充后全绿）。真机：**fp.15 尚未上真机（真机待验证）**，失败项无数据；fp.14 真机基础验证已通过（`DEVICE-VERIFY-fp.14.md`）。 |
| 仍未验证 | **fp.15 真机基础验证**（安装→`status.version=0.3.0-fp.15`、selftest 6/6、`skills 52/52`、13 路由、25 设置键、`diagnosis` 无 error/warn、正常对话/流式）；G4 在 1.2.6 之外真实版本（1.2.5/1.2.9/1.3.x）行为；宿主实际版本自动采集仍缺；G5 图形界面/实际 iOS 文本展示；G6 在真机直接运行或真实插件管理器失败回滚；既有未验证项（G2 真机写入/回退、G3 真机长时 RSS、opt-in 逐项、模型 A/B、实际 DSH/Cordis 版本字符串）。 |

## 1. G4 详情

- 声明：`TESTED_DSH=["0.2.2-rc.5"]`；`TESTED_POCKET=["1.2.6","1.2.7","1.2.8"]`（1.2.6 由 fp.13/fp.14 真机报告支撑）。`probeSeams().tested` 与 `compat.matrix` 同步；`selftest` 与 `status` 经 `_refreshStatus` 与 `/selftest` 路由暴露 `compat`。
- 函数：见 `TASK-G4-COMPATIBILITY.md` 第 2 节（解析/比较/分类/汇总）；`observed` 缺失、`unknown`、非法值均返回 `status:"unknown", observed:null` 中文提示；数值相同后缀不同（`0.2.2-rc.4` vs rc.5）视为未在矩阵（`untested`），不误判新旧。
- 测试 p16 4 例全部通过；既有 `compat-selftest`（仅断言包含 1.2.7/1.2.8）与 `p6` EN README 断言（1.2.7/1.2.8）保持通过。

## 2. G5 详情

- `diagnose(report)` 纯函数（不修改 report、不写文件、不联网）；规则表与中文文案见 `TASK-G5-STATUS-DIAGNOSTICS.md` 第 2 节。健康定义：无 error/warn 项（`TOGGLE_DEFAULT`、`COMPAT_UNKNOWN` 为提示级，仍可 `HEALTHY`）。
- `formatStatus` 旧行全部保留，新增中文摘要与诊断段；`buildStatus` 增 `compat`（默认未知）；`_refreshStatus` 在设置 selftest 后写入 `report.diagnosis = diagnose(report)`，并写入 `status.json`；`GET /status` 返回 `status.diagnosis` 数组与 `text`。
- 测试 p17 4 例通过：健康格式、故障定位（degraded/toggle 坏/技能不一致/路由不全）、边界（缺 selftest/skills/空技能/未知兼容/空 report）、插件 `/status` 与 `status.json` 字段验证。

## 3. G6 详情

- 工具：`scripts/install-audit.mjs`（自写、只读、零第三方依赖、不写盘）；参数 `--root`（必填）、`--profile`、`--expect`、`--json`；退出码 0 干净/已卸载、2 用法、3 安装损坏/悬空链接、4 版本不符/未安装却要求匹配、5 残留/歧义。
- 检查：必要文件（package.json、cordis.patch.yml、index.mjs、4 个 vendor 文件）、技能 52 篇、许可 5 份、残留目录、悬空 link、版本匹配、多目录歧义、profile 坏 JSON；输出 `candidates/residues/problems/diagnosis/actions/linked/activeVersion/state`。
- 测试 p18 4 例通过：临时“设备”布局（真实插件副本 + profile link），覆盖干净安装、旧目录残留（fp.2）、清理后恢复、版本不符（fp.99）、缺 `cordis.patch.yml`、缺 1 篇技能（51）、悬空链接、清空 link 后卸载态、双目录歧义、用法/坏 profile；测试均为独立临时目录，运行后清理。

## 4. 本轮最终回归（模拟环境，实测）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | **64/64** 文件 OK |
| 测试 | `node --test test/*.test.mjs` | **176/176** 通过、0 skipped；基线 26 文件 / 176 用例 / changeLog 6 条 |
| 构建验证 | `node scripts/pack-release.mjs --check` | fp.15 匹配官方归档，不写 release/ |
| 发布校验 | `node scripts/verify-release.mjs` | PASS（版本一致、结构、摘要、语法、repo 86/86） |
| 负例自测 / 只读冒烟 | `verify-release.selftest.mjs` / `smoke-host.mjs` | 7/7；exit 0（version 0.3.0-fp.15） |
| 发布完整性与隐私 | `release-audit.mjs` / `privacy-audit.mjs` | PASS；0 开发材料进包；0 隐私命中；工作区 **175 文本** 0 命中；历史 12 归档（1038 条目）0 开发材料/0 隐私命中 |
| 独立回归编排 | `node scripts/acceptance.mjs` | **9/9** 结果项；`testSummary`: declared 176 / executed 176 / pass 176 / fail 0 / skipped 0 / baseline 176 / match true；`releaseIntegrity.unchanged=true`（12 个归档 + SHA256SUMS）；快照 `bench/acceptance-0.3.0-fp.15.json` |
| 历史归档 | 逐项 SHA-256 | fp.4~fp.14 十一个旧包哈希与已验证记录一致（fp.14 `4717e74b…1e7c` 不变）；fp.15 新增 `c355c389…1a73`；`SHA256SUMS` 自身 sha256 `bbb189c8…d5eb` |

## 5. 已验证 / 未验证 / 遗留

> 真机逐项验收按 `DEVICE-CHECKLIST.md` D 节执行；当前 fp.15 仅完成模拟环境回归与发布校验（release-audit / acceptance / device 记录复核）。

- **已验证（模拟环境）**：G4 4 例 + G5 4 例 + G6 4 例全部通过；既有 164 例回归（p13/p14/p15 等）在更新文档/版本后应保持通过；fp.15 归档与历史归档不变性；`install-audit` 在临时布局中的退出码与中文诊断；`diagnose` 的故障/健康路径与 `/status` 集成。
- **未验证（真机/后续）**：**fp.15 真机基础验证**（`status.version=0.3.0-fp.15`、`selftest` 200/6 项、`degraded:false`、`skills 52/52`、13 路由、25 设置键、`diagnosis` 无 error/warn、平台/设备记录、正常对话/流式）；G4 在 Fish Pocket 1.2.6 之外真实版本（1.2.5、1.2.9、1.3.x 等）的实际行为与宿主真实 DSH/Cordis 版本；G5 的 App/原生端渲染效果；G6 在真实 iOS 设备上直接执行（工具面向本机副本/模拟布局）以及真实插件管理器安装失败回滚；G2 真机写入/重启/损坏回退、G3 真机长时间真实 RSS、opt-in 逐项、回退/卸载、宿主禁用再启用、模型 A/B；fp.15 下逐句对话/流式记录。
- **遗留**：宿主版本自动采集缺失（`compat` 默认 unknown）；`install-audit` 不自动清理文件（只读）；G6 只解析常见 `link:` 形态；`diagnose` 规则为只读文本层面，不自动修复。

## 6. 相关文档

`docs/TASK-G4-COMPATIBILITY.md`、`docs/TASK-G5-STATUS-DIAGNOSTICS.md`、`docs/TASK-G6-INSTALL-AUDIT.md`、`docs/DEVICE-VERIFY-fp.14.md`、`docs/DEVICE-BASELINE.md`、`docs/TEST-EVIDENCE.md`、`docs/CUMULATIVE-REVIEW-fp.14.md`、`CHANGELOG.md`、`README.md`、`README.en.md`、`release/SHA256SUMS`。

---

## 7. 真机验证补记（2027-01-01 13:59:50 +08，报告 `(4)`）：fp.15 基础验证通过

- 用户提交 `iron-purge-http-selftest-report(4).md`/`.docx`（两份内容一致：标题 `0.3.0-fp.15`、6 项 checks、13 路由、`skills 52/52`、`diagnosis` 5 条、`compat` 矩阵，不含 `0.3.0-fp.14` 版本串；采集 `2027-01-01T05:59:50Z` = 13:59:50 +08）并报告“15已通过真机测试”。
- **实测值**：`GET /api/iron-purge/selftest` **200**、`ok:true`、`degraded:false`、`failed:[]`、`reasons:[]`、6/6 checks、`version:"0.3.0-fp.15"`、`tested` = dsh `["0.2.2-rc.5"]` / pocket `["1.2.6","1.2.7","1.2.8"]`；`GET /api/iron-purge/status` **200**、`version:"0.3.0-fp.15"`、`state.enabled:true`、`active:true`、`persisted:false`、`hostDisabled:false`、`degraded:false`、`disk.exists:false`、`lastError:""`；13 路由；25 设置键均默认；`skills:{version:2,total:52,available:52}`；`telemetry.counters`: `requests=1, maskApplied=1` 其余 0；`promptStats` base/524/475/2000/withinBudget true；`customSkills` 0/0/0；`capabilities` canSpawn=false、hasWebAssembly=true；平台 ios/nodemobile、Node 24.24.0。
- **G4 真机确认**：`selftest.compat` 与 `status.compat` 均存在；`overall:"unknown"`、`dsh/pocket.observed:null`、`status:"unknown"`、矩阵 DSH `["0.2.2-rc.5"]`、Fish Pocket `["1.2.6","1.2.7","1.2.8"]`，中文提示以 6 seam 为准——与设计一致（宿主未暴露实际版本，不伪造）。**G5 真机确认**：`status.diagnosis` **5 条全为 info**（`SELFTEST_OK`、`TOGGLE_DEFAULT`、`SKILLS_OK`、`COMPAT_UNKNOWN`、`HEALTHY`），无 error/warn；`text` 含自检摘要/设置摘要/兼容性/诊断四段中文。**G6 未在本次 HTTP 报告执行**（dev 工具，模拟测试 p18 覆盖）；**G2** 仅默认状态（`persisted=false`、`toggle.json` 未落盘、无错误），真机写/重启/损坏回退未执行；**G3** 本次为瞬时快照（requests=1、2 条事件），不能证明长时内存曲线。
- **观察**：报告 `(4)` 的 `TOGGLE_DEFAULT.action` 与 `text` 中显示 `如需⟦P135⟧开关`（源文案应为“如需持久化开关”）；疑似报告采集链路对文本做了占位遮盖，不影响诊断结构与本机输出测试；采集方式待确认。设备沿用用户此前报告（iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6；报告未重复设备型号）；`tested` 为声明/实测矩阵，实际宿主 DSH/Cordis 版本字符串未暴露。
- **登记**：新增 `release/baselines/fp.15.json`（`device-basic-fp.15`，`user-reported-basic-verification-pass`）；`fp.14.json`（`device-basic-fp.14`）保留为历史已验证基线；新增 `docs/DEVICE-VERIFY-fp.15.md`；更新 `DEVICE-BASELINE.md`（§1.0 当前 fp.15 / §1.1 历史 fp.14 / §1.2 历史 fp.13 / §3）、`TEST-EVIDENCE.md`、`CHANGELOG.md`、README 中英文、`CUMULATIVE-REVIEW-fp.15.md` 本节、总文档与全量汇总。
- **仍未验证/待回填**：实际宿主 DSH/Cordis/Fish Pocket 版本字符串自动采集（`compat` 仍 unknown）；G4 在 1.2.6 之外真实版本（1.2.5/1.2.9/1.3.x）行为；G2 真机写操作→重启恢复/损坏回退/只读回滚；G3 真机长时间真实 RSS/Jetsam 与多日会话；G5 原生 UI 渲染与 ⟦P135⟧ 采集链路；G6 真机直接运行 install-audit 或真实插件管理器失败回滚；opt-in 开关逐项、自定义技能/知识卡、回退/卸载、宿主禁用再启用（`DEVICE-CHECKLIST.md` D 节）；模型侧 A/B（`ab-score` 当前 `no-results`，`skillLibraryChars` 默认 0）；fp.15 下逐句对话/流式记录（用户总体报告通过）。
- **后续**：进入日常使用观察阶段；默认设置使用，不主动开 opt-in；仅真实可复现问题（或宿主升级兼容/真机验证需求）才考虑 fp.16，届时按 `DEVICE-BASELINE.md` 递增版本、正式发布并真机复验；历史归档 fp.4~fp.15 不可变（12 个归档）。
