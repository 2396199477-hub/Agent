# fp.13 真机反馈审核记录（2026-12-31）— 报告实际被测版本为 fp.4，非 fp.13

- 记录时间：2026-12-31（Asia/Shanghai）
- 来源：用户报告的真机使用情况 + 用户提供的两份 HTTP 自检报告（`iron-purge-http-selftest-report.md` 与同名 `.docx`，位于用户 Downloads；两份内容一致：`.docx` 中同样含 `0.3.0-fp.4`、`53/53`、`selftest 404`，不含 `fp.13`）
- 结论（前两次提交，2026-12-31 首份与 22:48 复核的 `(1)` 版）：**不能作为 fp.13 的真机验证证据**——报告显示当时真正在运行的插件是 `0.3.0-fp.4`（预基线旧版），不是 `0.3.0-fp.13`；当时未创建 fp.13 基线。**后续第三次提交的 `(2)` 版报告已确认为 `0.3.0-fp.13` 并通过基础验证**（2026-12-31 23:35 +08 采集）→ 已登记 `release/baselines/fp.13.json`（`device-basic-fp.13`），详见本文件**第 7 节**与 `docs/DEVICE-VERIFY-fp.13.md`。

## 1. 用户报告的环境与体验

| 项 | 用户报告 |
|---|---|
| 设备型号 | iPhone 15 |
| 系统版本 | iOS 27.3（用户原文“ios27.3”，按 iOS 版本记为 27.3） |
| Fish Pocket 版本 | 1.2.6 |
| 操作 | “第一步都有那两个文件”（解压包内层同时有 `package.json` 与 `cordis.patch.yml`） |
| 使用体验 | **正常对话无报错，流式正常，真机测试正常** |
| 附带的 HTTP 自检报告 | `iron-purge-http-selftest-report.md` / `.docx` |

## 2. 自检报告实际内容（逐项读取）

| 字段/请求 | 报告中实际值 | 与 fp.13 的期望是否一致 |
|---|---|---|
| 被测插件版本（报告头部 + `status.version` + `status.text`） | **`0.3.0-fp.4`**（fish-pocket 版） | **不一致**：fp.13 应为 `0.3.0-fp.13` |
| 插件入口 | `/home/dsh/.plugins/dsh-iron-purge-fish-pocket/index.mjs` | —（旧安装布局；fp.13 安装路径以真机为准） |
| 数据目录 / 开关文件 | `/home/dsh/.ios/iron-purge` / `toggle.json`（`disk.exists=false`，尚未落盘） | — |
| `GET /api/iron-purge/selftest` | **404 `not found`**（报告核对旧 `index.mjs` 仅注册 5 条路由，无 selftest） | **不一致**：fp.13 注册 selftest 路由，应返回 200 JSON（`ok:true`、6 个 seam checks） |
| `GET /api/iron-purge/status` | 200，`ok:true`；`state.enabled=true`、`active=true`、`persisted=false`、`lastError=""`、`hostDisabled=false` | 请求成功；但版本/字段集合属于 fp.4 |
| 平台信息 | `platform.id=ios`、`runtime=nodemobile`、`inProcess=true`、`node=24.24.0`、hints `process.platform=ios/polywasm/DSH_IOS_DATA`；`canSpawn=false`、`hasWebAssembly=true` | 环境信息可参考；但来自 fp.4 进程 |
| 技能库 | `skills.version=2`、`total=53`、`available=53` | **不一致**：fp.13 为 52 篇技能（reverse 8 / crack 8 / pentest 13 / redteam 23） |
| HTTP 路由 | 5 条：`status`、`toggle`、`settings`、`prompt`、`skills` | **不一致**：fp.13 为 16 个处理点 / 13 条路径（含 `selftest`、`variant`、`custom-skills`、`knowledge` 等） |
| 设置项 | 16 个旧键（`mode=auto`、`cloudReviewException/cloudShield/cloudMask=true`、`autoRetry=true/retryMax=3`、`refusalSeed/refusalDecompose=true`、`capabilityProtocol/skillLibrary=true`、`autoContinue=false/continueMax=3/continueText=继续`、`injectPosition=head`、`operatorPrompt=true`、`postPrompt=""`） | **不一致**：fp.13 为 25 键（另有 `promptVariant`、`streamingProbe`、`probeChars`、`driftCleanup`、`preheat`、`reanchor`、`customSkills`、`knowledgeCards`、`skillLibraryChars`） |
| `selftest` 的 `ok` / `tested.dsh` / `cordis` | **无**（路由 404，报告没有 selftest 输出） | 无法确认 fp.13 的 seam 探测与宿主版本 |

