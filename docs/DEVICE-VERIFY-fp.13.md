# fp.13 真机基础验证与日常使用观察记录（已通过基础验证）

- 状态：**fp.13 真机基础验证通过（2026-12-31 23:35 +08 采集）**；登记基线 `release/baselines/fp.13.json`（`device-basic-fp.13`，状态 `user-reported-basic-verification-pass`）。
- 被测包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip`（308,543 字节；SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`）。
- 证据文件：用户提供的 `iron-purge-http-selftest-report(2).md` 与 `.docx`（两份内容一致：标题 `IronPurge HTTP 自检报告（0.3.0-fp.13）`；采集时刻 `2026-12-31T15:35:18Z` = 23:35:18 +08；`GET /api/iron-purge/selftest` 200、`GET /api/iron-purge/status` 200）。
- 版本核对：`status.version`、`status.selftest.version`、报告头部均为 **`0.3.0-fp.13`**（与前两次实际为 `0.3.0-fp.4` 的提交不同；这两次过程记录见 `DEVICE-RUN-REPORT-fp.13-intake.md` 第 1~6 节）。

## 1. 设备与宿主记录

| 字段 | 记录 |
|---|---|
| 设备型号 | **iPhone 15**（用户报告） |
| iOS 版本 | **27.3**（用户报告原文“ios27.3”） |
| Fish Pocket 版本（设置/关于） | **1.2.6**（用户报告；插件 `selftest.tested.pocket` 是声明矩阵 `["1.2.7","1.2.8"]`，本机 1.2.6 上 selftest 仍 6/6 通过） |
| 宿主 DSH 版本 | 报告暴露的 `selftest.tested.dsh` = `["0.2.2-rc.5"]`（声明矩阵/测试值）；**实际宿主版本字符串未在报告中单独暴露**，如需精确值请在设备上另行查看 |
| 宿主 Cordis 版本 | 待回填（报告未暴露实际字符串；selftest 6 个 seam 检查全部通过） |
| 运行平台 | `ios / nodemobile / inProcess=true / processPlatform=ios`；内置 Node **24.24.0**；hints `process.platform=ios`、`polywasm`、`DSH_IOS_DATA` |
| 安装路径 / 日期 | 插件目录 `/home/dsh/.plugins/dsh-iron-purge-fish-pocket`（`package.json` 已是 `0.3.0-fp.13`，API 同版本）；数据目录 `/home/dsh/.ios/iron-purge`；安装日期 2026-12-31（重装 fp.13 成功后） |
| 被测包哈希是否核对 | 用户确认文件正确；本记录对应包哈希 `11083301…f486`（与运行版本 `0.3.0-fp.13` 一致） |

## 2. 插件实际加载状态（取自报告 (2) 的 selftest / status）

