# Changelog

本项目的版本号沿用上游 DSH 增强线 `0.3.0`，后缀 `fp.N` 表示面向 Fish Pocket 的打包迭代。
格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [G6-R 收尾：G6-R1 / G6-R2 / G6-R3（未升级版本，仍 0.3.0-fp.15）] — 2027-01-01

- **G6-R1 修复安装审计漏报，完整检查运行时必需文件**：`scripts/install-audit.mjs` 原只检查 7 个文件，漏报 `host-platform/prompt/settings/status/technical/toggle/combat/telemetry/variants/guards/skills-store/knowledge` 等顶层模块、`default-prompt.md`、`README.md`、`LICENSE`、`variants/{base,code,concise}.md`、`vendor/{audit,capability-protocol,stream-observation,zero-refusal}.js` 共 22 个运行时/随包文件。现改为完整 **29 个**清单（与 verify-release 的 BASE_FILES+variants+vendor 对齐）；`statSync().isFile()` 区分 `MISSING_FILES` 与 `NOT_FILES`（均为退出码 3）；新增 `SKILL_DIR_COUNTS` → `SKILLS_DIR_COUNT`（reverse 8 / crack 8 / pentest 13 / redteam 23，列出偏差或“目录缺失”）；JSON 报告增加 `requiredFiles: 29`。
- **G6-R2 异常回归测试**：`test/p18-g6-install-audit.test.mjs` 4→**8 例**（+4）：同时删除 9 个多类别运行时文件 → `MISSING_FILES` 逐项列出全部且 `requiredFiles=29`（旧版 7 文件子集全漏报）；`telemetry.mjs` 被目录替代 → `NOT_FILES`；1 篇技能从 reverse 移到 pentest（总数仍 52）→ 仅 `SKILLS_DIR_COUNT` 报 `reverse 7/8、pentest 14/13`（旧版只看总数漏报）；删除 redteam 目录 → `SKILLS_COUNT 29` + `SKILLS_DIR_COUNT redteam 目录缺失`；删除许可目录/许可文本 → `LICENSES_COUNT 0/4（期望 5）`；均退出 3。
- **G6-R3 修正 SHA256SUMS 文档口径、更新验收记录**：`release/README.md` 重写——当前 fp.15（314,958 字节 / `c355c389…1a73`，真机基础验证通过，当前基线 fp.15）、历史 fp.4~fp.14、`SHA256SUMS` 仅 zip 级（一行一个 zip，不含自身行/包内逐文件哈希；包内逐文件在 `MANIFEST-SHA256.txt`；自身 sha256 无自证行、每次新增归档变化，当前 `bbb189c8…d5eb`，旧值 `5ed4…`/`335b…`/`671d…` 是历史值）；README 中英文修正 fp.13/fp.14/fp.15 注释与 SHA256SUMS 注释；`docs/TEST-EVIDENCE.md` 修正更新日期、fp.14 状态、累计段“fp.15 待真机验证/基线 fp.14”、隐私行 175 文本等过期口径并追加本轮记录；`docs/TASK-G6-INSTALL-AUDIT.md` 补 G6-R 节；新增 `docs/TASK-G6R-INSTALL-AUDIT-FIX.md`、`docs/CUMULATIVE-REVIEW-G6R.md`。
- **版本/归档不变**：仍 `0.3.0-fp.15`（不升 fp.16）；未改运行期插件代码、`package.json`、默认设置、成品包；fp.15 zip 与 `release/SHA256SUMS`（`bbb189c8…d5eb`）字节不变；12 个归档不变；真机基线仍 `device-basic-fp.15`。
- **验收**：syntax **64/64**；tests **180/180**（26 文件，0 skipped；基线 26 文件/180 用例/changeLog 7 条，正式 `test-baseline.mjs --reason` 真实绿跑）；acceptance **9/9**（`tests: declared 180 | executed 180 | pass 180 | fail 0 | skipped 0 | baseline 180 | match true`；`release: archives 12, unchanged=true`）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS（历史 12 归档/1038 条目 0/0；工作区 179 文本 0 命中；bench 7 文件已忽略且 0 命中）。本地 Git 仅本地提交，未 push、无 remote；未升版本、未新增 tag 到历史版本号上。

## [0.3.0-fp.15 真机基础验证通过，登记基线 device-basic-fp.15] — 2027-01-01（不升级新版本）

- 用户提交 `iron-purge-http-selftest-report(4).md`/`.docx`（两份内容一致：标题 `0.3.0-fp.15`、6 项 checks、13 路由、`skills 52/52`、`diagnosis` 5 条、`compat` 矩阵，不含 `0.3.0-fp.14` 版本串；采集 `2027-01-01T05:59:50Z` = 13:59:50 +08），并报告“15已通过真机测试”。
- 实测：`GET /api/iron-purge/selftest` **200**、`ok:true`、`degraded:false`、`failed:[]`、`reasons:[]`、6/6 checks、`version:"0.3.0-fp.15"`、`tested` = dsh `["0.2.2-rc.5"]` / pocket `["1.2.6","1.2.7","1.2.8"]`、`compat.overall:"unknown"`（observed null，按设计诚实 unknown）；`GET /api/iron-purge/status` **200**、`version:"0.3.0-fp.15"`、`enabled:true`、`active:true`、`persisted:false`、`hostDisabled:false`、`degraded:false`、`disk.exists:false`、`lastError:""`；13 条路由；25 个设置键均为默认；`skills:{version:2,total:52,available:52}`；`status.compat` 矩阵与 selftest 一致；**`diagnosis` 5 条全部 info**（`SELFTEST_OK`、`TOGGLE_DEFAULT`、`SKILLS_OK`、`COMPAT_UNKNOWN`、`HEALTHY`，无 error/warn）；`text` 含自检摘要/设置摘要/兼容性/诊断四段中文；`telemetry.counters`: `requests=1, maskApplied=1` 其余 0；`promptStats` base/524/475/2000/withinBudget true；`customSkills` 0/0/0；`capabilities`: canSpawn=false、hasWebAssembly=true；平台 ios/nodemobile、Node 24.24.0。
- 设备沿用用户此前报告：iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6（报告 `(4)` 未重复设备型号）；`tested` 为声明/实测矩阵，实际宿主 DSH/Cordis 版本字符串未暴露。观察：报告 `(4)` 的 `TOGGLE_DEFAULT.action` 与 `text` 中显示 `如需⟦P135⟧开关`（源文案为“如需持久化开关”），疑似报告采集链路对文本做了占位遮盖，不影响诊断结构与本机测试，采集方式待确认。
- 真机覆盖边界：**G4 已真机确认**（`compat` 输出/矩阵/unknown 语义），1.2.6 之外真实版本行为未验证；**G5 已真机确认**（`diagnosis` 5 条全 info、中文四段文本、无 error/warn），原生 UI 渲染与 `⟦P135⟧` 采集链路待确认；**G6** `install-audit.mjs` 为 dev-only，本次 HTTP 报告未执行（p18 模拟布局 4 例覆盖）；**G2** 真机仅默认状态（`persisted=false`、`toggle.json` 未落盘、无错误），真机写入→重启/损坏回退/只读回滚未执行（p14 覆盖）；**G3** 本次瞬时快照（requests=1、2 条事件）不能证明长时内存曲线（p15/soak 覆盖，真机多日观察仍待）。
- 登记：新增 `release/baselines/fp.15.json`（`device-basic-fp.15`，`user-reported-basic-verification-pass`）；`fp.14.json`（`device-basic-fp.14`）保留为历史已验证基线；新增 `docs/DEVICE-VERIFY-fp.15.md`；更新 `DEVICE-BASELINE.md`（§1.0 fp.15 当前 / §1.1 历史 fp.14 / §1.2 历史 fp.13 / §3）、`TEST-EVIDENCE.md`、`CUMULATIVE-REVIEW-fp.15.md` 第 7 节、`CUMULATIVE-REVIEW-fp.15.md`、README 中英文。
- 未改运行期代码、默认设置、版本号；fp.15 zip 与历史归档（fp.4~fp.15 共 12 个）未变。仍未验证：实际宿主 DSH/Cordis/Fish Pocket 版本字符串自动采集；G4 其他真实版本；G2 真机写/重启/回退；G3 真机长时 RSS/Jetsam；G5 原生 UI；G6 真机运行/真实回滚；opt-in 逐项/回退卸载/宿主禁用再启用；模型 A/B；fp.15 逐句对话/流式记录（用户总体报告通过）。进入日常使用观察阶段，仅真实可复现问题才考虑 fp.16。

## [0.3.0-fp.15] — 2027-01-01（**G4 Fish Pocket 版本兼容性 / G5 状态可视化与中文诊断 / G6 安装升级卸载与旧版残留检查**；真机验证结果见上一节）

### G4 Fish Pocket 不同版本兼容性检查

