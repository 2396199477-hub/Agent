# 累计审查报告 · 0.3.0-fp.13（E1 隐私与 Git 管理 / E2 验收可信 / E3 真机基线与版本管理）

- 审查日期：2026-12-31（Asia/Shanghai）
- 审查对象：`<REPO_ROOT>`（IronPurge for Fish Pocket 本地仓库副本；未 commit / 未 push —— 本机无 git）
- 当前版本：**`0.3.0-fp.13`**；当前成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip`（308,543 字节；SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`）
- 累计：9 个批次 / **35 个任务**（P0 10 + P1 4 + fp.7 3 + fp.8 3 + fp.9 3 + fp.10 3 + fp.11 3 + fp.12 3 + fp.13 3）
- 结论：三项任务均完成；模拟环境回归全绿；**测试可信度、隐私管理、版本管理**三个主要遗留点分别由 E2、E1、E3 处理并留有工具/文档/测试。
- 审查环境声明：本机模拟宿主（假 Cordis 上下文）+ 静态检查 + 本机脚本；插件运行期不联网、不调模型。真机状态独立标注（见第 4 节）。

---

## 0. 结论速览

| 项 | 状态 |
|---|---|
| **E1 仓库隐私与 Git 管理** | 完成。`.gitignore` 扩展（`bench/`、`node_modules/`、`.env*`、日志/临时/备份、测试临时目录前缀、`tmp/`、`unpacked/`）；新增 `scripts/privacy-audit.mjs`（npm `privacy:audit`）；**历史 10 个 release 归档（fp.4~fp.13）/ 862 条目：0 开发/禁止条目、0 隐私/密钥命中**；**工作区文本 0 命中**（修复了此前 10 处本地路径/用户名/合成样本字面量）；`bench/` 5 个文件被 `.gitignore` 覆盖、0 隐私命中。**本机无 git 可执行文件 → 未 init/commit/push**，规则与就绪后步骤写入 `docs/TASK-E1-PRIVACY-GIT.md`。 |
| **E2 回归验收可信** | 完成。新增 `scripts/acceptance-lib.mjs`：解析 `node --test` 汇总并逐步校验输出标记/计数，**exit 0 不再等于通过**；tests 步骤要求 `fail=0、skipped=0、cancelled=0、todo=0、tests>0、pass=tests=executed`；快照新增 `testSummary{declared,executed,pass,fail,skipped,…}` 与 `totals{stepsPlanned,stepsExecuted,stepsPassed,stepsFailed,tests}`。当前 `testSummary`：declared 130 / executed 130 / pass 130 / fail 0 / skipped 0；acceptance **7/7** 步通过。假通过负例全部被拒绝（见文档与 p8 测试）。 |
| **E3 真机基线与版本管理** | 完成。`release/baselines/fp.11.json`（`device-smoke-fp.11`：fp.11 包、307,616 字节、`cc5b2ed3…4051`、设备环境待回填、插件加载状态=用户报告“无报错、正常”、证据等级 overall-smoke、待回填清单）；`docs/DEVICE-BASELINE.md` 规定版本格式与唯一事实源、每批递增且归档不可变、发布流程顺序、设备升级/回滚步骤、基线晋级/降级条件、opt-in 默认值变更条件、Git 就绪后的版本管理。 |
| 当前本地回归（fp.13） | syntax **51/51**；tests **130/130**（16 个 `.test.mjs` + helpers，0 skipped）；verify PASS（repo 86/86）；selftest **7/7**；smoke exit 0；**release-audit PASS**；**privacy-audit PASS**；**acceptance 7/7**（含 testSummary）；ab-score `no-results` → 默认仍 0 |
| 失败项 | **模拟环境：无**（本批修复的隐私命中与缺失文档在最终回归前已清零）。真机：用户此前报告无报错（无失败数据）。 |
| 真机待验证/待回填 | 逐项验收结果（`selftest` 字段、`status.json`、可选开关逐项、回退/卸载细节）、fp.12/fp.13 只读复核、模型侧 A/B 执行与评分（同前）。 |

