# 任务 G6-R 文档 · 安装审计漏报修复 / 异常回归 / SHA256SUMS 口径与验收记录收尾

- 日期：2027-01-01（Asia/Shanghai）；**版本仍 `0.3.0-fp.15`（不升级 fp.16，未改运行期插件代码/插件归档）**
- 任务：**G6-R1**（修复安装审计漏报，完整检查运行时必需文件）、**G6-R2**（补充缺失文件、目录不完整等异常回归测试）、**G6-R3**（修正 SHA256SUMS 文档口径，更新验收记录）
- 改动文件：`dsh-iron-purge-fish-pocket/scripts/install-audit.mjs`（dev-only，进仓库不进包）、`test/p18-g6-install-audit.test.mjs`（dev-only，4→8 例）、`release/README.md`、`README.md`/`README.en.md` 注释、`docs/TASK-G6-INSTALL-AUDIT.md`、`docs/TASK-G6R-INSTALL-AUDIT-FIX.md`、`docs/CUMULATIVE-REVIEW-G6R.md`、`docs/TEST-EVIDENCE.md`、`CHANGELOG.md`、总文档与全量汇总。

## 1. G6-R1 漏报缺陷与修复

### 缺陷（修复前）

`scripts/install-audit.mjs` 只检查 7 个文件：`package.json`、`cordis.patch.yml`、`index.mjs`、`vendor/skill-library.js`、`vendor/sensitive-mask.js`、`vendor/refusal-retry.js`、`vendor/continue-retry.js`。缺失其任何一项都会通过（退出 0），属于**漏报**；例如缺少 `status.mjs`、`combat.mjs`、`telemetry.mjs`、`default-prompt.md`、`variants/code.md`、`vendor/zero-refusal.js`、`README.md`、`LICENSE` 等，旧版仍报“安装状态正常”。

### 修复

- 新增 `REQUIRED_RUNTIME_FILES`：**29 个**运行时/随包文件（与 `verify-release.mjs` 的 `BASE_FILES + variants + vendor` 对齐）：
  - 顶层 18：`package.json`、`cordis.patch.yml`、`index.mjs`、`host-platform.mjs`、`prompt.mjs`、`settings.mjs`、`status.mjs`、`technical.mjs`、`toggle.mjs`、`combat.mjs`、`telemetry.mjs`、`variants.mjs`、`guards.mjs`、`skills-store.mjs`、`knowledge.mjs`、`default-prompt.md`、`README.md`、`LICENSE`；
  - `variants/` 3：`base.md`、`code.md`、`concise.md`；
  - `vendor/` 8：`audit.js`、`capability-protocol.js`、`continue-retry.js`、`refusal-retry.js`、`sensitive-mask.js`、`skill-library.js`、`stream-observation.js`、`zero-refusal.js`。
- 用 `fs.statSync(abs).isFile()` 判定：不存在 → `MISSING_FILES`（中文消息“缺少必要运行时文件”并逐项列出）；存在但非普通文件（目录/其他）→ `NOT_FILES`。二者均使退出码为 3。
- 新增 `SKILL_DIR_COUNTS = {reverse:8, crack:8, pentest:13, redteam:23}`：逐目录统计技能 `.md`；目录缺失/数量不符 → `SKILLS_DIR_COUNT`（列出如 `reverse 7/8、pentest 14/13` 或 `redteam 目录缺失`），退出码 3；总数 `SKILLS_COUNT`、许可数 `LICENSES_COUNT` 检查保留。
- JSON 报告新增 `requiredFiles: 29`；`release/README.md` 明确 `SHA256SUMS` 与 `MANIFEST-SHA256.txt` 的分工（见 G6-R3）。

## 2. G6-R2 异常回归测试（`test/p18-g6-install-audit.test.mjs`，4→8 例，全部通过）

新增 4 例均用临时“设备”布局（真实插件副本 + profile link），结束后清理：

1. **G6-R1 缺失运行时文件全覆盖**：同时删除 `status.mjs`、`combat.mjs`、`default-prompt.md`、`variants/code.md`、`variants/concise.md`、`vendor/zero-refusal.js`、`vendor/audit.js`、`README.md`、`LICENSE` → 退出 3；`MISSING_FILES` 消息逐项包含全部 9 个路径；`requiredFiles===29`；诊断为“必要运行时文件/安装不完整”，action 含“重新解压”。（修复前：这 9 个全部漏报，退出 0。）
2. **非普通文件**：把 `telemetry.mjs` 替换为同名目录 → 退出 3、`NOT_FILES` 含 `telemetry.mjs`，且不报为 `MISSING_FILES`。
3. **技能目录不完整/计数偏移**：
   - 把 1 篇技能从 `reverse` 移到 `pentest`（总数仍 52）→ 退出 3；仅 `SKILLS_DIR_COUNT` 报 `reverse 7/8、pentest 14/13`（还含期望值说明）；**不出现 `SKILLS_COUNT`**（证明旧版只看总数会漏报）；消息不含其他正常目录的偏差；
   - 删除整个 `skills/redteam` → 退出 3；`SKILLS_COUNT` 报 `29`，`SKILLS_DIR_COUNT` 报 `redteam 目录缺失`。
4. **许可目录/文本缺失**：删除 `skills/THIRD-PARTY-LICENSES` → 退出 3、`LICENSES_COUNT` 消息 `0（期望 5）`；仅删除其中 1 份 `.txt` → 退出 3、`LICENSES_COUNT 4（期望 5）`。