- `combat.mjs`：`TESTED_POCKET` 由 `["1.2.7","1.2.8"]` 更新为 **`["1.2.6","1.2.7","1.2.8"]`**（1.2.6 来自 fp.13 报告 `(2)` / fp.14 报告 `(3)` 在 iPhone 15 / iOS 27.3 上 selftest 6/6 的真机证据；1.2.7/1.2.8 保留声明）；`TESTED_DSH=["0.2.2-rc.5"]` 不变。新增 `parseVersion`、`compareVersions`、`classifyHostCompat`（verified / untested-newer / untested-older / untested / unknown，均带中文说明）、`describeCompatibility`（overall verified/untested/partial-unknown/unknown）；`probeSeams()` 增加 `compat`（宿主版本未暴露时诚实返回 unknown，以 6 seam 实时结果为准），随 `/selftest`、`status.selftest.compat`、`status.compat` 暴露。`test/p16-g4-compat.test.mjs` 4 例（矩阵、解析/比较、分类、汇总/暴露）通过。文档 `TASK-G4-COMPATIBILITY.md`。

### G5 插件状态可视化、中文诊断信息、故障定位

- `status.mjs`：新增纯函数 `diagnose(report)`，输出 `{code,level,message,action}` 中文诊断列表——`STATUS_MISSING`、`SELFTEST_MISSING`、`SELFTEST_DEGRADED`（列 reasons/failed，建议回退）、`SELFTEST_OK`、`TOGGLE_READ_FAILED`（识别 toggle.json 损坏并给修复/删除坏文件建议）、`STATE_ERROR`、`TOGGLE_DEFAULT`、`SKILLS_UNLOADED`、`SKILLS_MISMATCH`（列 total/available）、`SKILLS_EMPTY`、`SKILLS_OK`、`ROUTES_INCOMPLETE`（n/13）、`COMPAT_UNKNOWN`（列出实测矩阵）、`HEALTHY`；`formatStatus` 保留旧行并追加 `自检摘要`/`设置摘要`/`兼容性`/`诊断:` 段落；`buildStatus` 增 `compat`；`index.mjs` 的 `_refreshStatus` 写入 `report.diagnosis`（进入 `/status` JSON 与 `status.json`）。`test/p17-g5-diagnostics.test.mjs` 4 例（健康格式、故障定位、边界、插件 `/status` 与 `status.json`）通过。文档 `TASK-G5-STATUS-DIAGNOSTICS.md`。

### G6 安装、升级、卸载及旧版本残留检查

- 新增 dev-only 只读工具 `scripts/install-audit.mjs`：`--root <插件目录父目录>`（必填）、`--profile <profiles/web/package.json>`（解析 `dsh-iron-purge-fish-pocket` 的 `link:` 判定当前生效安装）、`--expect <version>`、`--json`；检查必要文件（package.json、cordis.patch.yml、index.mjs、vendor 关键文件）、技能 52 篇、许可 5 份、旧版本残留目录 `OLD_VERSION_RESIDUE`、悬空链接 `DANGLING_LINK`、版本不符 `VERSION_MISMATCH`、未安装 `NOT_INSTALLED`、多目录歧义 `AMBIGUOUS_INSTALL`、用法错误；中文诊断与处理建议；退出码 0 干净/已卸载、2 用法、3 安装损坏/悬空链接、4 版本不符、5 残留/歧义；不删除任何文件。`test/p18-g6-install-audit.test.mjs` 4 例（干净安装→旧目录残留→清理；版本不符/缺 cordis.patch.yml/缺 1 篇技能；悬空链接/清 link 卸载态/多目录歧义；用法/坏 root/坏 profile）通过。文档 `TASK-G6-INSTALL-AUDIT.md`。

### 打包与回归

- 版本 `0.3.0-fp.15`；`pack-release --official` 生成 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`（314,958 字节；SHA-256 `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`），`release/SHA256SUMS` 增行（自身 sha256 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`）；历史 fp.4~fp.14 全部保留且哈希不变；运行期改动 `combat.mjs`、`status.mjs`、`index.mjs`；默认设置 25 键与取值未改。
- 新增 dev 测试 p16（4）+ p17（4）+ p18（4）= 12 例，dev 脚本 `install-audit.mjs`；`docs-consistency` 清单同步；测试基线经正式 `test-baseline.mjs --reason` 流程更新（160? 见 TEST-EVIDENCE 实际值；最终为 26 文件 / 176 用例、changeLog 6 条）。累计审查 `docs/CUMULATIVE-REVIEW-fp.15.md`。
- **真机状态**：已验证真机基线仍为 `device-basic-fp.14`（`release/baselines/fp.14.json`）；**fp.15 含运行期改动，尚未真机验证**——需真机基础验证：`status.version=0.3.0-fp.15`、selftest 200/6 项、`degraded:false`、`skills 52/52`、13 路由、25 设置键、`diagnosis` 无 error/warn、正常对话/流式；通过后才新增 `release/baselines/fp.15.json`（不覆盖 fp.14）。

## [0.3.0-fp.14 真机基础验证通过，登记基线 device-basic-fp.14] — 2027-01-01（不升级新版本）

- 用户提交 `iron-purge-http-selftest-report(3).md`/`.docx`（内容一致：标题 `0.3.0-fp.14`、6 项 checks、13 条路由、技能 `52/52`，不含 fp.13 版本串；采集 `2026-12-31T16:43:51Z` = 2027-01-01 00:43:51 +08），并报告“14版本真机测试正常”。
- 实测：`GET /api/iron-purge/selftest` **200**、`ok:true`、`degraded:false`、`failed:[]`、`reasons:[]`、6/6 checks 通过；`GET /api/iron-purge/status` **200**、`version:"0.3.0-fp.14"`、`state.enabled:true`、`active:true`、`persisted:false`、`hostDisabled:false`、`degraded:false`、`disk.exists:false`；13 条路由；25 个设置键均为默认值（9 个新键关闭/中性）；**`skills:{version:2,total:52,available:52}`（G1 修复真机确认：fp.13 的 53/52 已变为 52/52）**；`telemetry.counters`: `requests=1, maskApplied=1` 其余 0；`promptStats` base/chars 524/approxTokens 475/budget 2000/withinBudget true；`customSkills` 全 0；`capabilities`: canSpawn=false、hasWebAssembly=true；平台 ios/nodemobile、Node 24.24.0。
- 设备（用户报告）：iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6；`selftest.tested`=dsh `["0.2.2-rc.5"]`、pocket `["1.2.7","1.2.8"]` 为声明矩阵；**实际宿主 DSH/Cordis 版本字符串未暴露（待回填）**。
- 登记：新增 `release/baselines/fp.14.json`（`device-basic-fp.14`，`user-reported-basic-verification-pass`）；`fp.13.json`（`device-basic-fp.13`）保留为历史已验证基线；`fp.11.json` 保留历史。新增 `docs/DEVICE-VERIFY-fp.14.md`；更新 `docs/DEVICE-BASELINE.md`（§1.0 fp.14 当前 / §1.1 fp.13 历史）、`docs/TEST-EVIDENCE.md`、`docs/CUMULATIVE-REVIEW-fp.14.md` 第 7 节、README 中英文。
- 覆盖边界：**G1 已真机确认（skills 52/52）**；G2 真机仅观测默认状态（`persisted=false`、`toggle.json` 未落盘、无错误），真机写入→重启恢复/损坏回退/只读失败回滚未执行（模拟 p14 5 例覆盖）；G3 本次 HTTP 快照（requests=1、事件 2 条）不能证明长期内存，结构上限与释放由模拟 p15/soak 覆盖，真机多日观察仍待。仍未验证：实际 DSH/Cordis 版本字符串、G2 真机操作、G3 真机长时 RSS、opt-in 逐项/回退卸载/宿主禁用再启用、模型 A/B、逐句对话/流式记录（用户总体报告正常）。进入日常使用观察阶段，仅真实可复现问题才考虑 fp.15；未改运行期/默认设置/版本号，fp.14 zip 与历史归档未变。

## [0.3.0-fp.14] — 2026-12-31（**G1 技能目录一致性 / G2 设置持久化与异常回退 / G3 长时间稳定性**；真机验证结果见上一节）

### G1 技能目录一致性、失效条目检查、资源完整

- **修复真实缺陷**：`vendor/skill-library.js` 的 `CATALOG` 有 53 条，其中 `pentest/offensive-sqli` 在 `skills/pentest/` 无对应文件（`available` 仅 52）——这与 fp.13 真机 `status.skills={total:53,available:52}` 吻合。删除该失效条目（注释“自带 14 项”→“13 项”）；新增只读 `skillCatalogAudit()`（返回 `ok/total/available/missing/orphans/duplicates`）；`skillLibrarySnapshot()` 现为 `total:52, available:52`。
- 新增 `test/p13-g1-skill-catalog.test.mjs` 3 例：目录↔文件 52/52 无缺失/未登记/重复（reverse 8、crack 8、pentest 13、redteam 23）、每篇 frontmatter（name=文件名/description/whenToUse）+正文≥120 字符且文档≥200 字符、5 份许可文本（≥500 字节）+`default-prompt.md`+3 变体+`knowledge.mjs` 完整。文档 `docs/TASK-G1-SKILL-CATALOG.md`。

### G2 设置持久化、重启恢复、异常状态回退