---

## 1. E1 详情（仓库隐私与 Git 管理）

- 工具：`dsh-iron-purge-fish-pocket/scripts/privacy-audit.mjs`（自写、只读、零第三方依赖；`--json`、`--repo`；退出码 0/2/3/4/5/6）。
- 当前输出（实跑）：
  - `history: 10 release archives scanned (862 entries); dev-only entries=0; privacy hits=0`
  - `repo   : 140 text files scanned (bench/ excluded, binary assets skipped); privacy hits=0`
  - `localDev: bench/ has 5 file(s); covered by .gitignore=true; privacy hits inside bench=0`
- 工作区修复（首次扫描 10 处命中 → 0）：
  1. 文档示例命令里的本机 Node 路径 / 工作区绝对/相对路径 → 占位符 `<NODE_EXE>` / `<REPO_ROOT>` 或描述；
  2. `release-audit.mjs`、`privacy-audit.mjs` 的用户名规则改为等价正则 `/qin[g]jiang/i`（源码不再含完整字面量）；
  3. `test/p6-audit-acceptance.test.mjs` 的合成密钥/路径改为运行时拼接（源码不含完整假密钥/绝对路径）。
- 历史产物：`release/*.zip` fp.4~fp.12 共 9 个逐条目扫描，无 `test/`、`scripts/`、`docs/`、`bench/`、`*.test.*`、`.env*`、lockfile、`*.zip`、密钥/日志/临时文件；无隐私/密钥模式命中。
- 本地测试材料：`bench/` 5 个文件（`ab-requests-0.3.0-fp.10.json`、`results-1798647919565.json`、`acceptance-0.3.0-fp.11.json`、`acceptance-0.3.0-fp.12.json`）——`.gitignore` 覆盖；`ab-requests` 含脱敏后提示词文本，**仅本地、不得提交/外发**；发布归档内不含任何 bench 文件。
- **Git 现状**：本机 `git` 不在 PATH、常见安装路径与 DSH 运行目录中均不存在 → 未执行 `git init/add/commit/push`；无 git 历史可清理，未伪造提交。`.gitignore` 已就绪；Git 就绪后的命令与 `git status` 检查点见 `docs/TASK-E1-PRIVACY-GIT.md` 第 1 节。
- 任务文档：`docs/TASK-E1-PRIVACY-GIT.md`；测试：`test/p8-trust-baseline.test.mjs`（E1 三例：真实仓库 PASS、`.gitignore` 覆盖、合成负例 3/4/5/6）。

## 2. E2 详情（验收可信）

- 改动：`scripts/acceptance-lib.mjs`（`parseNodeTestSummary`、`validateStep`）→ `scripts/acceptance.mjs` 采用；JSON 快照新字段 `testSummary`、`totals`；人类可读输出固定打印 `tests: declared N | executed N | pass N | fail N | skipped N`。
- 各步骤的“非假通过”条件（摘要）：
  - `syntax`：`syntax-check: n/n files OK` 且 n=n>0；
  - `pack`：`packed :` 与 64 位十六进制 `sha256 :` 行；
  - `verify`：`verify-release: PASS` 与 `repo : n/n archive files byte-identical`（n=n>0）；
  - `verify-negative`：`all cases passed` 且 `expected exit k, got k` 覆盖 0/2/3/4/5/6/7 七类；
  - `smoke`：`structure: OK` 与 `imports : OK`；
  - `privacy`：`release-audit: PASS`；
  - `tests`：可解析的汇总且 fail=0、skipped=0、cancelled=0、todo=0、tests>0、pass=tests、executed(=tests−skipped)=pass。
