# fp.15 真机基础验证记录（已通过基础验证）

- 状态：**fp.15 真机基础验证通过**（证据采集 `2027-01-01T05:59:50Z` = **2027-01-01 13:59:50 +08**）；当前基线 **`release/baselines/fp.15.json`**（`device-basic-fp.15`，`status: user-reported-basic-verification-pass`）；`fp.14.json`（`device-basic-fp.14`）保留为历史已验证基线。
- 被测包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`（**314,958 字节**；SHA-256 `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`）。
- 证据：用户提供 `iron-purge-http-selftest-report(4).md` / `.docx`（两份内容一致：标题 `IronPurge HTTP 自检报告（0.3.0-fp.15）`、6 项 checks、13 路由、`skills 52/52`、`diagnosis` 5 条、`compat` 矩阵、不含 `0.3.0-fp.14` 版本串）；用户报告 **“15已通过真机测试”**。
- 版本核对：报告标题、`status.version`、`selftest.version` 均为 **`0.3.0-fp.15`**，与发布的 fp.15 zip 一致。

## 1. 设备与宿主

| 字段 | 记录 |
|---|---|
| 设备 | iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6（沿用用户此前报告；报告 `(4)` 未重复设备型号） |
| 平台 | `ios / nodemobile`、`inProcess=true`、内置 Node **24.24.0** |
| 声明/实测矩阵 | `selftest.tested.dsh=["0.2.2-rc.5"]`；`tested.pocket=["1.2.6","1.2.7","1.2.8"]`（**1.2.6 为真机已验证，1.2.7/1.2.8 为声明**） |
| 宿主实际版本 | **未暴露** → `compat.overall="unknown"`、`dsh.observed=null`、`pocket.observed=null`（设计如此，以 6 seam 为准）；实际 DSH/Cordis 版本字符串仍待回填 |
| 插件/数据目录 | `/home/dsh/.plugins/dsh-iron-purge-fish-pocket`；`/home/dsh/.ios/iron-purge` |

## 2. 实际加载状态（报告 `(4)`）

| 字段 | 实际记录 |
|---|---|
| `GET /api/iron-purge/selftest` | **200**；`ok:true`、`degraded:false`、`failed:[]`、`reasons:[]`；**6/6 checks**（`ctx.on`、`ctx.effect`、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`、`connection.fetch.register`；3 critical）；`version:"0.3.0-fp.15"`；`compat.overall:"unknown"`；`compat.matrix.pocket=["1.2.6","1.2.7","1.2.8"]`；`generatedAt:"2027-01-01T05:59:50.055Z"` |
| `GET /api/iron-purge/status` | **200**；`version:"0.3.0-fp.15"`；`enabled:true`、`active:true`、`hostDisabled:false`、`degraded:false`、`persisted:false`、`disk.exists:false`、`lastError:""`；`generatedAt:"2027-01-01T05:59:50.059Z"` |
| 路由 | **13 条**（status、toggle、settings、prompt、selftest、variant、custom-skills、custom-skills/import、custom-skills/enable、knowledge、custom-skills/remove、custom-skills/clear、skills） |
| 设置 | **25 键**均为默认关闭/中性（`mode:"auto"`、`promptVariant:"base"`、`skillLibraryChars:0`、`probeChars:192`、`streamingProbe:false`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`autoContinue:false` 等）；默认值未被改动 |
| 技能库 | **`version:2, total:52, available:52`**（`技能库: 52/52 v2`；fp.14 的 G1 修复继续保持） |
| **G4 `compat`** | `selftest.compat` 与 `status.compat` 均存在：`overall:"unknown"`、`dsh/pocket` 的 `observed:null`、`status:"unknown"`、`declared` 矩阵正确、中文 `message` 提示“以 selftest 6 seam 为准” |
| **G5 `diagnosis`** | **5 条，全部 `info`**：`SELFTEST_OK`（自检 6/6 通过，未降级）、`TOGGLE_DEFAULT`（默认启用、toggle.json 未落盘）、`SKILLS_OK`（52/52 可用 v2）、`COMPAT_UNKNOWN`（实测矩阵说明）、`HEALTHY`（未发现异常）；无 error/warn |
| `text` 中文状态 | 含 `自检摘要: 通过 · 降级=false · seam 6/6`、`设置摘要: 变体=base · 技能预算=0 · 流式早停=关 · 自动续写=关 · 自定义技能=关 · 知识卡=关`、`兼容性: 实测矩阵 DSH 0.2.2-rc.5 · Fish Pocket 1.2.6 / 1.2.7 / 1.2.8 · 实际宿主版本=未暴露（以 selftest seam 结果为准）`、`诊断:` 及 5 条中文诊断/建议 |
| 遥测 / 段长 / 能力 / 自定义技能 | `telemetry.counters`: `requests=1, maskApplied=1`，其余 8 项 0，`lastEvents` 2 条；`promptStats`: base/chars 524/approxTokens 475/budgetChars 2000/withinBudget true；`customSkills`: 0/0/0；`capabilities`: canSpawn=false、hasWebAssembly=true |
| 使用 | 用户报告“15已通过真机测试”；本次报告为 HTTP selftest/status 采集（未附逐句对话/流式） |

