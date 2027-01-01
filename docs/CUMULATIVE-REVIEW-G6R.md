# 维护收尾累计审查 · G6-R（G6-R1 / G6-R2 / G6-R3，未升级版本，仍 0.3.0-fp.15）

- 日期：2027-01-01（Asia/Shanghai）
- 版本：**仍 `0.3.0-fp.15`**（真机基础验证通过，基线 `device-basic-fp.15`）；**不升级 fp.16**；运行期插件代码/成品包/12 个归档均未变。
- 性质：小规模 G 批次修复收尾（3 个维护任务）：G6-R1 修复安装审计漏报（完整检查运行时必需文件）、G6-R2 补充缺失文件/目录不完整异常回归、G6-R3 修正 `SHA256SUMS` 文档口径并更新验收记录。
- 改动：`scripts/install-audit.mjs`（dev-only）、`test/p18-g6-install-audit.test.mjs`（4→8 例）、`release/README.md`、`README.md`/`README.en.md` 注释、`docs/TASK-G6-INSTALL-AUDIT.md`、`docs/TASK-G6R-INSTALL-AUDIT-FIX.md`、`docs/CUMULATIVE-REVIEW-G6R.md`、`docs/TEST-EVIDENCE.md`、`CHANGELOG.md`、总文档/全量汇总。

## 0. 结论速览

