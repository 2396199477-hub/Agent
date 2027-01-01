# 累计审查报告 · 0.3.0-fp.14（G1 技能目录一致性 / G2 设置持久化与异常回退 / G3 长时间稳定性）

- 审查日期：2026-12-31（Asia/Shanghai）
- 审查对象：`<REPO_ROOT>`（IronPurge for Fish Pocket 本地仓库副本）
- 当前版本：**`0.3.0-fp.14`**；当前成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.14.zip`（310,262 字节；SHA-256 `4717e74bc9045b1c52e63913a063d028724763c7c8e7afcae3dec0601fd11e7c`）
- 上一已验证真机基线：`fp.13`（`release/baselines/fp.13.json`，`device-basic-fp.13`，保留不覆盖）；**fp.14 含运行期改动（G1/G2/G3），尚未真机验证**——按 `DEVICE-BASELINE.md` 规则，fp.14 需真机基础验证通过后才登记新基线；`fp.13` 仍为当前已验证基线。
- **真机待验证**：fp.14 尚未上真机；基础验证步骤见 `DEVICE-CHECKLIST.md` 与 `DEVICE-VERIFY-fp.13.md` 模板（把版本号换成 fp.14，期望 `skills:{total:52,available:52}`）；逐项验收（`DEVICE-CHECKLIST.md` D 节）同样待做。模拟环境回归（含 release-audit 与 acceptance）已通过，失败项：无。
- 累计：9 个发布批次 / 35 个发布任务 + 维护批次 F（3）+ 修复轮 F-R（3）+ 设备验证/收尾记录（非版本发布）+ **0.3.0-fp.14 的 G 批次（G1/G2/G3，3 个任务）**；测试从 0 → 152（fp.13 收尾）→ **164**（+p13 3、p14 5、p15 4）。审查环境：本机模拟宿主 + 静态检查 + 本机脚本（Node v24.22.3）；不联网、不调模型。

---

## 0. 结论速览

| 项 | 状态 |
|---|---|
| **G1 技能目录一致性 / 失效条目 / 资源完整** | 完成。**真实缺陷**：`vendor/skill-library.js` 的 `CATALOG` 有 53 条，其中 `pentest/offensive-sqli` 无对应文件，`skills` 实际 52 篇 → 真机 fp.13 `status.skills` 显示 `total:53, available:52`。修复：删除失效条目（注释 14→13 项），新增只读 `skillCatalogAudit()`（missing/orphans/duplicates）；`snapshot.total === available === 52`。p13 3 例（目录 52/52、逐篇 frontmatter/正文完整、5 许可+默认提示词+3 变体+知识模块）全部通过。文档：`TASK-G1-SKILL-CATALOG.md` |
| **G2 设置持久化 / 重启恢复 / 异常回退** | 完成。`settings.mjs` 新增 `readSettingsState()`（valid/error/settings；缺失/坏 JSON/数组回退默认），`writeSettings` 改随机后缀独占临时文件（`wx`）+ 原子 rename，失败清理且原字节不变；`toggle.mjs` 初始读取错误补 `ERR_IRON_PURGE_TOGGLE_READ`，`persisted` 仅在合法文件可读时为 true，外部损坏/修复时更新错误并通知订阅者、非法文件不翻转开关、修复后错误清空；默认 25 键与取值未变。p14 5 例（重启恢复、非法字段回退默认、损坏文件回退+API 修复、只读目标写失败回滚、toggle 损坏/修复通知）全部通过。文档：`TASK-G2-PERSISTENCE-RECOVERY.md` |
| **G3 长时间稳定性 / 内存 / 资源释放** | 完成。**真实泄漏点**：`index.mjs` 的 `sessionPresets` Map 无界增长；修复为 LRU 上限 **`SESSION_PRESET_MAX = 256`**（`_rememberSessionPreset`）并在 `_shutdown` 清空。telemetry 环 50、refusalMemory 32、技能缓存 52 本就有限。新增 dev-only `scripts/soak.mjs`（--iterations/--json/--expose-gc，堆阈值 32MB）。p15 4 例（LRU 上限与刷新、10k telemetry / 5k refusal 压测、dispose 释放 timers/routes/section/LLM 原型/effects/maps、soak 3000 次含堆稳定）全部通过。文档：`TASK-G3-LONG-RUN-STABILITY.md` |
| 版本/打包 | `0.3.0-fp.14`：`pack-release --official` 生成 fp.14 zip（310,262 字节 / `4717e74b…1e7c`）；历史 fp.4~fp.13 全部保留且哈希不变（10 个旧归档未改）；`SHA256SUMS` 新增 fp.14 行。运行期改动：`index.mjs`、`settings.mjs`、`toggle.mjs`、`vendor/skill-library.js`；新增 dev-only `scripts/soak.mjs`、`test/p13/p14/p15`；默认设置未改（仍 25 键）。 |
| 本地回归（本轮最终） | syntax、tests、pack（--check）、verify、selftest、smoke、release-audit、privacy-audit、acceptance 结果见第 4 节实际输出（预期：tests 164/164、acceptance 9/9、privacy 0 命中）。 |
| 失败项 | 模拟环境：无（新测试首轮 p14 一条断言按实现语义修正后全绿）。真机：fp.14 未上真机；fp.13 真机基础验证已通过（见 `DEVICE-VERIFY-fp.13.md`）。 |
| 仍需真机/未验证 | **fp.14 真机验证**（安装→status.version=0.3.0-fp.14、selftest 6/6、skills 52/52、13 路由、25 设置键、对话/流式）；G2 在 iOS 沙盒文件系统的 fsync/rename 实际表现；G3 真机长时间运行真实内存曲线（Node 堆与结构上限只是代理）；opt-in 逐项、模型 A/B；实际宿主 DSH/Cordis 版本字符串。 |

---

## 1. G1 详情（技能目录一致性、失效条目检查、资源完整）

- 真机观察（fp.13 报告 `(2)`）：`skills:{version:2,total:53,available:52}` 与仓库 52 篇文档不符。
- 诊断（临时脚本，未入库）：`catalog entries 53`；`missing files: [pentest/offensive-sqli → skills/pentest/offensive-sqli.md]`；`orphan files: []`；`skillLibrarySnapshot() → 53 / 52`。
- 修复：删 `offensive-sqli` 条目 → 52 条；`skillCatalogAudit()` 返回 `{ok:true,total:52,available:52,missing:[],orphans:[],duplicates:[]}`；`pentest` 核心技能不再引用缺失项；注释改为“自带 13 项”。
- 资源完整性：52 篇文档均 ≥200 字符且 frontmatter `name`（=文件名）/`description`/`whenToUse` 与正文（≥120 字符）存在；5 份许可文本（≥500 字节）、`default-prompt.md`（>200）、`variants/{base,code,concise}.md`、`knowledge.mjs` 均完整。技能文件数量与内容未改（52）。
- 测试：`test/p13-g1-skill-catalog.test.mjs` 3 例通过。

## 2. G2 详情（设置持久化、重启恢复、异常状态回退）

- `settings.mjs`：`readSettingsState(home)` 区分 `exists/valid/error/settings`；缺失→默认且 valid；非法 JSON/数组→valid=false + 默认值；`readSettings` 继续总返回完整归一化对象；`writeSettings` 临时名 `${pid}.${Date.now()}.${rand}.tmp` + `openSync(tmp,"wx",0o600)` + fsync + rename；失败删临时文件、原文件逐字节不变并抛出。
- 语义确认：非法 patch 字段被 `normalizeSettings` 回退为默认值（不保留旧值），未涉及的合法字段保留；未知键不落盘。
- `toggle.mjs`：初始坏文件 `lastErrorCode="ERR_IRON_PURGE_TOGGLE_READ"`；`info().persisted` 仅在当前可读合法 `toggle.json` 时为 true（文件被删/损坏为 false）；`pollExternal` 检测到损坏 → 设错误码并 `notify()`（不翻转 `config.enabled`）；外部修复为合法值 → 清错误并 `notify()`；值变化才翻转。
- 测试：`test/p14-g2-persistence.test.mjs` 5 例通过，覆盖：设置重启读取/非法字段回退/坏文件回退+下次写入修复；Windows 只读目标写失败回滚（POSIX 分支用只读目录）；toggle 重启/坏文件回退/错误码/恢复；运行期损坏/修复通知/删除后 persisted=false；插件 HTTP `POST /settings`+`POST /toggle` → 新实例重启恢复 → 破坏两文件 → 默认回退 + `status.state.lastError(Code)` → API 写入修复。

## 3. G3 详情（长时间运行稳定性、内存占用、资源释放）

- 审查表：`sessionPresets` 无界（已修）；telemetry 环 50、refusalMemory TTL+LRU 32、skill caches 52 有界；`decodePlaceholderStream.argPending` 流局部；`_shutdown` 释放 toggle 订阅/定时器、host timer、plugin-changed 监听、LLM 原型补丁、路由 disposers、refusalMemory（补 `sessionPresets.clear()`）。
- 修复：`SESSION_PRESET_MAX=256` 导出；`_rememberSessionPreset` LRU（命中先删后插，超限删最旧）；pre-step 改用该方法；`_shutdown` 清空。
- `scripts/soak.mjs`：N 个不同 session pre-step、N 次 telemetry.inc、N 次 refusalMemory.note、最多 5000 段合成流经 `decodePlaceholderStream`（含跨 chunk 占位符、tool-call-delta/block-end），然后 dispose 检查 `disposed/ _hostTimer===null / sessionPresets=0 / refusalMemory=0`；`--expose-gc` 时前后 gc 并计算堆增量（阈值 32MB）；退出码 0/1/2。
- 测试：`test/p15-g3-stability.test.mjs` 4 例通过（LRU 边界与 touch 刷新；10,000 telemetry + 5,000 refusal 压测；dispose 全量释放与 LLM 原型还原；soak 3,000 次 `ok=true` 且 `heapStable=true`、`gcAvailable=true`）。实际堆增量见本轮运行输出（远低于 32 MB）。

## 4. 本轮最终回归（模拟环境，实测）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | **60/60** 文件 OK |
| 测试 | `node --test test/*.test.mjs` | **164/164** 通过、0 skipped；基线 23 文件 / 164 用例 / changeLog 5 条 |
| 构建验证 | `node scripts/pack-release.mjs --check` | fp.14 匹配官方归档，不写 release/ |
| 发布校验 | `node scripts/verify-release.mjs` | PASS（结构/版本/摘要/语法/包=仓库） |
| 负例自测 / 只读冒烟 | `verify-release.selftest.mjs` / `smoke-host.mjs` | 7/7；exit 0（version 0.3.0-fp.14） |
| 发布完整性与隐私 | `release-audit.mjs` / `privacy-audit.mjs` | PASS；0 开发材料进包、0 隐私命中；工作区 **165 文本** 0 命中；历史 11 归档（950 条目）0 开发材料/0 隐私命中 |
| 独立回归编排 | `node scripts/acceptance.mjs` | **9/9** 结果项；`tests: declared 164 | executed 164 | pass 164 | fail 0 | skipped 0 | baseline 164 | match true`；`release: archives 11, unchanged=true`；快照 `bench/acceptance-0.3.0-fp.14.json` |
| 历史归档 | 逐项 SHA-256 | fp.4~fp.13 十个旧包哈希与已验证记录一致（fp.13 `11083301…f486` 未变）；fp.14 新增 `4717e74b…1e7c`；`SHA256SUMS` 自身 sha256 `335ba04a31093eceece30cb9741163915056ca54974112168496969e4cf0b510` |

## 5. 已验证 / 未验证 / 遗留

- **已验证（模拟环境）**：G1 `skillCatalogAudit().ok`、`snapshot total/available=52/52`、52 篇资源完整、5 许可/提示词/变体；G2 设置/toggle 重启恢复、损坏回退与 API 修复、写失败回滚、通知与错误码；G3 LRU 上限 256、telemetry 50、refusalMemory 32、dispose 释放、soak（3,000 次单测 + 20,000 次可选手跑）结构与堆稳定；全部既有测试回归。
- **未验证（需真机/后续）**：**fp.14 真机安装加载**（`status.version=0.3.0-fp.14`、`selftest` 6/6、`degraded:false`、`skills:{total:52,available:52}`、13 路由、25 设置键、正常对话/流式）——**fp.13 仍为当前已验证基线**；G2 在 iOS nodemobile 上的 fsync/rename/只读异常真实行为；G3 真机长时间运行的真实 RSS/内存曲线（当前为 Node 堆 + 结构上限代理，合成负载非真实多日使用）；`settings.json` 损坏未单独进入 status 字段（`readSettingsState` 已备，未接入）；opt-in 开关逐项、自定义技能/知识卡、回退/卸载、宿主禁用再启用；模型侧 A/B；实际宿主 DSH/Cordis 版本字符串。
- **遗留**：`SESSION_PRESET_MAX=256` 为经验值；`skillCatalogAudit()` 仅用于测试；`fp.14` 发布前需完成真机基础验证（按 `DEVICE-BASELINE.md` 新增 `release/baselines/fp.14.json`，不覆盖 fp.13 基线）。

## 6. 相关文档

`docs/TASK-G1-SKILL-CATALOG.md`、`docs/TASK-G2-PERSISTENCE-RECOVERY.md`、`docs/TASK-G3-LONG-RUN-STABILITY.md`、`docs/DEVICE-VERIFY-fp.13.md`、`docs/DEVICE-BASELINE.md`、`docs/TEST-EVIDENCE.md`、`docs/CUMULATIVE-REVIEW-F-R.md`、`CHANGELOG.md`、`README.md`、`README.en.md`、`release/SHA256SUMS`。

---

## 7. 真机验证补记（2027-01-01 00:43:51 +08，报告 `(3)`）：fp.14 基础验证通过

- 用户提交 `iron-purge-http-selftest-report(3).md` / `.docx`（两份内容一致：标题 `0.3.0-fp.14`、含 6 项 checks、13 条路由、技能 `52/52`，不含 `0.3.0-fp.13` 版本串；采集时刻 `2026-12-31T16:43:51Z` = 2027-01-01 00:43:51 +08），并报告“14版本真机测试正常”。
- **实测值**：`GET /api/iron-purge/selftest` **200**，`ok:true`、`degraded:false`、`failed:[]`、`reasons:[]`，6/6 checks 通过（`ctx.on`、`ctx.effect`、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`、`connection.fetch.register`；3 critical）；`GET /api/iron-purge/status` **200**，`version:"0.3.0-fp.14"`、`state.enabled:true`、`active:true`、`persisted:false`、`hostDisabled:false`、`degraded:false`、`disk.exists:false`、`lastError:""`；**13 条路由**（status、toggle、settings、prompt、selftest、variant、custom-skills、custom-skills/import、custom-skills/enable、knowledge、custom-skills/remove、custom-skills/clear、skills）；**25 个设置键**均为默认值（`promptVariant:"base"`、`skillLibraryChars:0`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`；`mode:"auto"`、`autoRetry:true/retryMax:3`、`autoContinue:false` 等）；**`skills:{version:2,total:52,available:52}`（G1 修复真机确认：fp.13 的 53/52 已变为 52/52，`技能库: 52/52 v2`）**；`telemetry.counters`: `requests=1, maskApplied=1`，其余 8 项 0，`lastEvents` 2 条；`promptStats`: base/chars 524/approxTokens 475/budgetChars 2000/withinBudget true；`customSkills` 全 0；`capabilities`: canSpawn=false、hasWebAssembly=true；平台 `ios/nodemobile`、`inProcess=true`、Node `24.24.0`。
- **设备/宿主**：用户报告设备 iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6；`selftest.tested` = dsh `["0.2.2-rc.5"]`、pocket `["1.2.7","1.2.8"]` 为声明矩阵/测试值；**实际宿主 DSH/Cordis 版本字符串未在报告中单独暴露（待回填）**。
- **登记**：新增 **`release/baselines/fp.14.json`**（`device-basic-fp.14`，`user-reported-basic-verification-pass`）；`fp.13.json`（`device-basic-fp.13`）保留为历史已验证基线；`fp.11.json` 保留历史。新增 `docs/DEVICE-VERIFY-fp.14.md`；更新 `DEVICE-BASELINE.md`（§1.0 当前 fp.14、§1.1 历史 fp.13、§3）、`TEST-EVIDENCE.md`、`CHANGELOG.md`、README 中英文、总文档与全量汇总。
- **真机覆盖边界（诚实说明）**：**G1** 已在真机确认（skills 52/52）；**G2** 真机仅观测到默认状态（`persisted=false`、`toggle.json` 未落盘、无错误），真机上的设置/toggle 写入→重启恢复、损坏回退、只读失败回滚**未执行**（由模拟 p14 5 例覆盖）；**G3** 本次 HTTP 瞬时快照（requests=1、事件 2 条）**不能证明长期内存曲线**，结构上限与释放由模拟 p15/soak 覆盖，真机多日观察仍待进行。fp.13 的 `tested.pocket` 声明矩阵为 1.2.7/1.2.8，而设备实际 Fish Pocket 1.2.6 上 selftest 通过（记录为观察）。
- **仍未验证/待回填**：实际宿主 DSH/Cordis 版本字符串；G2 真机写操作与重启/损坏回退；G3 真机长时间真实 RSS/Jetsam 与多日会话；opt-in 开关逐项、自定义技能/知识卡、回退/卸载、宿主禁用再启用（`DEVICE-CHECKLIST.md` D 节）；模型侧 A/B（`ab-score` 当前 `no-results`）；fp.14 下的逐句对话/流式记录（用户总体报告正常）。
- **后续**：进入日常使用观察阶段；默认设置使用，不主动开 opt-in；仅出现真实可复现问题（或宿主升级兼容/经真机验证需求）才考虑 fp.15，届时按 `DEVICE-BASELINE.md` 递增版本、正式发布与真机复验；历史归档 fp.4~fp.14 不可变。
