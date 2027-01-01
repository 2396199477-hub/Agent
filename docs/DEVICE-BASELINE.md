# 真机基线归档与版本管理规则 — 任务 E3 文档

- 文档版本：对应 `0.3.0-fp.13`（2026-12-31）
- 适用对象：Fish Pocket 真机基线记录、版本号与升级流程
- 机器可读基线：`release/baselines/fp.15.json`（**当前：`device-basic-fp.15`，基础验证通过，2027-01-01 13:59:50 +08 报告 `(4)`**）、`release/baselines/fp.14.json`（历史已验证：`device-basic-fp.14`）、`release/baselines/fp.13.json`（历史已验证：`device-basic-fp.13`）、`release/baselines/fp.11.json`（历史：`device-smoke-fp.11`，整体冒烟）
- 真机详细记录：`docs/DEVICE-VERIFY-fp.15.md`（fp.15 基础验证）、`docs/DEVICE-VERIFY-fp.14.md`（fp.14 基础验证）、`docs/DEVICE-VERIFY-fp.13.md`（fp.13 基础验证）、`docs/DEVICE-RUN-REPORT-fp.11.md`、`docs/DEVICE-RUN-REPORT-fp.13-intake.md`

### 1.0 当前基线：`device-basic-fp.15`（2027-01-01 13:59:50 +08 采集，基础验证通过）

| 项 | 值 |
|---|---|
| 基线 ID / 状态 | `device-basic-fp.15` / `user-reported-basic-verification-pass`（`release/baselines/fp.15.json`） |
| 被测包 | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`（314,958 字节；SHA-256 `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`） |
| 设备 | iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6（沿用用户此前报告；报告 `(4)` 平台 `ios/nodemobile`、Node 24.24.0） |
| 证据 | `iron-purge-http-selftest-report(4).md`/`.docx`（内容一致；采集 `2027-01-01T05:59:50Z` = 13:59:50 +08）；用户报告“15已通过真机测试” |
| 加载状态 | `selftest` **200**：`ok:true`、`degraded:false`、6/6 checks、`failed:[]`、`reasons:[]`、`version:"0.3.0-fp.15"`；`status` **200**：`version:"0.3.0-fp.15"`、`enabled:true`、`active:true`、`hostDisabled:false`、`degraded:false`、`persisted:false`、`disk.exists:false`、`lastError:""` |
| 路由 / 设置 / 技能 | 13 路由；25 设置键默认（`promptVariant:"base"`、`skillLibraryChars:0`、`probeChars:192` 等 9 新键保持关闭/中性）；`skills:{version:2,total:52,available:52}`（`技能库: 52/52 v2`） |
| **G4 `compat`** | `selftest.compat` 与 `status.compat` 存在：`overall:"unknown"`、`dsh/pocket` `observed:null`、`status:"unknown"`、矩阵 DSH `["0.2.2-rc.5"]`、Fish Pocket `["1.2.6","1.2.7","1.2.8"]`（宿主未暴露实际版本，按设计 unknown） |
| **G5 `diagnosis`** | 5 条全部 `info`：`SELFTEST_OK`、`TOGGLE_DEFAULT`、`SKILLS_OK`、`COMPAT_UNKNOWN`、`HEALTHY`；`text` 含自检摘要/设置摘要/兼容性/诊断段；无 error/warn |
| 遥测 / 段长 / 能力 | `requests=1, maskApplied=1` 其余 0，`lastEvents` 2 条；`promptStats` base/524/475/2000/withinBudget true；`customSkills` 0/0/0；`canSpawn:false`、`hasWebAssembly:true` |
| 观察 | 报告 `(4)` 的 `TOGGLE_DEFAULT.action` 与 `text` 显示 `如需⟦P135⟧开关`（源文案“持久化”）；疑似采集链路占位遮盖，不影响诊断结构/本机测试，采集方式待确认 |
| 仍未验证 | 实际宿主 DSH/Cordis 版本串；G4 其他 Fish Pocket 版本；G2 真机写入/重启/损坏回退；G3 真机长时真实 RSS；G5 原生 UI 渲染；G6 真机运行 install-audit/真实卸载回滚；opt-in 逐项/回退卸载/宿主禁用再启用；模型 A/B；逐句对话/流式记录（用户总体报告通过） |

### 1.1 历史基线：`device-basic-fp.14`（2027-01-01 00:43:51 +08 采集，基础验证通过）

| 项 | 值 |
|---|---|
| 基线 ID / 状态 | `device-basic-fp.14` / `user-reported-basic-verification-pass`（`release/baselines/fp.14.json`） |
| 被测包 | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.14.zip`（310,262 字节；SHA-256 `4717e74bc9045b1c52e63913a063d028724763c7c8e7afcae3dec0601fd11e7c`） |
| 设备 | iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6（用户报告）；平台 `ios/nodemobile`、内置 Node 24.24.0 |
| 宿主版本证据 | `selftest.tested.dsh=["0.2.2-rc.5"]`、`tested.pocket=["1.2.7","1.2.8"]` 为声明矩阵/测试值；**实际宿主 DSH/Cordis 版本字符串未在报告中单独暴露**（待回填） |
| 加载状态（报告 `(3)`，2026-12-31T16:43:51Z） | `GET /api/iron-purge/selftest` **200**：`ok:true`、`degraded:false`、6/6 checks 通过、`failed:[]`、`reasons:[]`、`version:"0.3.0-fp.14"`；`GET /api/iron-purge/status` **200**：`version:"0.3.0-fp.14"`、`state.active:true`、`enabled:true`、`hostDisabled:false`、`degraded:false`、`persisted:false`、`disk.exists:false` |
| 路由 / 设置 | 13 条路由（含 `selftest`、`variant`、`custom-skills/*`、`knowledge`）；25 个设置键，9 个新增键为默认关闭/中性（`promptVariant:"base"`、`skillLibraryChars:0`、`probeChars:192` 等） |
| 技能库（G1 真机确认） | `version:2, total:52, available:52`（全量可用；fp.13 时为 53/52，失效条目 `offensive-sqli` 删除后修复生效）；`formatStatus` 显示 `52/52 v2` |
| 遥测 / 段长 / 能力 | `requests=1, maskApplied=1`（其余 0，`lastEvents` 2 条）；`promptStats` base/chars 524/approxTokens 475/budget 2000/withinBudget true；`customSkills` 全 0；`canSpawn:false`、`hasWebAssembly:true` |
| 使用 | 用户报告“14版本真机测试正常”；本次报告为 HTTP 自检采集（未附逐句对话/流式） |
| 证据 | `iron-purge-http-selftest-report(3).md`/`.docx`（内容一致）；记录见 `docs/DEVICE-VERIFY-fp.14.md` |