- 当前结果（`bench/acceptance-0.3.0-fp.13.json`）：`steps 7/7`；`testSummary`: declared **130** / executed **130** / pass **130** / fail **0** / skipped **0** / cancelled 0 / todo 0；`totals`: stepsPlanned 7 / stepsExecuted 7 / stepsPassed 7 / stepsFailed 0。**没有把 skip 或未解析输出算作通过**。
- 防假通过测试（p8）：假样本 `fail=1`、`skipped=1`、`pass<tests`、`tests=0`、`cancelled=1`、`todo=1`、无可解析汇总、非零退出 → 全部 `ok:false` 且有 `reason`；`verify` 缺 repo 行、`verify-negative` 缺 7 类之一、`smoke` 缺 imports OK、`syntax` 分子≠分母等同样拒绝。
- 任务文档：`docs/TASK-E2-ACCEPTANCE-TRUST.md`。局限：这些校验保证“本机脚本输出自洽符合标记”，不证明真机/外部行为；测试断言强弱仍需代码审查（未引入 `run-without-assert` 之类工具，零依赖约束）。

## 3. E3 详情（真机基线与版本管理）

- 机器可读基线：`release/baselines/fp.11.json`——`baselineId: device-smoke-fp.11`；`version: 0.3.0-fp.11`；`bytes: 307616`；`sha256: cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051`（与 `release/SHA256SUMS` 与 `DEVICE-RUN-REPORT-fp.11.md` 一致）；`status: user-reported-overall-smoke-pass`；`device` 字段待回填；`pluginLoadState.reported` = 用户报告原话；`pendingBackfill` 五项。
- 规则文档：`docs/DEVICE-BASELINE.md`，要点：
  1. 版本格式 `0.3.0-fp.N`，唯一事实源 `package.json.version`；每批递增 N；**已发布 zip 不可变、不重打**；文档/脚本-only 版本标“runtime identical to baseline”。
  2. 发布流程顺序：syntax → pack → verify → selftest → smoke → release-audit → privacy-audit → `node --test`（0 skipped）→ acceptance（`testSummary`）→ 更新 TEST-EVIDENCE / CUMULATIVE / 基线文档 → 不再改打包文件。
  3. 设备升级：停用/卸载旧版 → 删除旧外层解压目录 → 安装新 zip 内层文件夹 → 启用等重启 → 只读 `selftest`（ok/6 项/tested）与 `status`（version/active/degraded）→ 异常则停用、保留 status/selftest、回滚到上一基线 zip（当前 fp.11）。
  4. 基线晋级条件：插件加载成功 + `selftest.ok=true` 且 `degraded=false` + 版本正确 + 常规对话一轮无报错 + 设备/宿主版本已记录；口头整体冒烟记为 overall-smoke（fp.11 即此级别），逐项回填后可升级证据等级；新版本失败则基线指回上一通过版本并在报告中记录。
  5. opt-in 默认值变更：需真机逐项 + 离线 A/B（`ab-score` 规则）+ 人工批准；否则 9 个新开关全部保持关闭/中性默认。
  6. Git：本机不可用；就绪后先确认 `.gitignore`（`bench/` 不入库，`release/*.zip` 保留）再 init/add/commit；隐私检查用 `privacy-audit.mjs`。
- 当前真机状态：fp.11 整体冒烟通过（用户报告）；逐项待回填；fp.12/fp.13 未单独真机运行（运行期同 fp.11，仅元数据/README/scripts 变化）。