> 报告日期为 2026-12-31（11:55–11:58 UTC），明显早于本次 fp.13 安装；内容与 fp.4 基线特征（53 技能、5 路由、16 设置键、无 selftest、无 degraded 字段）完全吻合，而与 fp.13（52 技能、13 路由、25 设置键、含 selftest）逐项不符。

## 3. 可以确认与不能确认的事

**可以确认（基于用户报告与旧版报告）**
- 设备环境：iPhone 15、iOS 27.3、Fish Pocket **1.2.6**、iOS `nodemobile`、内置 Node 24.24.0（平台信息来自旧版 `status` 响应）。
- 在该设备上，**`0.3.0-fp.4`** 旧版插件能加载并处于 `active=true`；用户反馈正常对话无报错、流式正常。
- 解压目录里 `package.json` 与 `cordis.patch.yml` 两个文件都在。

**不能确认（fp.13 仍待验证）**
- fp.13 是否已成功安装并被宿主加载（`status.version` 是否为 `0.3.0-fp.13`）；
- fp.13 的 `selftest.ok`、`tested.dsh`/`cordis`、6 个 seam 的检查结果、`state.degraded`；
- fp.13 实际运行下的正常对话/流式表现（用户描述“正常对话无报错，流式正常”发生在报告对应的 fp.4 构建上）；
- 宿主 DSH / Cordis 具体版本字符串（旧报告没有 selftest；`status` 也未给出 DSH 版本）；
- Fish Pocket 1.2.6 是否在 fp.13 声明矩阵（`combat.mjs` 的 `TESTED_POCKET` 为 1.2.7/1.2.8）之外仍完全兼容 fp.13——需在 fp.13 下复核。

## 4. 请重新确认的步骤（建议顺序）