### 1.2 历史基线：`device-basic-fp.13`（2026-12-31 基础验证通过）

| 项 | 值 |
|---|---|
| 基线 ID / 状态 | `device-basic-fp.13` / `user-reported-basic-verification-pass`（`release/baselines/fp.13.json`） |
| 被测包 | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip`（308,543 字节；SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`） |
| 设备 | iPhone 15 / iOS 27.3 / Fish Pocket 1.2.6（用户报告）；平台 `ios/nodemobile`、内置 Node 24.24.0 |
| 宿主版本证据 | `selftest.tested.dsh=["0.2.2-rc.5"]`、`tested.pocket=["1.2.7","1.2.8"]` 为声明矩阵/测试值；**实际宿主 DSH/Cordis 版本字符串未在报告中单独暴露**（待回填） |
| 加载状态（HTTP 报告 (2)，2026-12-31T15:35:18Z） | `GET /api/iron-purge/selftest` **200**：`ok:true`、`degraded:false`、6/6 checks 通过、`failed:[]`、`reasons:[]`、`version:"0.3.0-fp.13"`；`GET /api/iron-purge/status` **200**：`version:"0.3.0-fp.13"`、`state.active:true`、`enabled:true`、`hostDisabled:false`、`degraded:false` |
| 路由 / 设置 | 13 条路由（含 `selftest`、`variant`、`custom-skills/*`、`knowledge`）；25 个设置键，9 个新增键为默认关闭/中性（`promptVariant:"base"`、`skillLibraryChars:0`、`probeChars:192` 等） |
| 技能 / 开关落盘 | `skills.version=2, total=53, available=52`（随包目录计数行为）；`persisted=false`、`disk.exists=false`（默认启用，`toggle.json` 未落盘） |
| 使用 | 用户报告“现在是13的版本了，真机测试成功”；此前在旧版 fp.4 报告“正常对话无报错，流式正常”，fp.13 下按用户报告记为使用正常 |
| 证据 | `iron-purge-http-selftest-report(2).md`/`.docx`（内容一致）；记录见 `docs/DEVICE-VERIFY-fp.13.md` |

### 1.2 历史基线：`device-smoke-fp.11`