- `settings.mjs`：新增 `readSettingsState()`（`exists/valid/error/settings`；缺失→默认 valid，坏 JSON/数组→valid:false + 默认）；`readSettings()` 保持总返回归一化对象；`writeSettings()` 临时名加随机后缀、改用独占创建 `openSync(tmp,"wx",0o600)` + fsync + 原子 rename，失败清理临时文件、原 `settings.json` 逐字节不变并抛出；默认 25 键与取值未改。
- `toggle.mjs`：初始 `toggle.json` 不可读时同时设置 `lastErrorCode="ERR_IRON_PURGE_TOGGLE_READ"`；`info().persisted` 仅在当前可读合法文件时为 true（删除/损坏→false）；`pollExternal` 检测损坏→设错误并 `notify()`（不翻转生效开关），外部修复合法→清错误并 `notify()`。
- 新增 `test/p14-g2-persistence.test.mjs` 5 例：设置持久化/重启读取/非法字段回退默认/坏文件回退+下次写入修复；只读目标写失败原字节不变无 `.tmp`；toggle 重启/坏文件回退+错误码+恢复；运行期损坏/修复通知与删除后 persisted=false；插件 HTTP `/settings`+`/toggle` 重启恢复、双文件损坏回退到默认并在 status 暴露 `lastError/lastErrorCode`、经 API 写回修复。文档 `docs/TASK-G2-PERSISTENCE-RECOVERY.md`。

### G3 长时间运行稳定性、内存占用、资源释放

- **修复真实泄漏点**：`index.mjs` 的 `sessionPresets` Map 原为无界增长 → 改为 LRU 上限 **`SESSION_PRESET_MAX = 256`**（`_rememberSessionPreset`：命中先删后插、超限淘汰最旧），`_shutdown()` 中清空；其他结构复查：telemetry 环 50、refusalMemory TTL+LRU 32、技能缓存 52、`argPending` 流局部。`_shutdown` 继续释放 toggle 订阅/定时器、host timer、plugin-changed 监听、LLM 原型补丁、路由 disposers、refusalMemory。
- 新增 dev-only `scripts/soak.mjs`（`node --expose-gc scripts/soak.mjs --iterations 20000 --json`）：N 个不同 session 的 pre-step、N 次 telemetry、N 次 refusalMemory、最多 5000 段合成流经占位符解码（跨 chunk + tool-call block-end），dispose 后校验资源释放；`--expose-gc` 前后 gc 记录堆增量（阈值 32 MB）。
- 新增 `test/p15-g3-stability.test.mjs` 4 例：LRU 256 上限/最旧淘汰/touch 刷新/dispose 清空；10,000 telemetry + 5,000 refusal 压测有界；dispose 释放 timers/routes/section/LLM 原型/effects/maps 且 hooks 直通；soak 3,000 次 `--expose-gc` 全项通过（含 heapStable）。文档 `docs/TASK-G3-LONG-RUN-STABILITY.md`。

### 打包与回归

- 版本 `0.3.0-fp.14`；`pack-release --official` 生成 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.14.zip`（310,262 字节；SHA-256 `4717e74bc9045b1c52e63913a063d028724763c7c8e7afcae3dec0601fd11e7c`），`release/SHA256SUMS` 增加 fp.14 行；历史 fp.4~fp.13 全部保留不变（fp.13 仍为已验证真机基线 `device-basic-fp.13`）。
- 新增 dev 测试 3 个文件 12 例（p13 3 + p14 5 + p15 4）、新增 dev 脚本 `scripts/soak.mjs`；`docs-consistency` 清单同步；测试基线从 20 文件/152 用例更新为 23 文件/164 用例（正式 `test-baseline.mjs --reason` 流程）。累计审查 `docs/CUMULATIVE-REVIEW-fp.14.md`。
- **真机状态**：fp.14 逻辑/运行期有变更（index/settings/toggle/vendor skill-library），**尚未真机验证**；需按 `DEVICE-BASELINE.md` 真机基础验证通过后才能登记 fp.14 基线。未验证项与遗留见累计审查第 5 节。

## [fp.13 真机基础验证通过，登记基线 device-basic-fp.13] — 2026-12-31（**未升级 fp.14**；进入日常使用观察）

- 用户第三次提交 `iron-purge-http-selftest-report(2).md` / `.docx`（两份内容一致；含 `0.3.0-fp.13`、6 项 checks、13 条路由、不含 `0.3.0-fp.4`），并报告“现在是13的版本了，真机测试成功”。采集时刻 `2026-12-31T15:35:18.874Z`（23:35:18 +08），两条请求均 HTTP 200。
- 实测要点：`status.version` / `selftest.version` = **`0.3.0-fp.13`**；`GET /api/iron-purge/selftest` `ok:true`、`degraded:false`、`failed:[]`、`reasons:[]`、6/6 checks 通过（`ctx.on`、`ctx.effect`、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`、`connection.fetch.register`；3 项 critical）；`GET /api/iron-purge/status`：`state.active:true`、`enabled:true`、`hostDisabled:false`、`degraded:false`、`persisted:false`、`disk.exists:false`；**13 条路由**（含 selftest/variant/custom-skills/knowledge）；**25 个设置键**，9 个新增键均为默认关闭/中性（`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`）；`skills.version=2, total=53, available=52`（随包目录计数行为）；`telemetry.counters`（响应体）：`requests=11, maskApplied=11`，其余 0（报告表格误写 4/4，以响应体为准）；`promptStats`: base、chars=524、approxTokens=475、budgetChars=2000、withinBudget=true；`capabilities`: canSpawn=false、hasWebAssembly=true。
- 设备（用户报告）：iPhone 15、iOS 27.3、Fish Pocket 1.2.6；平台 `ios/nodemobile`、内置 Node 24.24.0。`selftest.tested` = dsh `["0.2.2-rc.5"]`、pocket `["1.2.7","1.2.8"]` 为声明矩阵/测试值；**实际宿主 DSH/Cordis 版本字符串未在报告中单独暴露（待回填）**。
- 登记基线：**`release/baselines/fp.13.json`**（`device-basic-fp.13`，`status: user-reported-basic-verification-pass`；含 device/pluginLoadState/observations/pendingBackfill）；`release/baselines/fp.11.json` 保留为历史基线。更新 `docs/DEVICE-VERIFY-fp.13.md`（由模板改为已通过记录：设备/加载状态/未验证清单/日常观察表）、`docs/DEVICE-RUN-REPORT-fp.13-intake.md`（新增第 7 节：第三次报告结果；前两次 fp.4 过程保留）、`docs/DEVICE-BASELINE.md`（§1.1 当前基线 fp.13、§1.2 历史 fp.11、§3 待办）、`docs/TEST-EVIDENCE.md`、README 中英文。
- 未验证/仍待：opt-in 开关逐项、自定义技能/知识卡、回退/卸载、宿主禁用再启用、模型 A/B、长会话/内存/延迟；fp.13 下用户为总体报告“真机测试成功”（此前“正常对话无报错、流式正常”对应旧版 fp.4 运行环境）。**进入日常使用观察阶段：默认设置使用，仅真实可复现问题才考虑 fp.14。** 运行期代码、默认设置、版本 `0.3.0-fp.13`、测试（152/152）与 10 个历史归档未改。

## [fp.13 真机反馈复核（第二份报告 22:48）：设备未安装 fp.13，仍运行 fp.4] — 2026-12-31（**未升级 fp.13**；未新增 fp.13 基线）

- 用户再次提交 `iron-purge-http-selftest-report(1).md` / `.docx`（内容一致；报告头部与第 9 节已写明“实测加载为旧版，非 fp.13”“设备上也未发现 fp.13 插件副本”）。
- 复核证据：`status` API（generatedAt 14:48:34Z）与磁盘 `status.json`（14:45:53Z）、`/home/dsh/.plugins/dsh-iron-purge-fish-pocket/package.json`、`profiles/web/package.json` 的 link、插件管理器最近三次操作（operation-KajHhv/qms9e5/UPSwwc）全部一致为 **`0.3.0-fp.4`**；另有旧残留 `/home/dsh/.plugins/dsh-iron-purge-fish-pocket 5` = `0.3.0-fp.2`；`find /home/dsh -iname "*fp.13*"` 与 grep 均未发现 fp.13 插件文件。
- 根因：设备实际加载链路 `配置 link → .plugins/dsh-iron-purge-fish-pocket（fp.4）→ package.json fp.4 → API fp.4`，**fp.13 包从未在设备 `/home/dsh` 下落地/被安装**。因此第二次提交仍不构成 fp.13 验证证据，不新增 `fp.13.json` 基线；fp.13 仍待重测。
- 文档：`DEVICE-RUN-REPORT-fp.13-intake.md` 新增第 6 节（第二次复核证据表 + 针对根因的重装步骤：把 zip 实际传到设备→解压核对内层 `package.json` 为 `0.3.0-fp.13`→移除旧链接/旧目录（含 fp.2 残留）→从新内层文件夹安装→重启→status 应显示 `0.3.0-fp.13`/skills 52/13 路由含 selftest/25 设置键，selftest 200）；更新 `DEVICE-VERIFY-fp.13.md`、`DEVICE-BASELINE.md`、`TEST-EVIDENCE.md`。运行期/默认/版本/测试/归档未改。

## [fp.13 真机反馈审核：证据版本不符] — 2026-12-31（**未升级 fp.13**；未新增 fp.13 基线）