**结论：fp.15 真机基础验证通过（基础验证，非逐项 A–G 验收）**。`status.version/selftest.version=0.3.0-fp.15`、selftest 200/6 项/`degraded:false`、status active、13 路由、25 设置键默认、`skills 52/52`、`compat` 矩阵与 `diagnosis` 5 条 info 文本均按设计输出；已登记 `release/baselines/fp.15.json`，`fp.14.json` 保留历史。

## 3. G4 / G5 / G6 的真机覆盖边界

- **G4**：真机确认 `compat` 输出、矩阵 `1.2.6/1.2.7/1.2.8` 与 `unknown` 语义（宿主实际版本未暴露）；1.2.6 之外真实版本（1.2.5/1.2.9/1.3.x）行为未验证。
- **G5**：真机确认 `diagnosis` 5 条全部 info、`text` 四段中文摘要/诊断正常、无 error/warn；原生 App 对 `diagnosis` 的图形呈现未验证。**观察**：报告 `(4)` 中 `TOGGLE_DEFAULT.action` 与 `text` 显示 `如需⟦P135⟧开关`（源码文案为“如需持久化开关”）；疑似报告采集链路对文本做了占位遮盖，不影响诊断结构与本机输出测试，采集方式待确认。
- **G6**：`install-audit.mjs` 是 dev-only 工具，本次 HTTP 报告未执行；模拟布局的 4 例测试覆盖安装/升级残留/版本不符/损坏/悬空链接/歧义/用法错误；真机直接运行与真实插件管理器失败回滚未验证。
- **G2**：真机仍为默认状态（`persisted:false`、`toggle.json` 未落盘、无错误），真机写入→重启恢复/损坏回退/只读回滚未执行（模拟 p14 覆盖）；**G3**：本次 HTTP 瞬时快照不能证明长期内存曲线（模拟 p15/soak 覆盖结构上限与释放，真机多日观察仍待）。

## 4. 仍未验证 / 待回填

1. 实际宿主 DSH/Cordis 与 Fish Pocket 版本字符串（`compat` 目前 `unknown` 的原因）。
2. G4 其他 Fishe Pocket 真实版本行为；G2 真机写/重启/损坏回退；G3 真机长时真实 RSS/Jetsam 与多日会话。
3. G5 原生 UI 渲染与 `⟦P135⟧` 占位符采集链路；G6 真机运行 install-audit / 插件管理器失败回滚。
4. opt-in 开关逐项（`streamingProbe`、`driftCleanup`、`preheat`、`reanchor`、`customSkills`、`knowledgeCards`、`skillLibraryChars>0` 等）、自定义技能/知识卡、回退/卸载、宿主禁用再启用（`DEVICE-CHECKLIST.md` D 节）。
5. 模型侧 A/B（`ab-score` 当前 `no-results`，`skillLibraryChars` 默认保持 0）；fp.15 下逐句对话/流式记录（用户总体报告通过）。

## 5. 后续

进入日常使用观察阶段：默认设置使用，不主动开 opt-in；记录异常场景与 `status.diagnosis`/`selftest`；仅真实可复现问题（或宿主升级兼容/真机验证需求）才考虑 fp.16；历史归档 fp.4~fp.15 不可变。

## 6. 关联记录

基线：`release/baselines/fp.15.json`（当前）、`fp.14.json`、`fp.13.json`、`fp.11.json`（历史）。文档：`DEVICE-BASELINE.md`、`TASK-G4-COMPATIBILITY.md`、`TASK-G5-STATUS-DIAGNOSTICS.md`、`TASK-G6-INSTALL-AUDIT.md`、`CUMULATIVE-REVIEW-fp.15.md`（第 7 节真机补记）、`DEVICE-VERIFY-fp.14.md`、`TEST-EVIDENCE.md`。
