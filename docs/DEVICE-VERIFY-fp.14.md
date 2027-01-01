# fp.14 真机基础验证记录（已通过基础验证）

- 状态：**fp.14 真机基础验证通过**（2027-01-01 00:43:51 +08 采集；报告日期 2027-01-01）；登记基线 **`release/baselines/fp.14.json`**（`device-basic-fp.14`，`status: user-reported-basic-verification-pass`）；保留 `fp.13.json`（`device-basic-fp.13`）为历史已验证基线。
- 被测包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.14.zip`（310,262 字节；SHA-256 `4717e74bc9045b1c52e63913a063d028724763c7c8e7afcae3dec0601fd11e7c`）。
- 证据文件：用户提供的 `iron-purge-http-selftest-report(3).md` 与 `.docx`（两份内容一致：标题 `IronPurge HTTP 自检报告（0.3.0-fp.14）`；采集时刻 `2026-12-31T16:43:51Z` = 2027-01-01 00:43:51 +08；`GET /api/iron-purge/selftest` 200、`GET /api/iron-purge/status` 200；不含 `0.3.0-fp.13` 版本串）；用户报告 **“14版本真机测试正常”**。
- 版本核对：报告头部、`status.version`、`selftest.version` 均为 **`0.3.0-fp.14`**（一致）。

## 1. 设备与宿主记录

| 字段 | 记录 |
|---|---|
| 设备型号 | **iPhone 15**（用户报告） |
| iOS 版本 | **27.3**（用户报告原文“ios27.3”） |
| Fish Pocket 版本（设置/关于） | **1.2.6**（用户报告；插件 `selftest.tested.pocket` 是声明矩阵 `["1.2.7","1.2.8"]`，本机 1.2.6 上 selftest 仍 6/6 通过） |
| 宿主 DSH 版本 | 报告暴露的 `selftest.tested.dsh` = `["0.2.2-rc.5"]`（声明矩阵/测试值）；**实际宿主版本字符串未在报告中单独暴露，待回填** |
| 宿主 Cordis 版本 | 待回填（报告未暴露实际字符串；selftest 6 个 seam 检查全部通过） |
| 运行平台 | `ios / nodemobile / inProcess=true / processPlatform=ios`；内置 Node **24.24.0**；hints `process.platform=ios`、`polywasm`、`DSH_IOS_DATA` |
| 插件/数据目录 | `/home/dsh/.plugins/dsh-iron-purge-fish-pocket`（`package.json` 与 API 同版本）；数据目录 `/home/dsh/.ios/iron-purge` |
| 被测包哈希 | fp.14 zip 310,262 字节 / `4717e74b…1e7c`（与运行版本 `0.3.0-fp.14` 一致） |

## 2. 插件实际加载状态（取自报告 (3) 的 selftest / status）

| 字段 | 期望/说明 | 实际记录 |
|---|---|---|
| `status.version` / `selftest.version` | `0.3.0-fp.14` | **`0.3.0-fp.14`（一致）** |
| `state.active` | true | **true**（`enabled=true`、`hostDisabled=false`、`lastError=""`） |
| `state.degraded` | false | **false** |
| `selftest.ok` | true | **true**（HTTP 200；`failed=[]`、`reasons=[]`） |
| `selftest.tested.dsh` / `pocket` | 声明矩阵/测试值 | `dsh:["0.2.2-rc.5"]`；`pocket:["1.2.7","1.2.8"]` |
| `selftest.checks`（6 个 seam） | 全部通过 | **6/6 ok**：`ctx.on`（critical）、`ctx.effect`（critical）、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`（critical）、`connection.fetch.register` |
| HTTP 路由 | 13 条（含 selftest） | **13 条**：`status`、`toggle`、`settings`、`prompt`、`selftest`、`variant`、`custom-skills`、`custom-skills/import`、`custom-skills/enable`、`knowledge`、`custom-skills/remove`、`custom-skills/clear`、`skills` |
| 设置项 | 25 键；9 个新增默认关闭/中性 | **25 键**，默认值未被改动：`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`；其余旧键为默认（`mode:"auto"`、`autoRetry:true/retryMax:3`、`autoContinue:false` 等） |
| 技能库（G1 修复验证） | `version=2`；`total=52, available=52` | **`version:2, total:52, available:52`（全量可用；fp.13 时为 53/52，失效目录项 `offensive-sqli` 删除后真机确认修复生效）** |
| 对话/使用 | 正常 | 用户报告 **“14版本真机测试正常”**（本次报告为 HTTP 自检采集，未附逐句对话/流式记录） |
| `toggle.json` / `status.json` | — | `persisted=false`、`disk.exists=false`（默认启用，`toggle.json` 尚未落盘）；`state.enabled=true`、`active=true` |
| 遥测 / 段长 / 能力 / 自定义技能 | — | 响应体 `telemetry.counters`: `requests=1, maskApplied=1`，其余 8 项为 0，`lastEvents` 2 条（requests/maskApplied，`mode:"none"`）；`promptStats`: `variant=base, requested=base, fallback=false, chars=524, approxTokens=475, budgetChars=2000, withinBudget=true`；`customSkills: {total:0, enabled:0, chars:0}`；`capabilities: {canSpawn:false, hasWebAssembly:true}` |