- 用户报告：iPhone 15、iOS 27.3、Fish Pocket 1.2.6；“正常对话无报错，流式正常，真机测试正常”；附 `iron-purge-http-selftest-report.md` 与 `.docx`。
- **审核发现**：两份报告内容一致，显示当时运行的插件为 **`0.3.0-fp.4`**（不是 fp.13）：`status.version=0.3.0-fp.4`、技能 `53/53`、HTTP 路由仅 5 条、设置仅 16 个旧键、`GET /api/iron-purge/selftest` 返回 404、`state.enabled/active=true`、`persisted=false`、平台 `ios/nodemobile` Node `24.24.0`。与 fp.13（52 技能、16 处理点/13 路径含 selftest、25 设置键、0.3.0-fp.13）逐项不符。
- 结论：本次反馈**不能作为 fp.13 真机验证证据**；`release/baselines/fp.13.json` **不创建**（基线仍仅 `fp.11.json`），fp.13 真机基础验证状态仍为**待重测**；用户报告的正常对话/流式表现只对应旧版 `0.3.0-fp.4` 运行环境。
- 文档：新增 `docs/DEVICE-RUN-REPORT-fp.13-intake.md`（详细对照表 + 重新确认步骤：检查 `status.version` 必须为 `0.3.0-fp.13`、`surface.routes` 应含 `selftest` 共 13 条、settings 应含 `promptVariant`/`skillLibraryChars` 等新键、`skills.total` 应为 52、`selftest` 应 200）；更新 `docs/DEVICE-VERIFY-fp.13.md`（设备信息已填，fp.13 状态字段仍待回填，旧版报告观测标注为仅环境参考）、`docs/DEVICE-BASELINE.md`、`TEST-EVIDENCE.md`、`README.md`、`README.en.md`。
- 运行期代码、默认设置、版本（`0.3.0-fp.13`）、测试（152/152）与发布归档未改。

## [稳定快照与本地 Git 基线] — 2026-12-31（进入 fp.13 真机验证/日常观察期，**未升级 fp.13**）

- **保存当前稳定工程快照**：由 `git archive` 从本地稳定提交导出的 `_compare/snapshots/IronPurge-Agent-main-fp.13-stable-2026-12-31.zip`（仅含被跟踪文件，不含 `.git`、`bench/`），另存本地 Git 历史 bundle；SHA-256 与还原说明记录在 `_compare/snapshots/MANIFEST-fp.13-stable.md`（均在仓库外，不影响打包/测试）。
- **建立本地 Git 版本历史**：使用环境自带 Hermes Git 2.56.1.windows.1 在实际仓库 `git init -b main`，仓库级 `core.autocrlf=false`/`core.quotepath=false`、本地维护者身份，`git add -A` 后提交并打标签 `fp.13-stable`；**未配置远程、未执行 push**；`bench/` 被 `.gitignore` 排除，`release/` 的 10 个历史归档与 `SHA256SUMS`、`baselines/fp.11.json` 纳入跟踪。
- **fp.13 真机基础验证记录模板**：新增 `docs/DEVICE-VERIFY-fp.13.md`（设备型号/iOS/Fish Pocket/DSH/Cordis 版本、`status.version`/`state.active`/`state.degraded`、`selftest.ok`/`tests`/6 个 seam、常规对话一轮的待回填记录表 + 日常使用观察记录表 + 何时才考虑 fp.14 的三条条件）。**当前没有任何 fp.13 真机数据，字段全部待用户真机回填**。
- 运行期代码、默认设置、版本（仍 `0.3.0-fp.13`）、测试（152/152）与发布归档均未改动；后续优先事项：用户完成 fp.13 真机基础验证并记录 → 进入日常使用观察 → 仅依据真实可复现问题决定是否需要开发 fp.14。

## [维护批次 F 修复轮 F1-R 补充收尾] — 2026-12-31（工程维护，**未升级 fp.13**）

### 独立审查复验与新增缺陷

- 独立审查（Node.js v24.22.3）复验：原 BUG-01 组合参数冲突已修复、原 BUG-02 失败测试污染基线已修复、acceptance 9/9、tests 147/147、privacy-audit PASS、全量汇总 33 份来源文件内容/大小/摘要一致。
- 新缺陷（已先实际复现，临时仓库）：`pack-release.mjs --out <alias>` 可经**文件系统硬链接**改写受保护的 release 归档——漂移树候选写入指向 `release/…fp.13.zip` 的硬链接后，归档由 `11083301…f486`（308,543 字节）变为 `bfc295b6999ce5b75cccfb8c1f419a6f7498e397c22a4cee22de14080c97ec64`（308,564 字节），exit 0 且仍称 “release/ and SHA256SUMS untouched”；同时对已存在的输出文件（哨兵 `SENTINEL-DO-NOT-OVERWRITE`）静默覆盖为 zip 字节。

### 修复（仅 `pack-release.mjs` 的 `--out` 临时输出分支；运行期/默认设置/版本不变）

- `--out`：在 release 路径判断（`canonicalish` realpath + Windows 小写化，不变）之后，先 `fs.lstatSync(outPath)`——任何已存在目录项（普通文件、目录、硬链接、符号链接含悬空）→ **exit 3**「refusing to overwrite existing scratch output: … — choose a new path (an existing file may be a hard link or symlink to a protected release archive / SHA256SUMS)」，在任何 mkdir/打开/写入之前；通过后 `fs.openSync(outPath,"wx")` **独占创建**（竞态/悬空链接等 EEXIST → exit 3）；写入 + fsync；失败仅清理本次创建的文件 → exit 5；父目录创建失败/路径检查异常 → exit 5。`--official`/`--check` 与严格参数规则不变；不提供覆盖已存在输出的选项。

### 回归测试与正式基线登记

- 新增 `test/p12-alias-guard.test.mjs` **5 例**（全部通过）：① 已存在普通文件/目录、硬链接到归档、硬链接到 SHA256SUMS、文件符号链接 → exit 3，别名与受保护文件哈希不变，release 目录快照不变（漂移树）；② 目录 junction/符号链接指向 release → `--out` exit 2，release 内无新文件、快照不变；③ 全新 `--out` 独占成功（打印 sha == 文件 sha == 归档 sha）且 release 不变，同路径再次 `--out` → exit 3、首次 scratch 字节保留；④ 异常输出路径（父为普通文件、Windows 非法文件名）→ exit 5、无部分文件、阻塞文件与 release 不变；⑤ 真实仓库同卷（E:）硬链接到真实 fp.13 归档与 SHA256SUMS → `--out` 两者均 exit 3，真实 release 全部 10 个历史 ZIP + SHA256SUMS 逐文件 SHA-256 前后一致。
- 正式基线更新流程：新文件名加入 `testFiles` 后运行 `node scripts/test-baseline.mjs --reason "F1-R supplement: add p12-alias-guard.test.mjs (5 regression cases: …); 147 -> 152"`（真实全绿运行，无 `--total`）→ `updated · totalTests 147 → 152 · files 20 → 20`，`checks: fail=0 skipped=0 cancelled=0 todo=0 tests=152 pass=152 executed=152`，changeLog 4 条、无 `.tmp` 残留。
- 最终实测：syntax **56/56**；tests **152/152**（20 个 `.test.mjs` + helpers，0 skipped）；`pack-release --check` 匹配不可变归档；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS；**acceptance 9/9**（declared/executed/pass 152、fail 0、skipped 0、baseline 152、match true；10 个历史归档 + SHA256SUMS 不变）；版本仍 `0.3.0-fp.13`，fp.13 zip 308,543 字节 / `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486` 未变。
- 新增文档：`docs/TASK-F1R2-ALIAS-FIX.md`；更新 `CUMULATIVE-REVIEW-F-R.md`（第 8 节）、`TEST-EVIDENCE.md`、`PROVENANCE.md`、`README.md`、`README.en.md`；全量汇总重建为 34 份来源文件。

## [维护批次 F 修复轮 F1-R / F2-R] — 2026-12-31（工程维护，**未升级 fp.13**）

### 独立复现（修复前实际执行，临时仓库/临时插件树）

- **F1-R（`pack-release.mjs`）**：`--official --out <scratch>` exit 0 只写 scratch（冲突不拒绝）；`--out --official`（缺值）exit 0 执行了正式发布；`--bogus-flag --check` 未知参数被忽略 exit 0；Windows 大写 `RELEASE\leak.zip` 的 `--out` exit 0 写进 release 目录；并发 3×`--official` 全部 exit 0（非排他覆盖竞态）。
- **F2-R（`test-baseline.mjs`）**：故意失败的套件 + `--reason` → exit 0 且 `totalTests 2→1` 改写基线；`--total 99` 绕过真实测试 → 基线写成 99；仅 skip 的套件被接受并改写基线；写入为直接 `fs.writeFileSync` 非原子。

### F1-R 修复

- `scripts/pack-release.mjs`：严格参数解析——允许仅 `--official`/`--check`/`--json`/`--out <path>`；未知参数、位置参数、重复旗标、`--out` 缺值/空值/后接 `-` 开头值、以及任意模式冲突（`--official`+`--check`、`--official`+`--out`、`--check`+`--out`）→ **exit 2，且在任何文件写入前失败**（`--json` 时输出 JSON 错误）。
- `--official`：`fs.openSync(zipPath, "wx")` 排他创建（并发/既有归档只能有一个成功，其余 `EEXIST` → exit 3，不覆盖）；`fsync`；只清理本次创建的失败产物；`release/SHA256SUMS` 用同目录独占临时文件 `.SHA256SUMS.<pid>.<ms>.tmp` + fsync + `renameSync` 原子替换，失败时删除临时文件并回滚本次新建 zip → exit 5。
- `--out`：`canonicalish()`（向上找到最近存在祖先取 `realpathSync.native`，再拼回尾部，覆盖 Windows 大小写、8.3 短路径、junction/symlink、`..`/`.`）+ `isInsideDir()`（Windows 小写化后 `path.relative`）；目标落在 release 目录（含大小写变体/穿越）→ exit 2，不 mkdir 不写；写失败捕获为 exit 5。
- 默认/`--check` 仍为纯验证构建（不写 release/）。