1. 在插件管理器确认/卸载旧版，删除旧的外层解压目录（含旧的 fp.4/其它版本），重新解压本次提供的 **`dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip`**（308,543 字节；SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`），选内层 `dsh-iron-purge-fish-pocket` 安装→启用→重启引擎。
2. 用同一方式再请求 `GET /api/iron-purge/status`，检查三项：
   - `status.version` **必须是 `0.3.0-fp.13`**；
   - `status.surface.routes` 应包含 `/api/iron-purge/selftest`（共 13 条路径，至少不止旧版 5 条）；
   - `status.settings` 应包含 `promptVariant:"base"`、`skillLibraryChars:0`、`streamingProbe:false` 等新键；`status.skills.total` 应为 **52**。
3. 再请求 `GET /api/iron-purge/selftest`，期望 `200` + `{ok:true, checks:{…}, tested:{dsh:"…", cordis:"…"}}`（6 个 seam）。
4. 把新的 `status` 与 `selftest` 响应填入 `docs/DEVICE-VERIFY-fp.13.md` 第 3 节；若 `status.version` 仍是 `0.3.0-fp.4`，说明运行的是旧安装（旧插件目录未移除/选中了旧目录），请保留当前 `status` 输出并告诉我，我按实际现象继续定位。
5. 通过后我将在 `release/baselines/` 新增 `fp.13.json`（保留 `fp.11.json` 不覆盖），再进入日常使用观察。

## 5. 当前版本与基线状态（未变）

- 仓库版本仍 `0.3.0-fp.13`；fp.13 zip 308,543 字节 / `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`；`release/SHA256SUMS` 自身 sha256 `5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c`。
- `release/baselines/` 仅 `fp.11.json`（`device-smoke-fp.11`，用户报告 overall smoke，逐项待回填）；**未新增 fp.13 基线**；未升级 fp.14；未改运行期代码、默认设置、测试或归档。
- 相关：`docs/DEVICE-VERIFY-fp.13.md`（已补入本次设备与旧版报告观察，fp.13 字段仍待回填）、`docs/DEVICE-RUN-REPORT-fp.11.md`、`release/baselines/fp.11.json`。

---

## 6. 第二次提交复核（2026-12-31 22:48 +08）：仍为 fp.4，且设备上未发现 fp.13 插件副本

- 用户再次提交 `iron-purge-http-selftest-report(1).md` 与 `.docx`（两份内容一致：`.docx` 同样包含 `0.3.0-fp.4`、第 9 节“版本核验”、`0.3.0-fp.2` 残留与“未发现”结论）。报告头部与第 9 节已明确写明：**实测加载运行的是旧版 `0.3.0-fp.4`，不是 `fp.13`；设备上也未发现 `fp.13` 插件副本**。
- 报告第 9 节复核证据（时间 2026-12-31T14:48:34Z ≈ 22:48 +08）：
  | 核验点 | 证据 | 结果 |
  |---|---|---|
  | 运行时状态 API | `GET /api/iron-purge/status`，`generatedAt: 2026-12-31T14:48:34.607Z` | `version: "0.3.0-fp.4"` |
  | 磁盘状态快照 | `/home/dsh/.ios/iron-purge/status.json`，`generatedAt: 2026-12-31T14:45:53.348Z` | `version: "0.3.0-fp.4"` |
  | 已加载插件目录 | `/home/dsh/.plugins/dsh-iron-purge-fish-pocket/package.json` | `"version": "0.3.0-fp.4"` |
  | 配置链接 | `/home/dsh/.dsh/profiles/web/package.json` 中 `dsh-iron-purge-fish-pocket` | `link:/home/dsh/.plugins/dsh-iron-purge-fish-pocket`（指向 fp.4 目录） |
  | 插件管理器日志 | 最近操作 `operation-KajHhv`、`operation-qms9e5`、`operation-UPSwwc` | 均链接同一 fp.4 目录，无版本切换记录 |
  | 旧版残留 | `/home/dsh/.plugins/dsh-iron-purge-fish-pocket 5/package.json` | `"version": "0.3.0-fp.2"`（未链接的旧解压目录） |
  | 设备内 fp.13 副本 | `find /home/dsh -iname "*fp.13*"`；`grep -rl "fp.13" /home/dsh/.plugins /home/dsh/.dsh` | **未发现**插件文件（仅会话缓存命中本次提问文本） |
- **根因判读**：设备上的实际加载链路是 `配置 link → /home/dsh/.plugins/dsh-iron-purge-fish-pocket（fp.4）→ package.json fp.4 → API fp.4`，四处一致；**fp.13 包从未在设备的 `/home/dsh` 下落地或被插件管理器安装**（可能只下载到了电脑，或解压/安装时选到的仍是旧目录/旧包）。因此第二次提交仍然**不构成 fp.13 真机验证证据**，不新增 `fp.13.json` 基线。
- **针对根因的重装步骤**：
  1. 把 **fp.13 zip 实际传到真机**（本会话提供的文件卡片下载到设备，或通过「文件」/AirDrop/分享到设备），确认设备上存在 `iron-purge-fish-pocket-0.3.0-fp.13.zip`（308,543 字节；SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`）；解压后外层是 `iron-purge-fish-pocket-0.3.0-fp.13/`，**内层** `dsh-iron-purge-fish-pocket/` 下的 `package.json` 应可读到 `"version": "0.3.0-fp.13"`（安装前先在文件里核对这一行）。
  2. 在 Fish Pocket 插件管理器里**移除/卸载当前的 `dsh-iron-purge-fish-pocket`**（它 link 到 `.plugins/dsh-iron-purge-fish-pocket`，里面是 fp.4）；删除 `.plugins/dsh-iron-purge-fish-pocket`、`.plugins/dsh-iron-purge-fish-pocket 5`（fp.2 残留）等旧解压目录，避免再次误选。
  3. 用插件管理器的「从本地文件夹安装」，明确选中新解压出的 **`iron-purge-fish-pocket-0.3.0-fp.13/dsh-iron-purge-fish-pocket`**，启用并等引擎重启；确认配置中的 link 指向新目录，而不再是旧的 `.plugins/dsh-iron-purge-fish-pocket`。
  4. 重新请求：`GET /api/iron-purge/status` 必须显示 `version: "0.3.0-fp.13"`、`skills.total: 52`、`surface.routes` 含 `selftest`（13 条路径）、`settings` 含 `promptVariant:"base"`/`skillLibraryChars:0`/`streamingProbe:false` 等（25 键）；再 `GET /api/iron-purge/selftest` 应返回 **200** 且 `ok:true`、`tested.dsh`/`cordis` 有值。把新的两份响应发来即可登记 fp.13 基线。
  5. 若插件管理器安装失败或仍显示旧链接：保留安装报错/界面截图与 `profiles/web/package.json` 的 `dsh-iron-purge-fish-pocket` 那一段，我再按实际现象定位；不要删除用户数据目录 `/home/dsh/.ios/iron-purge`（可保留）。