| 任务 | 结果 |
|---|---|
| **G6-R1 修复安装审计漏报，完整检查运行时必需文件** | **完成**。`install-audit.mjs` 原只查 7 个文件，漏报 22 个运行时/随包文件；现改为完整 **29 个**清单（顶层 18 + variants 3 + vendor 8，与 verify-release 的 BASE_FILES+variants+vendor 对齐），`statSync().isFile()` 区分 `MISSING_FILES` 与 `NOT_FILES`，退出码 3；新增 `SKILLS_DIR_COUNT`（reverse 8 / crack 8 / pentest 13 / redteam 23）；JSON 含 `requiredFiles: 29`。 |
| **G6-R2 异常回归测试** | **完成**。`p18-g6-install-audit.test.mjs` 4→8 例（+4）：缺失 9 个多类别运行时文件全部列出且 `requiredFiles=29`；`telemetry.mjs` 变目录 → `NOT_FILES`；技能从 reverse 挪到 pentest（总数仍 52）→ 仅 `SKILLS_DIR_COUNT` 检出 `reverse 7/8、pentest 14/13`（旧版只看总数会漏报）；删 `redteam` 目录 → `SKILLS_COUNT 29` + `SKILLS_DIR_COUNT redteam 目录缺失`；删许可目录/许可文本 → `LICENSES_COUNT 0/4（期望 5）`；均退出 3。 |
| **G6-R3 SHA256SUMS 口径与验收记录** | **完成**。明确 `release/SHA256SUMS` 仅 zip 级（一行一个 zip，不含自身行/包内逐文件哈希，包内逐文件见 `MANIFEST-SHA256.txt`），自身 sha256 无自证行、每次新增归档变化（当前 `bbb189c8…d5eb` 为 fp.15/12 归档状态；旧值 `5ed4…`/`335b…`/`671d…` 是各自历史状态）；修正 `release/README.md`（归档/fp.15 已验证/当前基线 fp.15/历史 fp.14 等）、README 中英文注释、`TEST-EVIDENCE.md` 过期“fp.15 待真机验证、基线 fp.14、工作区 175 文本”等记录；总文档更新为 28 轮/51 个任务。 |
| 版本/归档 | 仍 `0.3.0-fp.15`；fp.15 zip 314,958 字节 / `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73` 未变；`release/SHA256SUMS` 自身 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb` 未变；12 个归档全部未变；`package.json` 未改。 |
| 回归 | 见第 2 节实测：syntax 64/64；tests **180/180**（26 文件 + helpers，0 skipped；基线 26 文件/180 用例/changeLog 7 条）；acceptance **9/9**（180/180/180、baseline 180、12 archives unchanged）；verify/release-audit/privacy-audit PASS。 |
| 失败项 | 模拟环境：无（p18 新测试首轮两处断言按实现语义修正后全绿）。真机：本轮未上真机、未改运行期，无新增真机失败项；既有未验证项保留。 |

## 1. 缺陷与修复详情

见 `docs/TASK-G6R-INSTALL-AUDIT-FIX.md` 第 1~3 节。要点：

- **漏报范围**：旧版只检查 `package.json`、`cordis.patch.yml`、`index.mjs`、`vendor/skill-library.js`、`vendor/sensitive-mask.js`、`vendor/refusal-retry.js`、`vendor/continue-retry.js`。新增覆盖的 22 个文件包括 `host-platform.mjs`、`prompt.mjs`、`settings.mjs`、`status.mjs`、`technical.mjs`、`toggle.mjs`、`combat.mjs`、`telemetry.mjs`、`variants.mjs`、`guards.mjs`、`skills-store.mjs`、`knowledge.mjs`、`default-prompt.md`、`README.md`、`LICENSE`、`variants/{base,code,concise}.md`、`vendor/{audit,capability-protocol,stream-observation,zero-refusal}.js`。
- **目录检查**：`SKILL_DIR_COUNTS` 校验 reverse/crack/pentest/redteam 各自数量；可发现“总数仍 52 但目录挪动”的情况；缺失目录给出“目录缺失”。
- **类型检查**：`isFile()` 区分缺失与同名目录/非文件，避免用目录占位蒙混。
- **文档口径**：`release/README.md` 全量重写当前/历史/基线状态与 SHA256SUMS vs MANIFEST 分工；README 中英文、TEST-EVIDENCE 过期行修正；历史累计文档中的旧 SHA256SUMS 自身哈希属于历史记录，不回改。

## 2. 本轮验收（模拟环境，实测）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | **64/64** 文件 OK |
| 测试 | `node --test test/*.test.mjs` | **180/180** 通过（26 个 `.test.mjs` + helpers，0 skipped；p18 8 例） |
| 测试基线 | `node scripts/test-baseline.mjs --reason "G6-R1/R2: install-audit full 29 runtime files + SKILLS_DIR_COUNT/NOT_FILES; p18 4->8 tests; 176 -> 180"` | **26 文件 / 180 用例 / changeLog 7 条**（真实绿跑） |
| 发布校验 | `node scripts/verify-release.mjs` / `verify-release.selftest.mjs` | PASS（repo 86/86）；7/7 |
| 只读冒烟 / 发布审计 | `smoke-host.mjs` / `release-audit.mjs` | exit 0；PASS |
| 隐私审计 | `node scripts/privacy-audit.mjs` | PASS；历史 12 归档/1038 条目 0 开发材料/0 隐私命中；工作区文本以最终输出为准（预计 179）0 命中；bench 已忽略 0 命中 |
| 独立回归编排 | `node scripts/acceptance.mjs` | **9/9**；`tests: declared 180 | executed 180 | pass 180 | fail 0 | skipped 0 | baseline 180 | match true`；`release: archives 12, unchanged=true`（`bbb189c8…`）；快照 `bench/acceptance-0.3.0-fp.15.json` |
| 归档/版本 | SHA-256 / `package.json` | 仍 `0.3.0-fp.15`；fp.15 zip `c355c389…1a73` / 314,958 字节；`SHA256SUMS` `bbb189c8…d5eb`；12 个归档全部不变；未升 fp.16 |
| 本地 Git | Hermes Git，本地 main | 提交本维护收尾（见总文档/回复），工作区干净、无 remote、未 push；版本号/tag `fp.15-device-verified` 保持不变，不覆盖历史 |

## 3. 已验证 / 未验证 / 遗留

- **已验证（模拟环境）**：G6-R1 完整 29 文件检查、`NOT_FILES`、`SKILLS_DIR_COUNT`、`LICENSES_COUNT`；G6-R2 p18 8 例全过；全量 180/180；验收 9/9；`release/README.md`、README 中英文、TEST-EVIDENCE 口径修正；归档/版本/基线未变。
- **未验证**：真机直接运行 `install-audit.mjs`（dev-only，面向本机副本/模拟布局）；真实插件管理器失败回滚；既有未验证项：实际宿主 DSH/Cordis/Fish Pocket 版本字符串（`compat` 仍 unknown）、G4 在 1.2.6 之外真实版本、G2 真机写入/重启/损坏回退、G3 真机长时真实 RSS、G5 原生 UI 与报告 `(4)` 的 `⟦P135⟧` 采集链路、G6 真机运行、opt-in 逐项/回退卸载/宿主禁用再启用、模型 A/B、逐句对话/流式记录。
- **遗留**：`MANIFEST-SHA256.txt` 属完整性元数据，不在 install-audit 运行时必需清单（由 verify-release 校验）；工具只读不清理；版本仍 `0.3.0-fp.15`，暂不升级 fp.16；仅真实可复现问题或明确需求才考虑 fp.16。