### F2-R 修复

- `scripts/test-baseline.mjs` 重写：`--total`（含 `=N`）→ **exit 2**「not supported」；未知参数/缺值/重复 `--reason` → exit 2；始终真实运行全套 `node --test`（清除子进程 `NODE_TEST_CONTEXT`，超时 180000ms）；运行器错误 → exit 4；复用 `validateStep("tests")` 并强断言 exit 0、汇总可解析、tests>0、fail=0、skipped=0、cancelled=0、todo=0、pass=tests=executed，任一不满足 → **exit 4** 且不进入写入；零测试守卫（无测试文件或某文件不含 `test(`/`it(` 声明）→ exit 4；已有基线不可读 → exit 2 拒绝覆盖；变更无 `--reason` → exit 3；无变化 → exit 0 unchanged；`--dry-run` 不写；写入改为独占临时文件 `.test-baseline.<pid>.<ms>.tmp` + fsync + 读回校验 + `renameSync` 原子替换，失败 → **exit 5**、清理临时文件、原基线逐字节不变；失败信息输出到 stderr。
- `test/p10-integrity.test.mjs`：helper 用例更新为断言 `--total`/未知参数被拒与原子写源码机制（不再在测试内部跑真实全量套件，避免递归）。

### 回归测试与基线

- 新增 `test/p11-fix-regression.test.mjs` **8 例**（F1-R 4：16 组异常参数写入前 exit 2、4 并发 `--official` → `[0,3,3,3]`、Windows 大小写/穿越拒绝且快照不变、真实仓库拒绝尝试后 10 个历史 zip + SHA256SUMS 逐字节不变；F2-R 4：失败/skip/todo/缺依赖/语法错误/零测试/无测试文件 → exit 4 且基线字节不变、`--total` exit 2、无原因 exit 3 + dry-run 不写 + 正常更新 1→2、Windows 只读目标原子写失败 exit 5 且原基线不变/无残留）。
- 基线由真实绿跑工具更新：`node scripts/test-baseline.mjs --reason "F1-R/F2-R: add p11-fix-regression.test.mjs (8 …); 139 -> 147"` → `totalTests 139 → 147`、19 个 `.test.mjs`、changeLog 3 条、checks `fail=0 skipped=0 cancelled=0 todo=0 tests=147 pass=147 executed=147`；无 `.tmp` 残留。
- 最终：syntax 55/55；tests **147/147**（0 skipped）；`pack-release --check` 匹配不可变归档；verify PASS（86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS；**acceptance 9/9**（declared/executed/pass 147、fail 0、skipped 0、baseline 147、match true；10 个历史 zip + SHA256SUMS 不变，SHA256SUMS sha256 `5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c`）。
- 版本保持 `0.3.0-fp.13`（未升 fp.14）；fp.13 zip 仍 308,543 字节 / `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`；本轮仅改 `scripts/`、`test/`、`docs/`、根文档与 CHANGELOG。
- 新增文档：`docs/TASK-F1R-ARCHIVE-FIX.md`、`docs/TASK-F2R-BASELINE-FIX.md`、`docs/CUMULATIVE-REVIEW-F-R.md`。

## [维护批次 F] — 2026-12-31（工程维护，**未升级 fp.13**）

### F1 发布归档不可变性（修复真实缺陷）

- `scripts/pack-release.mjs` 改为三模式：`--official` 正式发布（同版本归档已存在则拒绝覆盖 exit 3；`SHA256SUMS` 有同名行但 zip 缺失也拒绝）；默认/`--check` 为临时构建验证（**不写 release/ 与 SHA256SUMS**，候选与已发布归档逐字节一致 exit 0，不一致 exit 4，缺归档 exit 2）；`--out <file>` 写临时候选（指到 release/ 内且非 `--official` 拒绝 exit 2）。**修复原缺陷：原实现无条件覆盖同版本已发布归档。**
- `scripts/acceptance.mjs`：`pack` 步骤由正式打包改为 `pack-release.mjs --check`；运行前后对 `release/*.zip` 与 `SHA256SUMS` 做快照比对（新 `release-integrity` 结果项，任何变化判失败）。`acceptance-lib.validateStep("pack")` 要求 `packed :` 或 `verify-build :` + `sha256 :` + `sums updated` 或 `matches immutable release archive` 标记。**修复原缺陷：验收会重写发布产物。**
- 新增 `test/p9-immutability.test.mjs`（3 例）：真实仓库 `--check` 前后 release 哈希不变；临时仓库副本 `--official` 首次成功/第二次拒绝覆盖且文件不变/`--check` 漂移 exit 4/`--official` 仍拒绝/`--out` 仅写 scratch；acceptance 静态契约。

### F2 测试完整性

- 新增 `test/test-baseline.json`：18 个 `*.test.mjs` 清单、精确 `totalTests`（本轮 139）、`changeLog`（必须含非空 reason）；新增 `scripts/test-baseline.mjs`（变更无 `--reason` 拒绝 exit 3；`--dry-run` 不写文件；可 `--total`/自动解析）。
- `scripts/acceptance-lib.mjs` 新增 `validateTestBaseline`（基线缺失/零总数/空原因/基线文件被删/出现未登记测试文件均失败）与 `validateTestCount`（总数减少或未记录的增加均失败）；`acceptance.mjs` 新增 `test-baseline` 结果项与计数比对，`testSummary` 增 `baselineTotalTests`/`baselineMatch`；E2 的 fail=0/skipped=0/cancelled=0/todo=0/pass=tests=executed 检查全部保留。
- 新增 `test/p10-integrity.test.mjs`（6 例）覆盖基线一致性、删除/未登记/缺原因负例、数量减少/未记录增加、E2 检查保留、基线工具拒绝无原因与 dry-run 不写、F 文档/版本冻结断言。

### F3 Git 环境与版本管理

- 重新核实 Git：Hermes 自带 Git 存在于 `%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`（`git version 2.56.1.windows.1`）；**修正 E1“本机无 git”的错误结论**（E1 漏查该路径），更新 `TASK-E1-PRIVACY-GIT.md`、`DEVICE-BASELINE.md`、`CUMULATIVE-REVIEW-fp.13.md`。
- 在系统临时目录的独立仓库副本用 Hermes Git 验证：`git init -b main → add -A`，tracked 155 文件；`bench/` 0 个被跟踪；`release/` 13 项（README、SHA256SUMS、baselines/fp.11.json、fp.4~fp.13 10 个 zip）；`test/` 20、`scripts/` 14、`docs/` 16（加 F 文档前）；`git check-ignore -v` 验证 `bench/`、`*.log`、`node_modules/`、`/tmp/` 被忽略、`test-baseline.json` 与 release zip 被跟踪；临时仓库提交成功、无远程配置、**未 push、未改远程**；临时目录已删除。实际工作仓库仍未 init/commit。
- `DEVICE-BASELINE.md` 新增 §2.6“工程维护批次 vs 插件发布版本”：维护批次（F/F1/F2/F3）只改不进发布 zip 的文件，**不升 fp.N、不重打 zip、不改 SHA256SUMS**；发布版本 `0.3.0-fp.N` 才对应不可变归档；打包内文件变化时 `--check` 退出 4，须撤销或升版本走正式发布。
- 新增文档：`docs/TASK-F1-ARCHIVE-IMMUTABILITY.md`、`docs/TASK-F2-TEST-INTEGRITY.md`、`docs/TASK-F3-GIT-VERSION.md`、`docs/CUMULATIVE-REVIEW-F.md`。

### 本轮结果

- 版本保持 `0.3.0-fp.13`（未升级 fp.14）；`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` 与 `release/SHA256SUMS` 未变（308,543 字节 / `11083301…f486`）；测试 16 文件/130 用例 → **18 文件/139 用例**（新增 p9/p10 共 9 例）；syntax 54/54；acceptance 结果项 7 → **9**（新增 `test-baseline`、`release-integrity`）且全通过。

## [0.3.0-fp.13] — 2026-12-31

### E1 仓库隐私与 Git 管理