**基础验证结论：通过（基础验证，非逐项 A–G 验收）**。依据：真机实际加载 `0.3.0-fp.14`；`selftest` 200、`ok:true`、`degraded:false`、`failed:[]`、6/6 通过；`status` 200、`active:true`、`degraded:false`；13 条路由、25 个设置键（9 个新键保持默认关闭/中性）；**技能库 `52/52` 全量可用（G1 修复真机生效）**；用户报告真机测试正常。已登记 `release/baselines/fp.14.json`（`device-basic-fp.14`），`fp.13.json` 保留为历史基线。

## 3. G1 / G2 / G3 在本次真机验证中的覆盖边界

- **G1（技能目录一致性）**：**已在真机确认**——`skills:{version:2,total:52,available:52}`，不再出现 fp.13 的 `total 53/available 52`；日志/状态显示 `技能库: 52/52 v2`。
- **G2（设置持久化/重启/异常回退）**：本次真机只观测到**默认状态**（25 键默认、`toggle.json` 未落盘、无错误）；真机上的“写入→重启恢复”“损坏文件回退与恢复”“只读/写失败回滚”**未在本次报告中执行**，由模拟测试 `test/p14-g2-persistence.test.mjs`（5 例）覆盖；可在日常使用中通过 `/settings`、`/toggle` 实际操作后观察 `persisted/disk` 字段。
- **G3（长时间稳定性/内存/释放）**：本次 HTTP 快照仅反映瞬时计数（`requests=1`、`maskApplied=1`、事件 2 条），**不能证明长时间内存曲线**；G3 的结构上限与释放由 `p15`/`soak`（3000 次 `--expose-gc` 与 20000 次手跑）在模拟环境覆盖，真机多日观察仍待进行。

## 4. 仍未验证 / 待回填（明确保留）

1. 实际宿主 DSH / Cordis 版本字符串（报告仅有声明矩阵 `tested.dsh=["0.2.2-rc.5"]`、`tested.pocket=["1.2.7","1.2.8"]`；设备实际 Fish Pocket 为 1.2.6，selftest 在该设备通过）。
2. G2 真机行为：设置/toggle 写入后重启恢复、`toggle.json` 落盘（`persisted=true`）、损坏/只读回退（模拟已测）。
3. G3 真机长时间运行真实 RSS/内存曲线、Jetsam 行为与多日会话累积（模拟用 Node 堆+结构上限代理）。
4. opt-in 开关逐项（`streamingProbe`、`driftCleanup`、`preheat`、`reanchor`、`customSkills`、`knowledgeCards`、`skillLibraryChars>0` 等）、自定义技能/知识卡、回退/卸载、宿主禁用再启用——`DEVICE-CHECKLIST.md` D 节仍待逐项。
5. 模型侧 A/B（`ab-score` 当前 `no-results`，`skillLibraryChars` 默认保持 0）。
6. fp.14 下未附逐句对话/流式记录（用户总体报告“真机测试正常”）。

## 5. 日常使用观察阶段

- 默认设置下正常使用；不为了“测试”而主动打开 opt-in 开关；如因实际需要开启，记录开启项与效果。
- 有异常时记录：日期、场景（普通对话/长输出/中断/继续/切换变体/禁用再启用/其它）、现象与可复现步骤、当时 `status`/`selftest`、处理与是否恢复。
- 仅当出现**真实可复现的问题**（或宿主升级致兼容问题、经真机验证的明确需求）才考虑 fp.15；届时按 `DEVICE-BASELINE.md` 递增版本、走发布流程（`pack-release --official` 一次）并真机复验；历史归档 fp.4~fp.14 不可变。

## 6. 关联记录

- 基线：`release/baselines/fp.14.json`（当前）、`release/baselines/fp.13.json`（历史已验证）、`release/baselines/fp.11.json`（历史整体冒烟）。
- 文档：`DEVICE-BASELINE.md`、`TASK-G1-SKILL-CATALOG.md`、`TASK-G2-PERSISTENCE-RECOVERY.md`、`TASK-G3-LONG-RUN-STABILITY.md`、`CUMULATIVE-REVIEW-fp.14.md`、`DEVICE-VERIFY-fp.13.md`、`DEVICE-RUN-REPORT-fp.13-intake.md`、`TEST-EVIDENCE.md`。