| 项 | 值 | 状态 |
|---|---|---|
| 基线 ID | `device-smoke-fp.11` | 已归档（`release/baselines/fp.11.json`） |
| 被测包 | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip` | 已保留于 `release/`（不覆盖、不重打） |
| 版本 / 大小 / SHA-256 | `0.3.0-fp.11` / 307,616 字节 / `cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051` | 与 `release/SHA256SUMS` 一致 |
| 运行日期 | 2026-12-31 | 用户报告 |
| 设备环境 | 机型 / iOS / Fish Pocket / DSH / Cordis | **待回填**（声明矩阵：DSH 0.2.2-rc.5 / Cordis 4.1 / Fish Pocket 1.2.7、1.2.8） |
| 安装方式 | 未记录（预期为 App 内插件管理器选内层 `dsh-iron-purge-fish-pocket` 文件夹） | 待回填 |
| 插件加载状态 | 用户报告：“真机测试了都没有报错，运行正常” | **整体冒烟通过（用户报告）** |
| `selftest`（`ok`、6 项 checks、`tested`） | 未附 | **待回填** |
| `status`（`version`、`state.active`、`state.degraded`、`customSkills`） | 未附 | **待回填** |
| 降级标记 `degraded` | 未知（整体无报错，未看到 selftest 原始字段） | 待回填 |
| 基线设置 | fp.11 默认设置：9 个 opt-in 开关全部关闭/中性，`skillLibraryChars:0`，`promptVariant:"base"` | 已记录 |
| 后续版本 | fp.12 / fp.13 运行期代码与 fp.11 相同（仅版本元数据、插件 README、npm scripts） | 未单独真机运行 → 待只读复核 |

**基线证据等级**：整体冒烟（用户口述结论），**不是**逐项验收；不得把上表“待回填”项写成已通过。回填清单见 `DEVICE-RUN-REPORT-fp.11.md` 第 4 节与 `release/baselines/fp.11.json` 的 `pendingBackfill`。

> **fp.13 反馈审核与最终结果（2026-12-31，三次提交）**：前两次提交的 HTTP 自检报告（首份与 22:48 复核的 `(1)` 版）实际运行版本为 `0.3.0-fp.4`（53/53 技能、5 条路由、16 个旧设置键、selftest 404），设备未发现 fp.13 插件副本、配置 link 指向旧 fp.4 目录；当时不构成 fp.13 证据，过程见 `docs/DEVICE-RUN-REPORT-fp.13-intake.md`。第三次提交 `(2)` 版报告（23:35 +08 采集）确认为 **`0.3.0-fp.13`**：selftest 200 且 6/6 通过、`degraded:false`、status `active:true`、13 条路由、25 个设置键 → fp.13 真机基础验证通过（`device-basic-fp.13`，历史已验证基线）。**fp.14（G1/G2/G3）后续由 `(3)` 版报告确认为 `0.3.0-fp.14` 并通过基础验证**（2027-01-01 00:43:51 +08：selftest 6/6、status active、13 路由、25 设置键、**skills 52/52**）→ 当前基线 `device-basic-fp.14`（`release/baselines/fp.14.json`）。详见 `docs/DEVICE-VERIFY-fp.14.md` 与 `docs/DEVICE-VERIFY-fp.13.md`。

## 2. 版本升级规则（Version & Upgrade Policy）

### 2.1 版本号
1. 格式固定为 `0.3.0-fp.N`（N 为发布迭代号，当前 fp.15）。唯一的版本事实源是 `dsh-iron-purge-fish-pocket/package.json` 的 `version`；`combat.mjs` / `status.mjs` 从它读取。
2. **每一批改动都递增 N**；已发布的 zip 不得原地重打或替换（不可变归档）；需要修复就发新 N。
3. 运行期行为变更与“仅文档/脚本/测试/版本文案”变更使用同一版本格式，但必须在 CHANGELOG 中写明“运行期是否变更”；仅有文档/脚本变化的版本可在基线中标注“runtime identical to <baseline>”，仍建议真机只读复核。
4. 版本递增时必须同步（自动测试会校验）：`package.json`、根 `README.md` badge 与“当前版本”、`README.en.md` badge/表、插件 `README.md` 首行、`CHANGELOG.md` 新节、`release/README.md`、`docs/DEVICE-CHECKLIST.md` 标题、`docs/TEST-EVIDENCE.md` 行、`docs/CUMULATIVE-REVIEW-fp.<N>.md`、zip 外层目录名 `iron-purge-fish-pocket-0.3.0-fp.<N>/`。

### 2.2 发布流程（每次升级按此顺序）
1. 代码/文档改动后：`node scripts/syntax-check.mjs`
2. `node scripts/pack-release.mjs`（确定性 zip + `MANIFEST-SHA256.txt` + 更新 `release/SHA256SUMS`）
3. `node scripts/verify-release.mjs`（含 exit 7 归档=仓库逐字节）
4. `node scripts/verify-release.selftest.mjs`（7 类负例）
5. `node scripts/smoke-host.mjs`（只读冒烟）
6. `node scripts/release-audit.mjs`（发布完整性与隐私双向审计）
7. `node scripts/privacy-audit.mjs`（历史归档 + 工作区 + bench/ 本地材料）
8. `node --test test/*.test.mjs`（需 0 skipped、0 failed；数字与 `acceptance` 的 `testSummary` 一致）
9. `node scripts/acceptance.mjs`（生成 `bench/acceptance-0.3.0-fp.<N>.json`，含 `testSummary` 与 `totals`）
10. 更新 `TEST-EVIDENCE.md`（新版本行、哈希、测试数）、`CUMULATIVE-REVIEW-fp.<N>.md`、必要时 `DEVICE-BASELINE`/`DEVICE-CHECKLIST`；完成后不再改动会被打包的文件（否则需重新打包并重跑校验）。

### 2.3 设备上升级 / 回滚
1. 在插件管理器中**停用旧版并卸载**（无需卸载 App）。
2. 用「文件」App 删除旧的外层解压目录（如 `iron-purge-fish-pocket-0.3.0-fp.11`），避免误选旧目录。
3. 解压新 zip → 选择内层 `dsh-iron-purge-fish-pocket`（顶层需有 `package.json` 与 `cordis.patch.yml`）→ 安装 → 启用 → 等引擎重启。
4. 只读验收：`GET /api/iron-purge/selftest`（`ok:true`、6 项全过、`tested` 符合声明）与 `GET /api/iron-purge/status`（`version` 等于新版本、`state.active:true`、`state.degraded:false`）。
5. 若异常：停用插件 → 保留 `status.json` 与 `selftest.failed/reasons` → 重新安装上一基线 zip（当前为 fp.11）→ 回到本机复现；不要继续开启其它开关。
6. 卸载/升级不删除 `<home>/iron-purge/` 与 `<home>/custom-skills/` 的用户数据（除非用户手动清理）。

### 2.4 真机基线的晋级与回滚
- **晋级为 device baseline 的条件**：在真机完成并回填至少——插件加载成功、`selftest.ok=true` 且 `degraded=false`、`status.version` 正确、常规对话一轮无报错、设备/宿主版本字符串记录在案。达到后新增 `release/baselines/fp.<N>.json`（不修改旧基线）。
- **口头整体冒烟**只记为 `user-reported-overall-smoke-pass`，不等同于逐项验收（fp.11 即属此类）；待逐项回填后可升级证据等级。
- **降级/回滚**：新版本真机失败则把当前基线指回上一通过版本（保留 `release/baselines/` 历史），并在 `CUMULATIVE-REVIEW` / `DEVICE-RUN-REPORT` 记录失败现象与回滚结果。
- **opt-in 默认值变更**：只有在真机逐项验证（DEVICE-CHECKLIST D 节）+ 离线 A/B（`ab-score` 判定）+ 人工批准后才能修改默认值；否则所有新增开关保持默认关闭/中性（当前 9 个：`promptVariant` 默认 base、`streamingProbe`/`driftCleanup`/`preheat`/`reanchor`/`customSkills`/`knowledgeCards` 默认 false、`probeChars:192`、`skillLibraryChars:0`）。

### 2.5 版本证据与 Git
- **Git 结论已按 F3 修正，并在稳定快照收尾时落地**：本机存在 **Hermes 自带 Git**：`%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`（`git version 2.56.1.windows.1`）。E1 时的“本机无 git”只查了 PATH/常见安装路径/DSH 运行时，漏了 hermes 工具目录；详见 `docs/TASK-F3-GIT-VERSION.md`。实际工作仓库已在本地 `git init -b main` 并提交稳定基线（仓库级 `core.autocrlf=false`，本地维护者身份，tag `fp.13-stable`；**无 remote、未 push**；快照/bundle/清单见 `_compare/snapshots/MANIFEST-fp.13-stable.md`）；版本证据以 `CHANGELOG.md` + `release/SHA256SUMS` + `release/baselines/*.json` + `docs/TEST-EVIDENCE.md` + 本地 Git 历史为准。
- 独立临时仓库已验证忽略规则与追踪范围：`bench/` 0 个被跟踪；`release/`（13 项：README、SHA256SUMS、baselines/fp.11.json、fp.4~fp.13 的 zip）、`test/`、`scripts/`、`docs/` 均在跟踪范围；临时仓库提交成功；**未 push、未改远程**。
- Git 操作前先确认 `.gitignore` 已忽略 `bench/`、`node_modules/`、`*.log/tmp/bak`、`.env*`、测试临时目录前缀与 `tmp/`、`unpacked/`；`git add -A` 后确认 `bench/` 未被纳入、`release/*.zip` 保留；**不要提交 `bench/`**（`ab-requests-*.json` 含脱敏后的提示词文本、`acceptance-*.json` 为本地运行快照）。实际仓库初始化命令见 `TASK-F3-GIT-VERSION.md` 第 4 节。
- 仓库隐私检查命令：`node scripts/privacy-audit.mjs`（E1）：扫描全部历史 `release/*.zip`、工作区文本文件与 `bench/` 本地材料；当前结果为 0 命中（详见 `docs/TASK-E1-PRIVACY-GIT.md`）。

### 2.6 工程维护批次 vs 插件发布版本

| 概念 | 规则 |
|---|---|
| 插件发布版本 `0.3.0-fp.N` | 只有进入发布 zip 的插件文件变化且需要对外发布时才递增 N；每个版本对应一个不可变 `release/<name>-<version>.zip` 与 `SHA256SUMS` 一行；`--official` 只允许在该 zip 不存在时写入一次。 |
| 工程维护批次（如 F、F1/F2/F3） | 只改 `scripts/`、`test/`、`docs/`、根 `README*`、`CHANGELOG` 等不进发布 zip 的文件；**不递增 fp.N、不重打 zip、不改 SHA256SUMS**；在 CHANGELOG 以独立小节记录，累计审查写入 `docs/CUMULATIVE-REVIEW-<批次>.md`。 |
| 边界 | 若维护批次改了打包内文件，`pack-release --check` 退出 4 → 要么撤销，要么按发布版本规则递增 `fp.N` 并走正式发布与真机复验。本轮维护批次 F 未升级 fp.14，`package.json.version` 仍为 `0.3.0-fp.13`。 |

## 3. 当前基线与待办

- **`device-basic-fp.15`（当前基线，2027-01-01 13:59:50 +08 报告 `(4)`）**：fp.15 真机基础验证通过（`status.version/selftest.version=0.3.0-fp.15`、selftest 6/6、degraded false、status active、13 路由、25 设置键、skills 52/52、`compat` 矩阵、`diagnosis` 5 条全 info、0 error/warn）；用户报告“15已通过真机测试”。**仍未验证/待回填**：实际宿主 DSH/Cordis 版本串；G4 其他 Fish Pocket 版本；G2 真机写入/重启/损坏回退；G3 真机长时真实内存；G5 原生 UI 渲染与 ⟦P135⟧ 采集链路；G6 真机运行 install-audit/真实回滚；opt-in 逐项、回退/卸载、宿主禁用再启用；模型 A/B。进入**日常使用观察阶段**：默认设置使用，仅真实可复现问题才考虑 fp.16。
- `device-basic-fp.14`（历史已验证，2027-01-01 00:43:51 +08 报告 `(3)`）：fp.14 真机基础验证通过（`0.3.0-fp.14`、selftest 6/6、skills 52/52、13 路由、25 设置键），保留 `release/baselines/fp.14.json`。
- `device-basic-fp.13`（历史已验证）：2026-12-31 fp.13 真机基础验证通过（见 §1.1、`DEVICE-VERIFY-fp.13.md`、`release/baselines/fp.13.json`）。
- `device-smoke-fp.11`（历史）：整体冒烟通过（用户报告）；保留 `release/baselines/fp.11.json`。
- 相关文档：`DEVICE-VERIFY-fp.15.md`、`DEVICE-VERIFY-fp.14.md`、`DEVICE-VERIFY-fp.13.md`、`DEVICE-RUN-REPORT-fp.13-intake.md`、`DEVICE-RUN-REPORT-fp.11.md`、`DEVICE-CHECKLIST.md`、`TEST-EVIDENCE.md`、`CUMULATIVE-REVIEW-fp.15.md`、`TASK-G4/G5/G6.md`。