| 字段 | 期望/说明 | 实际记录 |
|---|---|---|
| `status.version` / `selftest.version` | `0.3.0-fp.13` | **`0.3.0-fp.13`（一致）** |
| `state.active` | true | **true**（`enabled=true`、`hostDisabled=false`、`lastError=""`） |
| `state.degraded` | false | **false** |
| `selftest.ok` | true | **true**（HTTP 200；`failed=[]`、`reasons=[]`） |
| `selftest.tested.dsh` / `pocket` | 声明矩阵/测试值 | `dsh:["0.2.2-rc.5"]`；`pocket:["1.2.7","1.2.8"]` |
| `selftest.checks`（6 个 seam） | 全部通过 | **6/6 ok**：`ctx.on`（critical）、`ctx.effect`（critical）、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`（critical）、`connection.fetch.register`；全部 `ok:true` |
| HTTP 路由 | 13 条（含 selftest） | **13 条**：`status`、`toggle`、`settings`、`prompt`、`selftest`、`variant`、`custom-skills`、`custom-skills/import`、`custom-skills/enable`、`knowledge`、`custom-skills/remove`、`custom-skills/clear`、`skills` |
| 设置项 | 25 键；9 个新增默认关闭/中性 | **25 键**；`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`；其余旧键为默认值（`mode:"auto"`、`autoRetry:true`、`retryMax:3`、`autoContinue:false` 等） |
| 技能库 | `version=2`；`total=53, available=52` | `version:2`、`total:53`、`available:52`（随包技能目录条目 53、可用文件 52；仓库技能文档统计 52 篇——为包内既有目录计数行为，报告建议中亦标注“1 项不可用”，非旧版残留；如需可单独调 `/skills` 查明细） |
| 常规对话一轮 | 无报错、流式输出正常 | 用户报告 **“现在是13的版本了，真机测试成功”**（此前在 fp.4 运行环境报告正常对话无报错、流式正常；fp.13 下未单独附逐字记录，按用户报告记为使用正常） |
| `toggle.json` / `status.json` | 可选 | `persisted=false`、`disk.exists=false`（默认启用，`toggle.json` 尚未落盘）；`status.json` 由报告中的磁盘快照确认存在（旧轮）；本轮未另附 `smoke-host --home` |
| 其他观测 | 遥测、promptStats、能力边界 | 响应体 `telemetry.counters`: `requests=11, maskApplied=11`，其余 8 项为 0（注：报告第 4.4 节表格文字写 `4/4`，与响应体不一致，以响应体 JSON 为准）；`promptStats`: `variant=base, requested=base, fallback=false, chars=524, approxTokens=475, budgetChars=2000, withinBudget=true`；`customSkills: {total:0, enabled:0, chars:0}`；`capabilities: {canSpawn:false, hasWebAssembly:true}` |

**基础验证结论：通过（基础验证，非逐项 A–G 验收）**。依据：真机实际加载 `0.3.0-fp.13`；`selftest` 200 且 `ok:true`、`degraded:false`、`failed:[]`、6/6 seam 检查通过；`status` 200、`state.active:true`、`state.degraded:false`；13 条路由、25 个设置键（9 个新键均为默认关闭/中性）；用户报告真机测试成功。已登记 `release/baselines/fp.13.json`（保留 `fp.11.json` 不覆盖）。

**尚未验证（不属于本次基础验证，明确保留）**：
- 实际宿主 DSH/Cordis 版本字符串（仅有声明矩阵/测试值；`tested.pocket` 为 1.2.7/1.2.8，而用户设备实际 Fish Pocket 为 1.2.6，本机 selftest 通过）。
- opt-in 开关逐项行为（`streamingProbe`、`driftCleanup`、`preheat`、`reanchor`、`customSkills`、`knowledgeCards`、`skillLibraryChars>0`、自定义技能/知识卡等）。
- 回退/卸载、宿主禁用再启用、落盘开关（`toggle.json`）、长会话/内存/首 token 延迟等逐项检查（`DEVICE-CHECKLIST.md` D 节）。
- 模型侧 A/B（`ab-score` 当前 `no-results`，`skillLibraryChars` 默认保持 0）。

## 3. 失败过程回顾（不影响本次结论）

- 首次（约 11:55–11:58Z）与第二次（约 14:48Z 复核）提交的报告实际运行的都是旧版 `0.3.0-fp.4`（53/53 技能、5 条路由、16 个旧设置键、`selftest` 404；设备上未发现 fp.13 副本、配置 link 指向旧目录、另有 fp.2 残留）→ 当时未登记 fp.13 基线，审核与重装步骤见 `DEVICE-RUN-REPORT-fp.13-intake.md`。
- 按建议重装后，第三次 (2) 版报告确认运行版本为 `0.3.0-fp.13`，即本次记录。该过程也说明：旧插件目录/旧 link 未清理时，插件管理器会继续加载旧版本；后续升级应先卸载旧插件并删除旧目录，再安装新版本并重启引擎。

## 4. 日常使用观察阶段（记录真实问题，不主动扩展）

进入日常使用后按需记录以下最小信息即可（有异常才填）：

| 日期 | 使用场景（普通对话/长输出/中断/继续/切换变体/禁用再启用/其它） | 现象（可复现步骤、报错、截图） | 当时状态（status/selftest/是否可恢复） | 处理 |
|---|---|---|---|---|
| 待填 | | | | |

观察原则：
- 默认设置下日常使用；**不为了“测试”而主动打开** `streamingProbe`、`driftCleanup`、`preheat`、`reanchor`、`customSkills`、`knowledgeCards`、`skillLibraryChars>0` 等 opt-in 项；如因实际需要开启，记录开启项与效果。
- 只有**真机/日常使用中真实出现且可复现的问题**才进入修复评估；不要因可选功能的改进想法启动 fp.14。
- 如需调用模型质量的 A/B（`skillLibraryChars` 0 vs 4000/8000），另行用 `ab-score.mjs` 评估，不作为本次基础验证的一部分。

## 5. 何时才考虑 fp.14

满足以下任一条件再启动新版本开发（否则保持 `0.3.0-fp.13` 不变）：
1. fp.13 日常使用中出现**真实可复现的缺陷**（崩溃、插件不加载、`selftest.ok=false`、`degraded=true`、拒答/流式/恢复行为异常等），且定位到需要改插件代码或默认值；
2. 宿主 Fish Pocket/DSH 升级导致兼容性破坏，需要适配；
3. 经真机验证的明确需求（含 A/B 证明默认值需调整）。

启动 fp.14 时必须遵循 `DEVICE-BASELINE.md`：递增版本、走发布流程（`pack-release --official` 一次）、真机复验；历史归档（fp.4~fp.13）不可变。