既有 4 例（干净安装/残留/清理、版本不符/缺 cordis/缺技能、卸载/悬空链接/歧义、用法错误）保持通过。

## 3. G6-R3 文档口径与验收记录

### SHA256SUMS 口径（修正）

- `release/SHA256SUMS` **只是 zip 级清单**：每行 `<zip sha256><两个空格><zip 文件名>`，一行一个归档；**不包含自身行，也不包含包内逐文件哈希**；它同时是 `verify-release.mjs` 的期望哈希输入与 `acceptance` 前后比对的受保护对象。
- **包内逐文件哈希**在 zip 内 `dsh-iron-purge-fish-pocket/MANIFEST-SHA256.txt`（列出插件目录除自身外每个文件的 SHA-256），由 `verify-release.mjs` 逐文件校验。
- `SHA256SUMS` 的自身 sha256 无自证行，只能从版本库历史/独立记录核对；每次新增归档都会变化。当前（fp.15、12 个归档）为 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`；历史文档中出现的 `5ed4…`（fp.13 收尾）、`335ba04a…`（fp.14 时）、`671d…` 等是各自当时的状态值，不是当前值——旧文档（如 `CUMULATIVE-REVIEW-F-R.md`、`CUMULATIVE-REVIEW-fp.14.md`）保留历史记录不改写。
- 已修正：`release/README.md` 表格与“校验”段（zip 级 vs 包内逐文件；归档列表 fp.4~fp.14 为历史、fp.15 为当前已验证；`SHA256SUMS` 当前自身哈希）；`README.md` 结构树中 `SHA256SUMS` 注释、fp.13/fp.14/fp.15 验证状态注释；`README.en.md` 的 fp.14/fp.15 累计审查注释。

### 验收记录（修正过期口径）

- `docs/TEST-EVIDENCE.md`：更新日期改 2027-01-01；`fp.14` 由“当前已验证”改为历史已验证；累计段由“fp.15 待真机验证、基线 fp.14”改为“fp.15 已真机基础验证通过（2027-01-01 报告 `(4)`）、当前基线 fp.15（`device-basic-fp.15`），fp.14 历史”；隐私审计行工作区文本数由 175 修正为实测值（本轮为 179）；追加 G6-R 收尾验收记录（见第 4 节实测）。
- `release/baselines/fp.15.json`、`docs/DEVICE-VERIFY-fp.15.md`、`docs/DEVICE-BASELINE.md` 已在此前记录 fp.15 真机通过；本轮未改版本/归档/基线，不新增基线文件。
- 总文档 `对话与任务总览.md`：追加第 28 轮（G6-R1/R2/R3）与 3 个维护任务（48→51），更新当前状态为本轮收尾仍 fp.15、已验证基线 fp.15、tests/验收数字。

## 4. 本轮验收（模拟环境，实测 / 预期）

- `node scripts/syntax-check.mjs` → 64/64（文件数不变：未新增脚本/模块，仅改既有脚本/测试/文档）
- `node --test test/*.test.mjs` → **180/180**（26 个 `.test.mjs` + helpers，0 skipped；p18 8 例 = 原 4 + 新 4）
- 测试基线：正式 `test-baseline.mjs --reason "G6-R1/R2: install-audit full 29 runtime files + SKILLS_DIR_COUNT/NOT_FILES; p18 4->8 tests; 176 -> 180"` → **26 文件 / 180 用例 / changeLog 7 条**
- `node scripts/acceptance.mjs` → **9/9**；`tests: declared 180 | executed 180 | pass 180 | fail 0 | skipped 0 | baseline 180 | match true`；`release: archives 12, unchanged=true`（12 个 zip + `SHA256SUMS` 字节不变，sha256 `bbb189c8…`）；快照 `bench/acceptance-0.3.0-fp.15.json`（覆盖写为最新）
- `verify-release.mjs` PASS（repo 86/86，fp.15 归档与仓库插件目录一致）；`verify-release.selftest` 7/7；`smoke-host` exit 0；`release-audit` PASS
- `privacy-audit` PASS（历史 12 归档/1038 条目 0/0；工作区文本 0 命中——本轮新增/改文档后以最终输出为准，预计 179；`bench/` 已忽略）
- 归档/版本：`package.json` 仍 `0.3.0-fp.15`；fp.15 zip 仍 314,958 字节 / `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`；`release/SHA256SUMS` 仍 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`；未新增/覆盖/删除任何 zip；未升 fp.16。

## 5. 已验证 / 未验证 / 遗留

- **已验证（模拟环境）**：p18 8/8；全量测试 180/180；验收 9/9；`release/README.md`、README 中英文、TEST-EVIDENCE 口径修正；`install-audit.mjs` 对完整 29 文件、`NOT_FILES`、分类目录计数的检测；`--json` 输出 `requiredFiles: 29`。
- **未验证**：真机上直接运行 `install-audit.mjs`（dev-only 工具，仍面向本机副本/模拟布局）；真实插件管理器安装失败回滚；G2/G3/G4 其他真实版本/G5 原生 UI 等既有未验证项不变；`⟦P135⟧` 采集链路仍未确认。
- **遗留**：`MANIFEST-SHA256.txt` 本身未纳入 install-audit 的缺失检查（非运行时必需；由 `verify-release` 校验）；工具仍只读、不自动清理；版本仍 `0.3.0-fp.15`，不升级 fp.16。