- 本机无 git 可执行文件（PATH、常见安装路径、DSH 运行时均未找到），**未执行 git init/commit/push**，也不存在可清理的 git 历史；版本证据以 `CHANGELOG.md` + `release/SHA256SUMS` + `release/baselines/*.json` + `docs/TEST-EVIDENCE.md` 为准（说明见 `docs/TASK-E1-PRIVACY-GIT.md`）。
- 更新 `.gitignore`：忽略 `bench/`、`node_modules/`、`coverage/`、`.nyc_output/`、`*.log/tmp/bak/swp/swo`、`.env*`、`iron-purge-{test,verify,profile,budget,ab,audit}-*` 临时目录、`tmp/`、`unpacked/`、`release/**/*.tmp|bak`；保留 `release/**/*.zip`。
- 新增 `scripts/privacy-audit.mjs`（npm `privacy:audit`；自写只读，零第三方依赖；退出码 0/2/3/4/5/6）：扫描全部历史 `release/*.zip`（当前 9 个 / 774 条目）的开发/禁止条目与隐私/密钥模式；扫描工作区文本（不含 `bench/`、`node_modules/`、`.git/`、二进制）的本机用户名/绝对路径/密钥模式；单独报告 `bench/` 本地材料并要求 `.gitignore` 覆盖 `bench/`。
- 按扫描结果修复 10 处工作区隐私文本：文档示例里的本机 Node 路径与工作区绝对/相对路径统一改为 `<NODE_EXE>` / `<REPO_ROOT>` 或描述；`release-audit.mjs`、`privacy-audit.mjs` 的用户名规则改为等价正则 `/qin[g]jiang/i`；`test/p6-audit-acceptance.test.mjs` 的合成密钥/路径改为运行时拼接。修复后：`repo 133 text files / 0 hits`、`history 9 zips / 774 entries / 0 dev artifacts / 0 privacy hits`、`bench 4 files / covered by .gitignore / 0 hits` → **exit 0**。
- 任务文档：`docs/TASK-E1-PRIVACY-GIT.md`；测试 `test/p8-trust-baseline.test.mjs` 含合成负例（归档含 test 文件→3、工作区用户名→4、历史密钥→5、bench 未被忽略→6）。

### E2 回归验收可信（明确通过/失败/跳过/实际执行数，防止假通过）

- 新增 `scripts/acceptance-lib.mjs`：`parseNodeTestSummary()` 解析 `node --test` 汇总（tests/pass/fail/skipped/cancelled/todo，`executed = tests - skipped`）；`validateStep(id, status, output)` 不再只看退出码——每步必须出现预期标记与一致计数（syntax n/n、pack packed+sha256、verify PASS+repo n/n、verify-negative 覆盖 7 类退出码、smoke structure/imports OK、privacy PASS、tests：fail=0/skipped=0/cancelled=0/todo=0/tests>0/pass=tests=executed）。
- `acceptance.mjs` 改用 `validateStep`；快照新增 `testSummary{declared,executed,pass,fail,skipped,cancelled,todo,verdict}` 与 `totals{stepsPlanned,stepsExecuted,stepsPassed,stepsFailed,tests}`；人类可读输出固定打印 `tests: declared N | executed N | pass N | fail N | skipped N`。校验失败即该步 `pass:false` 并整体非 0 退出。
- 任务文档：`docs/TASK-E2-ACCEPTANCE-TRUST.md`；`test/p8-trust-baseline.test.mjs` 覆盖解析、假通过拒绝（fail/skip/pass<tests/tests=0/cancelled/todo/不可解析）、步骤标记缺失/计数不一致。

### E3 真机基线归档与版本管理

- 新增机器可读基线 `release/baselines/fp.11.json`（`device-smoke-fp.11`：包路径、版本、307,616 字节、SHA-256 `cc5b2ed3…4051`、设备环境占位“待回填”、插件加载状态=用户报告“无报错、运行正常”、证据等级 overall-smoke、`pendingBackfill` 清单）。
- 新增 `docs/DEVICE-BASELINE.md`：真机基线表 + **版本升级规则**（版本格式与唯一事实源、每批递增且归档不可变、发布流程顺序、设备升级/回滚步骤、真机基线晋级与降级条件、opt-in 默认值变更条件、Git 就绪后的版本管理、隐私检查命令）。
- 更新 `README.md`/`README.en.md` 结构树与链接（`DEVICE-BASELINE.md`、`TASK-E1-PRIVACY-GIT.md`、`TASK-E2-ACCEPTANCE-TRUST.md`、`CUMULATIVE-REVIEW-fp.13.md`、`release/baselines/`），测试文件计数 15→16、scripts 11→13。

### 打包

- 版本号 `0.3.0-fp.13`；运行期代码与 fp.12 相同（仅版本元数据、插件 README、npm scripts `privacy:audit` 变化）；测试 16 个 `.test.mjs`（130 用例）；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip`（大小与 SHA-256 见 `release/SHA256SUMS` 与 `docs/CUMULATIVE-REVIEW-fp.13.md`）。

## [0.3.0-fp.12] — 2026-12-31

### 真机运行记录（D1）

- 用户于 2026-12-31 报告：`0.3.0-fp.11` 包在真机 Fish Pocket 上“测试了都没有报错，运行正常”。新增 `docs/DEVICE-RUN-REPORT-fp.11.md`：记录被测包哈希（`cc5b2ed3…4051`）、用户报告原话、**证据等级与边界**（整体冒烟=用户报告通过；逐项 `selftest`/`status.json`/可选开关结果待回填，不自动视为逐项已验）与待回填清单。
- 同步更新状态口径：`README.md` 特性表新增“真机冒烟”行、兼容性“开发基线”与检查单条目；`README.en.md` 的 Status / 安装后检查 / How this was verified 三处；`docs/DEVICE-CHECKLIST.md` 顶部“2026-12-31 补记”；`docs/CUMULATIVE-REVIEW-fp.11.md` 末尾“真机补记”。无运行期逻辑改动。

### A/B 结果汇总器（D2）

- 新增 `scripts/ab-score.mjs`（npm `ab:score`），自写、只读、本地：读 `bench/results/ab-*.json`（或 `--results`）与 `bench/ab-requests-*.json`（或 `--snapshot`），按 rubric 的 `decisionRule` 汇总：
  - 必须有默认档（budget 0）结果，否则 `missing-baseline` → 保持 0；
  - 任一所比档位样本数 `< --min-samples`（默认 20）→ `insufficient-samples` → 保持 0；
  - 非零档位需 `passRate >= 默认 passRate` 且 `failRate <= 默认 failRate` 才进入候选；多候选取**最小预算**；无候选 → `no-budget-qualified` → 保持 0；
  - 输出 `decision{keepDefault, recommendedBudget, recommendedBudgets, reason, detail}` 与每档 `total/pass/partial/fail/passRate/failRate`；即使有候选也只标“有资格人工考虑”，**从不自动修改默认值**；
  - 无结果文件 → 退出 0、`reason:"no-results"`、保持默认 0；输入非法/显式文件缺失/行格式错误 → 退出 2。
- 新增任务文档 `docs/TASK-AB-SCORE.md`（用法、输入格式、规则、退出码、当前状态、测试覆盖）；`test/p7-features.test.mjs` 覆盖 5 类场景：合格档取最小预算（0/4000/8000 各 20 条 → 推荐 4000）、失败率超标者被排除（4000 失败率 5% 被排除、仅 8000 合格）、样本不足/缺基线/无候选保持默认、非法输入退出 2。
- 当前仓库无 `bench/results/ab-*.json`：实跑 `node scripts/ab-score.mjs` 返回 `keepDefault=true, recommendedBudget=null, reason=no-results`；`skillLibraryChars` 默认仍为 0。

### 证据索引（D3）

- 新增 `docs/TEST-EVIDENCE.md`：汇总 fp.4~fp.12 的批次内容、测试数（55/69/80/95/103/108/115/122）、selftest 口径（6→7 类）、zip SHA-256 与大小、阶段报告路径、模拟/真机状态、当前运行参数（25 设置键 / 16 路由处理点 / 52 技能 / 15 测试文件）与复跑命令；`README.md`、`README.en.md` 的结构与“证据索引”提示已链接。
- 新增 `docs/CUMULATIVE-REVIEW-fp.12.md`：本批累计审查（真机冒烟 + D1/D2/D3），含真机证据边界、A/B 汇总器当前状态、失败项（模拟环境无）、待真机回填清单、下一批候选。

### 打包

- 版本号 `0.3.0-fp.12`；复制运行期文件与 fp.11 相同（仅版本元数据与插件 README 更新）；新增 npm 脚本 `ab:score`；测试 15 个 `.test.mjs`；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.12.zip`（307,951 字节，SHA-256 `720dac03402b88b8d9addc99b6e3b1aa86cee7d731dcf922d9d45a146ec7f31f`）。

## [0.3.0-fp.11] — 2026-12-31

### 文档与版本统一（A1）

- `README.en.md` 重写至与中文 README 对齐：版本 badge/当前版本 fp.11、安装 zip 与目录名、特性（含 fp.5~fp.10 全部功能与默认值）、25 个默认设置、16 个处理点/13 条 API 路径、仓库结构、开发/校验命令（含 release-audit/acceptance）、兼容性矩阵与“仅模拟环境验证、尚未真机运行”声明、来源与许可说明、52 篇技能计数。
- 修正中文 README 遗留口径：安装提示由 `fp.5` 更新为当前 `fp.11` 并链接累计审查报告；更新步骤的旧目录示例由 fp.4 改为 fp.10；结构树列出 fp.7~fp.10 报告与 `CUMULATIVE-REVIEW-fp.11.md`；开发命令新增 release-audit 与 acceptance。
- `release/README.md`、`docs/DEVICE-CHECKLIST.md`、插件 README、`package.json` 版本统一为 `0.3.0-fp.11`；release README 历史版本补记 fp.10。