---

## 7. 第三次提交 `(2)` 版报告：确认 fp.13 真机基础验证通过（2026-12-31 23:35 +08）

- 用户提交 `iron-purge-http-selftest-report(2).md` 与 `.docx`（两份内容一致：`.docx` 同样含 `0.3.0-fp.13`、`ctx.on`…`connection.fetch.register` 6 项 checks、selftest/variant/custom-skills/knowledge 路由，且不含 `0.3.0-fp.4`），并报告“现在是13的版本了，真机测试成功”。按第 6 节步骤重装（先清理旧插件/旧目录再安装 fp.13 内层文件夹）后，设备实际加载版本已变为 `0.3.0-fp.13`。
- **采集时刻**：selftest `2026-12-31T15:35:18.874Z`、status `2026-12-31T15:35:18.878Z`（23:35:18 +08）；请求均带有效鉴权，HTTP **200**。

| 项 | 实测值 |
|---|---|
| 被测插件版本（报告头部、`status.version`、`selftest.version`） | **`0.3.0-fp.13`**（一致） |
| `GET /api/iron-purge/selftest` | **200**，`ok:true`，`degraded:false`，`failed:[]`，`reasons:[]`；6 项 checks 全部 `ok:true`：`ctx.on`（critical）、`ctx.effect`（critical）、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`（critical）、`connection.fetch.register` |
| `selftest.tested` | `dsh: ["0.2.2-rc.5"]`、`pocket: ["1.2.7","1.2.8"]`（声明矩阵/测试值；用户实际 Fish Pocket 为 1.2.6，本机 selftest 通过；实际宿主 DSH/Cordis 版本字符串未在报告单独暴露） |
| `GET /api/iron-purge/status` | **200**；`version:"0.3.0-fp.13"`；`state`: `enabled:true`、`active:true`、`persisted:false`、`hostDisabled:false`、`degraded:false`、`lastError:""`；`disk.exists:false`（`toggle.json` 未落盘） |
| 平台 | `ios / nodemobile / inProcess=true / processPlatform=ios`，Node `24.24.0`，hints `process.platform=ios`、`polywasm`、`DSH_IOS_DATA` |
| 路由 | **13 条**：status、toggle、settings、prompt、selftest、variant、custom-skills、custom-skills/import、custom-skills/enable、knowledge、custom-skills/remove、custom-skills/clear、skills |
| 设置 | **25 键**，9 个新增键为默认关闭/中性：`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`；其余旧键为默认值（`mode:"auto"`、`autoRetry:true/retryMax:3`、`autoContinue:false` 等） |
| 技能库 | `version:2`、`total:53`、`available:52`（随包技能目录条目 53、可用 52；为包内既有计数行为；仓库统计 52 篇技能文档） |
| 遥测 / 段长 / 能力 | 响应体 `telemetry.counters`: `requests=11, maskApplied=11`，其余 8 项为 0（报告第 4.4 节表格文字写 `4/4`，与响应体不一致，以 JSON 为准）；`promptStats`: variant/requested=`base`、fallback=false、chars=524、approxTokens=475、budgetChars=2000、withinBudget=true；`customSkills` 全 0；`canSpawn:false`、`hasWebAssembly:true` |

- **设备环境（用户报告）**：iPhone 15、iOS 27.3、Fish Pocket 1.2.6（依据用户此前消息与本次确认；报告中的 `tested.pocket` 为声明矩阵 [1.2.7, 1.2.8]，并非从 status 读出的实际 pocket 版本）。
- **结论**：**fp.13 真机基础验证通过**（实际加载 `0.3.0-fp.13`、selftest 6/6、未降级、status active、13 路由、25 设置键、默认值未被改动；用户报告真机测试成功）。已登记 `release/baselines/fp.13.json`（`device-basic-fp.13`，`device/pluginLoadState/observations/pendingBackfill` 完整记录），保留 `release/baselines/fp.11.json` 为历史基线。
- **仍未验证**：实际宿主 DSH/Cordis 版本字符串（仅声明矩阵/测试值）、opt-in 开关逐项、自定义技能/知识卡、回退/卸载与宿主禁用再启用、模型侧 A/B、长会话/内存/延迟；fp.13 下用户仅总体报告“真机测试成功”，未单独附逐句对话/流式记录（此前的“正常对话无报错，流式正常”是 fp.4 环境下）。进入日常使用观察阶段，仅真实可复现问题才考虑 fp.14。