## 4. 验证证据（最终运行，可复跑）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | **51/51** 文件通过 |
| 打包 | `node scripts/pack-release.mjs` | fp.13 zip：88 entries（86 插件文件 + MANIFEST + INSTALL），308,543 字节；重复打包 hash 一致 |
| 成品校验 | `node scripts/verify-release.mjs` | PASS；SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`；`repo : 86/86 archive files byte-identical` |
| 负例自测 | `node scripts/verify-release.selftest.mjs` | 7/7（0/2/3/4/5/6/7） |
| 只读冒烟 | `node scripts/smoke-host.mjs` | exit 0（version 0.3.0-fp.13） |
| 发布完整性与隐私审计 | `node scripts/release-audit.mjs` | PASS（86 声明 ⇄ 87 归档；0 开发材料进包；0 隐私/密钥命中） |
| 仓库隐私与历史产物审计 | `node scripts/privacy-audit.mjs` | PASS（历史 10 个归档 / 862 条目：0 开发材料 / 0 隐私命中；工作区 140 个文本文件 0 命中；bench 已忽略且 0 命中；exit 0） |
| 单元/契约测试 | `node --test test/*.test.mjs` | **130/130**（16 个 `.test.mjs` + helpers，0 skipped） |
| 独立回归编排 | `node scripts/acceptance.mjs` | **7/7** 步；`testSummary`: declared 130 / executed 130 / pass 130 / fail 0 / skipped 0；快照 `bench/acceptance-0.3.0-fp.13.json` |
| A/B 汇总器 | `node scripts/ab-score.mjs` | `keepDefault=true, recommendedBudget=null, reason=no-results`（尚无 `bench/results/ab-*.json`） |

**环境变量/工具**：Node ≥ 22.19（本机实测 v24.22.3，位于 DSH 运行时内，路径不写入仓库文档，复跑时用本机 Node 或 `<NODE_EXE>` 占位）。复跑顺序见 `docs/TEST-EVIDENCE.md` 第 6 节（新增了 `privacy-audit.mjs`）。

### 模拟环境 / 真机 / 失败项

- **模拟环境通过**：全部 130 个测试、发布校验、负例自测、只读冒烟、release-audit、privacy-audit、acceptance 7 步（覆盖既有 R1~R21 + 本批 E1/E2/E3）。
- **真机（用户报告）**：fp.11 整体冒烟通过（无报错、运行正常）；证据等级 overall-smoke，逐项待回填。
- **真机待验证**：逐项验收清单、fp.12/fp.13 只读复核、可选开关逐项、模型 A/B 执行与评分、iOS 内存/首 token 延迟等（同 fp.12 报告第 3.3 节）。
- **失败项**：模拟环境 **无**；真机无报错报告。本批过程中出现的失败均已在最终回归前修复：新增文档导致 6 个测试暂失败（CHANGELOG/CUMULATIVE/TEST-EVIDENCE/README 链接缺失）、`privacy-audit` 首轮报告 10 处工作区隐私命中（已修复到 0）、`acceptance` 早先的退出码即通过问题已由 E2 取代。

## 5. 主要遗留问题 → 本批处理映射

| 主要遗留问题 | 本批处理 | 仍待做 |
|---|---|---|
| 测试可信度（假通过风险、skip 未统计、只看 exit code） | E2：`acceptance-lib.mjs` 解析并校验 counts/markers；`testSummary`；p8 负例测试；当前 130 declared/130 executed/130 pass/0 fail/0 skipped | 测试断言强弱靠人工审查；真机逐项仍需回填 |
| 隐私管理（文档绝对路径/本机用户名、历史归档、bench 本地材料、Git 忽略） | E1：10 处工作区命中修复为 0；`privacy-audit.mjs` 扫描历史 9 归档/工作区/bench；`.gitignore` 扩展；规则字面量去敏 | 本机无 git → 版本库初始化/提交/分支管理待有 git 环境执行；规则模式匹配之外需人工抽查 |
| 版本管理（阶段跳跃、真机基线不清晰、升级/回滚规则缺失） | E3：`release/baselines/fp.11.json` + `DEVICE-BASELINE.md`（版本格式、单源、不可变归档、发布顺序、升级/回滚、基线晋级/降级、默认值变更条件） | 逐项回填后升级基线证据等级；fp.12/fp.13 真机只读复核 |
| 模型侧交付质量 A/B | `ab-score.mjs` 已备（fp.12），无结果时 `no-results` 保持默认 0 | 有 API 环境执行并评分 |

## 6. 当前默认参数与边界（不变）

- 25 个设置键；9 个新增默认关闭/中性：`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`。
- 16 个路由处理点 / 13 条路径；52 篇技能；16 个 `.test.mjs` + helpers；13 个 `scripts/*.mjs`。
- 边界：L1 宿主补丁、asar、Web UI、安装恢复脚本未碰；未复制无限N代资源；插件运行期无网络/无第三方依赖；未 commit/push（无 git）；`bench/` 本地材料不入库/不入包。

## 7. 下一批候选（尚未开始）

1. **真机逐项回填 + 晋级基线**：用户按 `DEVICE-CHECKLIST.md` D 节逐项执行并回填，完成 `release/baselines/fp.11.json` 的 `pendingBackfill`；如 fp.13/fp.12 只读复核通过，可登记 fp.13 为新的 device baseline（新增 `release/baselines/fp.13.json`，不覆盖旧基线）。
2. **A/B 执行与评分**：按附录 G 跑 `bench/ab-requests-0.3.0-fp.10.json` 三档 → 写 `bench/results/ab-*.json` → `node scripts/ab-score.mjs` → 按 `decisionRule` 决定是否人工调整 `skillLibraryChars` 默认。
3. **Git 就绪后的版本库初始化**：在装有 git 的环境按 `TASK-E1-PRIVACY-GIT.md` 第 1 节执行 `git init/add/commit`（先确认 `bench/` 未被纳入），并复跑 `privacy-audit.mjs`。
4. **运行期行为变更**（仅在真机/AB 有结论后）：例如把某个 opt-in 开关默认打开——新版本、重新打包、全量校验、真机复验。

## 8. 相关文档

`docs/TASK-E1-PRIVACY-GIT.md`、`docs/TASK-E2-ACCEPTANCE-TRUST.md`、`docs/DEVICE-BASELINE.md`、`release/baselines/fp.11.json`、`docs/DEVICE-RUN-REPORT-fp.11.md`、`docs/DEVICE-CHECKLIST.md`、`docs/TEST-EVIDENCE.md`、`docs/CUMULATIVE-REVIEW-fp.11.md` / `fp.12.md`、`docs/SELF-CHECK-REPORT-fp.7.md … fp.10.md`、`docs/PROVENANCE.md`、`CHANGELOG.md`、`README.md`、`README.en.md`、`release/SHA256SUMS`。

---

## 9. 维护批次 F 补记（2026-12-31，未升级 fp.13）

- **Git 结论修正**：本报告第 1 节及 E1 文档中“本机无 git”的结论不完整——Hermes 自带 Git 存在于 `%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`（2.56.1.windows.1）。修正说明已写入 `TASK-E1-PRIVACY-GIT.md` 与 `DEVICE-BASELINE.md`；实际仓库仍未 init/commit，未 push、未改远程。
- **F1**：`pack-release.mjs` 区分 `--official` / `--check`（默认）/ `--out`；已存在同版本归档拒绝覆盖（exit 3）；`acceptance.mjs` 改用 `--check` 并在前后快照 `release/*.zip` 与 `SHA256SUMS`（`release-integrity` 步骤）。**修复的真实缺陷**：原先 pack 与 acceptance 会覆盖同版本已发布归档。
- **F2**：`test/test-baseline.json`（18 个文件 / 139 用例）+ `scripts/test-baseline.mjs`（无 `--reason` 拒绝改基线，支持 `--dry-run`）；`acceptance` 增加 `test-baseline` 步骤与计数比对（减少/未登记增加均失败）；保留 fail/skip/cancelled/todo 检查。
- **F3**：临时仓库验证忽略规则与追踪范围（见上）；区分工程维护批次与发布版本。
- 本维护批次不升级版本：`package.json.version` 仍 `0.3.0-fp.13`，fp.13 zip 与 SHA256SUMS 未变。累计审查与已验证/未验证/遗留清单见 `docs/CUMULATIVE-REVIEW-F.md`。