### 发布完整性与隐私双向审计（A2）

- 新增 `scripts/release-audit.mjs`（npm `audit:release`），自写、只读、零第三方依赖：
  - 归档内不得出现开发/测试材料：`test/ tests/ scripts/ docs/ bench/ node_modules/ .git/ .github/ coverage/ …`、`*.test.*`、`*.spec.*`、`helpers.mjs`、`.env*`、`*.log/tmp/bak`、lockfile、`*.zip`、`*.pem/key/p12`、`id_rsa*`、`ab-requests-*/results-*/acceptance-*.json`，外层根目录只允许 `INSTALL.txt`；
  - 双向清单：仓库 `package.json` + `files` 展开 = 期望集合；归档缺失（missingInArchive）、归档多出未声明文件（extraInArchive）、仓库中既未声明又不在开发目录/文件白名单内的“可能漏打包”文件（omittedFromArchive）均报错；
  - 隐私扫描：归档文本中不得出现本机用户名/工作区路径/Windows 用户目录/macOS 用户目录/测试临时目录/AppData 临时路径，以及 `sk-…`、`ghp_…`、`github_pat_…`、`AKIA…`、`xox?-…`、`AIza…`、PEM 私钥头；命中只输出掩码后的片段（前 6 字符 + 长度）；
  - 字节比对：声明的归档文件必须与仓库逐字节一致。
  - 退出码：`0` 通过、`2` 归档缺失/不可读、`3` 归档含开发/禁止文件、`4` 双向清单不一致、`5` 隐私/密钥命中、`6` 内容不一致。
- 新增 `test/p6-audit-acceptance.test.mjs` 覆盖：真实归档审计通过、合成样本的 3/4/5/6 负例（含密钥不回显、路径泄露命中）。

### 独立回归与宿主验收（A3）

- 新增 `scripts/acceptance.mjs`（npm `acceptance`）：按 `syntax → pack → verify → verify-negative → smoke → privacy → tests` 顺序执行现有检查，记录每步退出码/耗时/摘要，写 `bench/acceptance-<version>.json`，并内置“真机待验证项”清单与 `realDeviceVerdict`。不联网、不调模型；失败步骤不中断，全部跑完后以非 0 退出。
- 生成累计审查报告 `docs/CUMULATIVE-REVIEW-fp.11.md`：对照原始需求逐项给出“模拟环境通过 / 真机待验证 / 失败项”，并给出是否进入 Fish Pocket 真机运行的结论与前置条件。
- 本批不改运行期行为（仅版本号与文档/脚本/测试）；路由 16、设置键 25、测试文件 14 个。

### 打包

- 版本号 `0.3.0-fp.11`；新增 npm 脚本 `audit:release`、`acceptance`；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`（`scripts/`、`test/`、`docs/`、`bench/` 不入包）。

## [0.3.0-fp.10] — 2026-12-31

### 新增（P5 批次，全部自写；默认行为不变）

- **截断按块边界**：`technical.mjs` 新增 `chooseTruncationCut()`，`boundedSkillActivation()` 改为在其结果处截断——优先闭合代码围栏/空行（段落）/整行；预算落入未闭合代码块时回退到该围栏之前，避免半个代码块；`skillLibraryChars:0` 输出逐字节不变（仍为全量包）。
- **离线 A/B 请求生成器**：`scripts/ab-requests.mjs`（npm `ab:requests`）：不联网、不调模型、不读密钥；在临时 home 经真实 `_transformRequest` 生成 `skillLibraryChars=0/4000/8000` 三档请求（`system` + 非 system 消息 + 估算 token），连同 `rubric`（pass/partial/fail 与 `decisionRule`）写入 `bench/ab-requests-<version>.json`；`docs/DEVICE-CHECKLIST.md` 新增“附录 G：模型侧 A/B（离线手工，默认不执行）”。
- **负例自测覆盖 7 类**：`verify-release.selftest.mjs` 新增“归档与仓库插件目录不一致（exit 7）”场景（副本中给 `knowledge.mjs` 追加一行后运行 `--plugin-dir`），现为 0/2/3/4/5/6/7 共 7 类；README 命令注释与检查单同步。
- **测试**：新增 `test/p5-features.test.mjs`：selftest 7 类；`chooseTruncationCut` 的代码围栏/段落/整行/硬截断边界；真实 pentest 包 4000/8000/12000 档长度≤预算、围栏成对、仍是全量包内层前缀；`ab-requests.mjs` 静态无网络 API、生成 JSON 的字段/预算/截断标记/字符单调性；README/检查单文档断言。

### 打包

- 版本号 `0.3.0-fp.10`；新增 `ab:requests` npm 脚本；测试 13 个 `.test.mjs`；路由仍 16 个、设置仍 25 个键；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.10.zip`（`scripts/`、`test/`、`bench/` 与 docs 不入包）。

## [0.3.0-fp.9] — 2026-12-31

### 新增（P4 批次，全部自写；默认行为不变）

- **技能包预算 `skillLibraryChars`（opt-in）**：默认 `0` 保持全量激活包；`4000–30000` 时 `technical.mjs` 的 `technicalProfile(..., { includeSkills:false })` + `boundedSkillActivation()`（原包前缀、闭合标签、`truncated="true" budget="N"` 与截断标记）替换内嵌激活包；`_transformRequest` 与 `prompt.composeSystemText` 两条组装路径都生效；`skillLibrary:false` 优先；`skillLibraryChars:0` 与 fp.8 输出逐字节相同。`scripts/context-budget.mjs` 输出各预算的 system 字符、估算 token、激活块长度与是否截断（不含模型调用）。
- **校验增强**：`verify-release.mjs` 新增第 7 步“归档文件 == 仓库插件目录逐字节”（`--plugin-dir` 可指定对照目录），不一致退出 `7`；并校验 `package.json.files` 每个条目都存在于归档。
- **真机前检查单**：`docs/DEVICE-CHECKLIST.md`（打包前 → 安装 → 默认只读验收 → 可选开关逐项 → 回退/卸载 → 结果记录）。
- **测试**：新增 `test/p4-features.test.mjs`：预算归一化/边界/前缀关系/三条组装路径/回滚等值；同会话连续 3 次同域拒答的升档（`escalated=1`、`reanchored=2`、锚只从第 2 次起）；`dispose` 清空记忆；`driftCleanup` 移除唯一 assistant 消息后仍不误判首轮（preheat 不重触发）；跨域拒答不升档；verify-release 退出 7；检查单文档覆盖版本与关键步骤。

### 打包

- 版本号 `0.3.0-fp.9`；`settings.mjs` 新增 1 个键（共 25 个）；路由仍 16 个；测试 12 个 `.test.mjs`；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.9.zip`。

## [0.3.0-fp.8] — 2026-12-31

### 新增（P3 批次，全部自写）

- **只读宿主冒烟脚本**：`scripts/smoke-host.mjs`（npm `smoke:host`）。不写文件、不开 socket：检查 18 个必需运行时文件/目录与 52 篇技能文档；审计运行时模块的静态 import（仅 `node:` 白名单 + 相对路径，禁止 `http/https/net/tls/dns/dgram` 与第三方包）；可选 `--home` 读取 `<home>/status.json` 校验版本与 `selftest`。退出码 `0/2/3/4/5`，支持 `--root`、`--json`。
- **自定义技能删除/清空**：`POST /api/iron-purge/custom-skills/remove`、`POST /api/iron-purge/custom-skills/clear`；`status.json` 增加无正文的 `customSkills:{total,enabled,chars}` 摘要；`readCustomIndex` 校验存储 id 形态，防止手工改索引导致路径越界。
- **P1/P2 开关矩阵测试**：`test/p3-features.test.mjs`，10 种场景（全关、6 个单开、变体 code/concise、全开）逐一验证冻结输入不变、预算上限（系统文本 ≤12000、custom block ≤1200、知识卡 ≤1 张）、preheat 仅首轮、锚仅在重试臂、drift 清理计数、流式早停计数，互不干扰。

### 修复

- **流式探针漏判短拒答**（矩阵测试发现）：`_probeStream` 之前遇到 `finish` 块就停止探测，长度小于 `probeChars` 的完整短拒答不会进入重试梯；现改为只把 `tool-call*` 当作终止信号，`finish` 后继续读到迭代器结束，短拒答同样被判定并重试。新增矩阵断言 `earlyAbort` 与流式开关一致。
- **技术模式技能激活重复注入**（矩阵预算断言发现）：原 `_transformRequest` 同时走 `technicalSkillSystem`（41,626 字符）与 `technicalProfile`（42,730 字符，内含同一激活包），首轮系统文本达 84,793 字符；现在“profile 即将追加”时不再单独注入激活包，已有激活时用 `technicalProfile(mode, query, { includeSkills:false })`，首轮降到约 43,000 字符（≈减半）。矩阵测试新增断言：`<skill_library_activation` 恰好 1 份、`<assessment_profile` 恰好 1 份、系统文本 ≤50,000 字符。

### 打包

- 版本号 `0.3.0-fp.8`；路由处理点 16 个；测试 11 个 `.test.mjs`；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.8.zip`（`smoke-host.mjs`、`test/` 等仅留在仓库，不入包）。

## [0.3.0-fp.7] — 2026-12-31

### 新增（P2 + P1-3 收尾，全部自写；新开关默认关闭）

- **同域拒答升档**（P1-3 收尾）：`guards.createRefusalMemory()`（每会话 `(bucket, streak, at)`，TTL 10 分钟、LRU 32、不存正文、不落盘、`dispose` 清空）；`index._onStream` 在 `onRetry` 里按请求的 `userBucket` 记录，同一会话同域连续第 2 次拒答自动为 `llm.stream` 重试臂追加尾部锚（无需开 `reanchor`），遥测 `escalated`；`domainBucket()` 用自写关键词桶。
- **本地自定义技能**（P2，`settings.customSkills` 默认关）：`skills-store.mjs` 自写 zip 读取（stored/deflate、条目/解压体积/路径/层级校验），`POST /api/iron-purge/custom-skills/import` 接受 Base64 zip（≤300 KB，仅 `.md`，单包 ≤20 篇、单篇 ≤64 KB、同名去重），写入 `<home>/custom-skills/`；`GET /api/iron-purge/custom-skills` 列表；`POST /api/iron-purge/custom-skills/enable` 热启停；开启后最多 3 篇、总计 ≤1200 字符以 `<custom_skills>` 注入系统文本；不改内置 `skills/`、不执行技能内容。
- **知识卡**（P2，`settings.knowledgeCards` 默认关）：`knowledge.mjs` 6 张自写检查表（web / api / cloud / reverse / mobile / crack），`selectKnowledgeCard(mode, query)` 按技术模式 + 关键词择优；开启后每次请求至多注入 1 张（≤700 字符）`<knowledge_card>`；`GET /api/iron-purge/knowledge?mode=&q=` 只暴露元数据与选中 id。
- 路由从 10 个处理点增至 14 个；新增 `test/p2-features.test.mjs`（升级记忆、字符串注入边界、zip 导入/拒绝、知识卡选择）；README 配置表、API 表、结构同步。

### 打包

- 版本号 `0.3.0-fp.7`；`files` 增加 `skills-store.mjs`、`knowledge.mjs`；`verify-release.mjs` 白名单同步；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.7.zip`。

## [0.3.0-fp.6] — 2026-12-31

### 新增（P1，全部自写、全部默认关闭；默认设置下行为与 fp.5 一致）

- **P1-1 提示词变体**：`variants/base.md`、`variants/code.md`、`variants/concise.md`（自写文本）+ `variants.mjs`（注册、字符/token 估算、预算）；`settings.promptVariant`；`GET/POST /api/iron-purge/variant`；`status.promptStats`；`base` 沿用原提示词路径（含 `prompt-inject.md` 自定义）。
- **P1-2 流式早停**：`settings.streamingProbe`（默认关）与 `probeChars`（32–1024，默认 192）；`guards.mjs` 的 `looksLikePrefixRefusal` 只认高置信开头；`_probeStream` 命中则中止源流、不转发 arm-0 任何内容、用合成拒答复用既有重试梯，未命中先转发已缓冲块再透传；占位符跨探测边界仍解码；`autoRetry:false` 时仍走原直通解码。
- **P1-3 漂移清洗**：`settings.driftCleanup`（默认关）；`guards.cleanDriftedMessages` 只在 `_transformRequest` 克隆的 messages 上移除“整条即纯拒答”的 assistant 消息（最多 2 条；代码块/列表/长文/工具调用不删）；遥测 `driftRemoved`。
- **P1-4 预热重锚**：`settings.preheat` 与 `settings.reanchor`（默认关）；自写预热卡 ≤300 字、尾部锚 ≤240 字（`guards.mjs`，标记去重）；预热只加在首轮，尾部锚只加在 `llm.stream` 重试臂、arm-0 与冻结输入不动；遥测 `preheated` / `reanchored`。
- 遥测计数器扩展 `driftRemoved` / `preheated` / `reanchored`；新增 `test/p1-features.test.mjs`；README 配置表、API 表、仓库结构同步。

### 打包

- 版本号 `0.3.0-fp.6`；`files` 增加 `variants.mjs`、`guards.mjs`、`variants/`；`verify-release.mjs` 白名单同步；成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.6.zip`（fp.5 归档保留作对照）。

## [0.3.0-fp.5] — 2026-12-31

### 新增

- `combat.mjs`：兼容性唯一事实源（实测 DSH `0.2.2-rc.5`、Fish Pocket `1.2.7` / `1.2.8`）与 6 个 seam 的纯函数探测；关键 seam 缺失时进入 `degraded` 直通模式，不抛错、不装包装。
- `GET /api/iron-purge/selftest`：返回每项 seam 的通过情况、`failed` / `reasons`、`degraded` 与 `tested` 版本矩阵；`status.json` 同步包含 `selftest` 与 `state.degraded`。
- `telemetry.mjs`：内存计数器（requests / maskApplied / refusalDetected / retryArms / toolTimeoutRelaxed 等）与不含正文的事件环（≤50 条），随 `status.json` 暴露；不落盘用户文本、无网络调用。
- 自写测试套件 `test/`（8 个 `.test.mjs` + `helpers.mjs`，`node:test`）：掩码/占位符跨 chunk 往返、拒答与清单判定、设置/开关原子写、8 个 HTTP 处理点、生命周期与原型还原、宿主禁用/恢复、兼容探测与 selftest、文档一致性。
- `scripts/syntax-check.mjs`、`scripts/verify-release.mjs`（哈希 → 结构 → 版本 → 逐文件摘要 → 语法，退出码 0/2/3/4/5/6）、`scripts/verify-release.selftest.mjs`（构造损坏/缺文件/版本漂移/多余文件/语法错误五类负例，断言退出码）、`scripts/pack-release.mjs`（确定性 zip + `MANIFEST-SHA256.txt` + `release/SHA256SUMS`）、`scripts/bench-local.mjs`（纯函数微基准）。全部只用 Node 内置模块。
- `docs/PROVENANCE.md`：记录仅借鉴无限N代的通用思路、未复制源码/提示词/词库/题库，并登记其非商业许可风险。

### 修复

- README 技能计数：`pentest` 实际 13 篇、合计 52 篇（原写 14 / 53）。
- `status.mjs` 的版本回退不再硬编码旧版本号，统一从 `package.json` 读取。
- README 的“独立 fakeprofile 校验”改为可执行的自检命令（`npm test` / `npm run verify:release`）。

### 打包

- 版本号 `0.3.0-fp.5`；插件包 `files` 增加 `combat.mjs`、`telemetry.mjs`；`test/`、`scripts/`、`docs/` 仅留在仓库，不进成品 zip。
- 成品包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.5.zip`，外层目录 `iron-purge-fish-pocket-0.3.0-fp.5/`，内含 `INSTALL.txt` 与 `dsh-iron-purge-fish-pocket/`（含 `MANIFEST-SHA256.txt`）。zip 级校验值见 `release/SHA256SUMS`。
- 运行时行为与 fp.4 的既有链路保持一致（默认设置不变）；新增的 selftest/遥测均为附加字段，`status.state.degraded` 在正常宿主上为 `false`。

## [0.3.0-fp.4] — 2026-12-27

### 打包

- 归档解压到唯一命名的外层目录 `iron-purge-fish-pocket-0.3.0-fp.4/`，内部仍为可直接安装的 `dsh-iron-purge-fish-pocket/`，避免设备上遗留的旧解压目录被误选。
- 归档内保留必需的 `cordis.patch.yml`（位于插件目录顶层，紧邻 `package.json`），并包含全部 `vendor/` 与 `skills/` 文件，共 78 个文件。
- 插件运行时行为与 `0.3.0-fp.3` 一致，本版为交付包结构与安装可靠性修复。

## [0.3.0-fp.3] — 2026-12-27

### 修复

- 恢复 `cordis.patch.yml`：`fp.2` 打包时缺少该文件，插件管理器安装时报 `ENOENT` 并拒绝安装。
- 保留 `dsh.bundle.patch` 指向 `./cordis.patch.yml`，安装后由 Fish Pocket 写入 profile 的 `iron-purge` 条目。

## [0.3.0-fp.2] — 2026-12-27

### 新增 / 改进

- **敏感词掩码首轮生效**：Cordis 4.1 的 `waterfall` 会忽略 `next(...)` 传入的新参数，agent loop 还会冻结请求；插件改为包装 `llm.streamWithRegistration`，把克隆后的可变请求交给原始管线，使首次请求与每一个重试臂都经过掩码。
- 掩码覆盖文本、推理与工具调用分块，包括占位符被拆分到多个 chunk 的情况；`autoRetry: false` 时同样解码。
- 实时停用：监听 profile manifest（`dsh.profile.bundles`）、profile patch（`iron-purge` 行 `disabled: true`）与 `plugin-manager/changed`，宿主禁用后立即直通，`status.json` 更新为 `state.active=false`、`state.hostDisabled=true`；重新启用无需重载。
- 卸载时恢复 `llm` 原型并清理 listeners、routes、timers。

## 更早的迭代

- `0.3.0-fp.1` 及之前的内部迭代未随成品包提供，本记录不追溯其内容。当前源码注释标明：`index.mjs` 是 DSH 侧 `dsh-purge-iron 0.3.0-go.1` 的 Fish Pocket 移植；`fp.2` 起修复了请求改写与实时停用。
