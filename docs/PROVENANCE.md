# PROVENANCE — 借鉴边界与许可出处

本文件记录 IronPurge for Fish Pocket（本仓库，MIT）在 `0.3.0-fp.5` 开发中参考过哪些外部项目、参考方式是什么、哪些内容没有进入本仓库。目的：把“思路借鉴”和“代码/资源复制”分开，避免许可证混淆。

## 1. 参考的外部项目

| 项目 | 版本（调研时） | 许可 | 本仓库如何使用 |
|---|---|---|---|
| [Minglink/dsh-infinite-gen-n](https://github.com/Minglink/dsh-infinite-gen-n)（无限N代） | 3.2.1 | **非商业公益协议 + 强制署名衍生**（见其 LICENSE） | 只研究其公开架构与通用工程思路；**未复制**任何源码、提示词、词库、题库、知识库、专家表、截图或脚本 |
| dsh-purge-iron / dsh-purge-iron-go（上游） | 0.3.0 线 | MIT | 本仓库既有上游来源，署名保留在 `NOTICE.md` 与插件内 `LICENSE`；本版本未改动其归属 |
| 第三方技能文档来源（5 个仓库） | — | 各自许可 | 既有 `skills/THIRD-PARTY-LICENSES/` 保留；本版本未新增第三方技能文档 |

## 2. 借鉴自无限N代的“思路”（均为通用工程概念，独立实现）

以下条目**只借鉴问题拆解方式**，本仓库中的实现代码、文本、词表、测试数据都是自写的：

- 分层守卫：提示词层 / 请求改写层 / 流守卫层相互分离、各有开关（本次只做 L2 + L3，不做 L1 宿主补丁）。
- 提示词分层：基础提示 + 可选变体 + 尾部锚 + 自检口径（P1 已于 `0.3.0-fp.6` 以自写文本 `variants/*.md`、`guards.mjs` 与 `prompt.mjs` 组装逻辑实现；变体措辞由本仓库自写）。
- 统一词表驱动拒答判定：本仓库沿用既有的 `REFUSAL_PATTERNS` 与自写测试样本；测试正/负例均为本仓库自写。
- 流式拒答早停、漂移清洗、预热与重锚：P1 已于 `0.3.0-fp.6` 自写实现（`guards.mjs` + `index.mjs` 的 `_probeStream` / `_transformRequest` / `retryStream`）；“同域拒答升档”未实现，不在本版本范围。以上仍只借鉴问题拆解方式，不含对方代码或文本。
- 回归门禁与 A/B 对照意识：以本仓库自写的 `test/`、`scripts/bench-local.mjs` 落地，评测数据不取自对方。
- 能力探测/降级与状态可观测：以自写 `combat.mjs`、`/api/iron-purge/selftest`、`telemetry.mjs` 落地。

## 3. 明确未复制的内容（来自无限N代仓库）

- 提示词：`prompts/*.md`（N1/N2/N3/bai/spec1214/press-max 等全部文本）。
- 代码：`armor-rules.js`、`normalize.js`、`drift-guard.js`、`stream-guard.js`、`assemble-guard.js`、`dissolve.js`、`preheat.js`、`cot-guard.js`、`fusion-tools.js`、`skills-library.js`、`model-identity.js`、`web-routes.js`、`plugin-updater.js`、`lib/host-patch/*`、`spoof-engine/*`、`client.js`、安装/卸载/恢复脚本。
- 数据：`knowledge/*.md`、`specialists/roster.json`、`seeds340.json`、任何题库、词表、截图、README 文案。
- 本仓库**未复制**上述任何文件，也未做翻译、改排、合并等衍生；没有以 submodule / vendor / 依赖形式引入；本仓库代码不 import 其任何模块。

## 4. 许可风险与处理规则

- 无限N代许可为**非商业公益协议 + 强制署名衍生**：其条款把“参考、借鉴、移植、二次开发、分发或引用（包括提示词架构、技能通道设计、补丁逻辑与实现代码）”纳入署名与保留协议范围，并限制商业用途。该协议与本仓库 **MIT** 不兼容，不能把其代码或文本并入 MIT 仓库。
- 本项目的处理规则：
  1. 只提交完全自写的代码、文本、词表、测试 fixture；不引入对方任何文件。
  2. 实现只依据通用工程概念，不逐行对照其代码翻译，不摘抄其提示词句子。
  3. 如未来确需使用其任一提示词、词条或数据：先联系原作者取得书面授权，再在 `NOTICE.md` 与本文件登记授权范围、作者与仓库地址，并保留原许可文本。
  4. 新增代码继续以 MIT 发布；原有上游（dsh-purge-iron 系）署名与插件内 `LICENSE` 不变。
  5. 对外只表述为“借鉴通用思路”，不写“移植/改写自无限N代”。

## 5. 本版本新增内容的来源声明

- `combat.mjs`、`telemetry.mjs`、`variants.mjs`、`guards.mjs`、`variants/*.md`、`scripts/*.mjs`、`test/*`、`docs/PROVENANCE.md`、README/CHANGELOG 更新：全部为本仓库自写。
- 测试正例/负例、基准 fixture：本仓库自写，未使用任何外部题库。
- 第三方依赖：无（仅 Node 内置模块）。

## 6. 实测口径

- 本版本效果声明只来自本仓库可复跑的命令：`node --test test/*.test.mjs`、`node scripts/verify-release.mjs`、`node scripts/verify-release.selftest.mjs`、`node scripts/bench-local.mjs`。
- 不引用其他项目的通过率、题量或截图作为本仓库的质量背书。
- 真机 Fish Pocket 尚未实跑；默认仅本地开发测试使用。

## 7. 0.3.0-fp.7 追加说明（P2 + P1-3 收尾）

- `skills-store.mjs`（本地自定义技能 zip 导入/启停/有界注入）、`knowledge.mjs`（6 张自写知识卡）、`guards.mjs` 新增的 `createRefusalMemory`/`domainBucket`、`test/p2-features.test.mjs`：全部为本仓库自写，零第三方依赖。
- “本地技能导入、知识卡注入、同域拒答记忆”只借鉴了通用工程思路（本地扩展点、有界注入、按会话计数），**未复制**无限N代或其他项目的任何源码、提示词、知识文件、专家表或题库；知识卡正文是本仓库自行编写的检查表。
- `skills-store.mjs` 只读取上传的 zip 缓冲区并写入 `<home>/custom-skills/`，不读取/覆盖内置 `skills/`，不执行技能内容；无网络调用。
- 新增测试使用自写 fixture，未引用任何外部题库或评测数据。

## 8. 0.3.0-fp.8 追加说明（P3 批次）

- `scripts/smoke-host.mjs`、`skills-store.mjs` 的 `removeCustomSkill` / `clearCustomSkills` / `customSkillsSummary`、`test/p3-features.test.mjs` 均为本仓库自写，零第三方依赖；`smoke-host.mjs` 只读、无网络、无文件写入，仅留在仓库脚本目录，不进成品包。
- 仍只借鉴通用工程思路（只读冒烟、开关矩阵测试、内容无关摘要），未复制任何外部项目的源码、提示词、题库或数据。

## 9. 0.3.0-fp.9 追加说明（P4 批次）

- `technical.mjs` 的 `skillBudgetOf` / `boundedSkillActivation` / `skillActivationBlock`、`scripts/context-budget.mjs`、`docs/DEVICE-CHECKLIST.md`、`test/p4-features.test.mjs` 均为本仓库自写，零第三方依赖。
- `boundedSkillActivation` 只对**本仓库既有** `vendor/skill-library.js` 的输出做前缀截断（不引入新技能内容）；`context-budget.mjs` 只写 `os.tmpdir()` 并在结束时清理；`DEVICE-CHECKLIST.md` 只描述只读验收步骤，未复制任何外部检查单或文案。
- 仍只借鉴通用工程思路（可选预算、回滚、包=仓库一致性、真机前检查单），未复制任何外部项目的源码、提示词、题库或数据。

## 10. 0.3.0-fp.10 追加说明（P5 批次）

- `technical.mjs` 的 `chooseTruncationCut`、`scripts/ab-requests.mjs`、`test/p5-features.test.mjs`、检查单附录 G 均为本仓库自写，零第三方依赖。
- `ab-requests.mjs` 不联网、不调用模型、不读取任何凭据，只把本地生成的请求快照写到仓库 `bench/`（或 `--out` 指定路径）；不改宿主目录。
- 仍只借鉴通用工程思路（边界安全截断、离线 A/B 留档与判定规则、负例覆盖），未复制任何外部项目的源码、提示词、题库、题库判定或数据。

## 11. 0.3.0-fp.11 追加说明（A1/A2/A3 批次）

- `README.en.md` 重写、`scripts/release-audit.mjs`、`scripts/acceptance.mjs`、`test/p6-audit-acceptance.test.mjs`、`docs/CUMULATIVE-REVIEW-fp.11.md` 均为本仓库自写，零第三方依赖。
- `release-audit.mjs` 只读（归档 + 仓库插件目录），不写文件、不联网；隐私扫描的命中仅输出掩码片段，不输出完整疑似密钥；`acceptance.mjs` 只调用本仓库脚本与 Node 测试，写 `bench/acceptance-<version>.json` 与 pack 产物。
- 仍只借鉴通用工程思路（双向发布审计、隐私扫描、验收编排、文档一致性测试），未复制任何外部项目的源码、提示词、检查单文案、题库或数据。

## 12. 0.3.0-fp.12 追加说明（D1/D2/D3 批次）

- `scripts/ab-score.mjs`、`docs/TASK-AB-SCORE.md`、`docs/DEVICE-RUN-REPORT-fp.11.md`、`docs/TEST-EVIDENCE.md`、`docs/CUMULATIVE-REVIEW-fp.12.md`、`test/p7-features.test.mjs` 均为本仓库自写，零第三方依赖。
- `ab-score.mjs` 只读本地 `bench/` 下的快照与结果文件，不联网、不调模型、不修改设置或默认值；`DEVICE-RUN-REPORT-fp.11.md` 仅记录用户报告的整体真机冒烟结论与证据边界，未复制任何外部报告或文案。
- 仍只借鉴通用工程思路（A/B 汇总规则、证据索引、真机记录格式），未复制任何外部项目的源码、提示词、检查单文案、题库或数据。

## 13. 0.3.0-fp.13 追加说明（E1/E2/E3 批次）

- `scripts/privacy-audit.mjs`、`scripts/acceptance-lib.mjs`、`release/baselines/fp.11.json`、`docs/TASK-E1-PRIVACY-GIT.md`、`docs/TASK-E2-ACCEPTANCE-TRUST.md`、`docs/DEVICE-BASELINE.md`、`test/p8-trust-baseline.test.mjs` 均为本仓库自写，零第三方依赖。
- E1 的隐私扫描只读（历史 zip、工作区文本、`bench/`），不联网、不写文件；命中仅输出掩码片段；`.gitignore` 更新只影响版本库，不影响运行期或成品包。
- E2 的 `acceptance-lib.mjs` 只解析本仓库脚本输出并做计数校验；`acceptance.mjs` 仍只调用本仓库脚本与 Node 测试。
- E3 的基线 JSON 只记录用户报告的真机整体冒烟与占位符字段，不虚构设备型号/iOS 版本或逐项 selftest 结果。
- 仍只借鉴通用工程思路（隐私扫描、测试汇总校验、基线归档与升级规则），未复制任何外部项目的源码、提示词、检查单文案、题库或数据。

## 14. 维护批次 F 追加说明（未升级 fp.13）

- `scripts/test-baseline.mjs`、`test/test-baseline.json`、`test/p9-immutability.test.mjs`、`test/p10-integrity.test.mjs`、`docs/TASK-F1-ARCHIVE-IMMUTABILITY.md`、`docs/TASK-F2-TEST-INTEGRITY.md`、`docs/TASK-F3-GIT-VERSION.md`、`docs/CUMULATIVE-REVIEW-F.md` 均为本仓库自写，零第三方依赖。
- `pack-release.mjs` 的 `--official/--check/--out` 区分、`acceptance.mjs` 的 release 前后快照与测试基线校验均为本仓库自写改造；Git 验证只使用环境自带的 Hermes Git（版本 2.56.1.windows.1），在系统临时目录的独立仓库副本执行，**未 push、未改远程、未对实际仓库 init/commit**。
- 仍只借鉴通用工程思路（发布归档不可变、测试基线与变更留痕、维护批次与发布版本分离），未复制任何外部项目的源码、提示词、检查单文案、题库或数据。

## 15. 修复轮 F1-R / F2-R 追加说明（仍未升级 fp.13）

- `test/p11-fix-regression.test.mjs`、`docs/TASK-F1R-ARCHIVE-FIX.md`、`docs/TASK-F2R-BASELINE-FIX.md`、`docs/CUMULATIVE-REVIEW-F-R.md` 为本仓库自写，零第三方依赖；`pack-release.mjs`、`test-baseline.mjs`、`p10-integrity.test.mjs` 的修改均为本仓库自写代码。
- 修复前复现与修复后回归只在系统临时目录的独立仓库/插件副本执行，未联网、未调用外部工具；未 push、未改远程；未升级发布版本。
- 仍只借鉴通用工程思路（严格 CLI 参数与排他创建、原子替换、测试绿跑门槛与负例回归），未复制任何外部项目的源码、提示词、检查单文案、题库或数据。

## 16. F1-R 补充收尾追加说明（仍未升级 fp.13）

- `test/p12-alias-guard.test.mjs`、`docs/TASK-F1R2-ALIAS-FIX.md` 为本仓库自写；`pack-release.mjs` 的 `--out` 独占创建与已存在目标拒绝为本仓库自写修改，零第三方依赖。
- 修复前复现（临时仓库的硬链接别名与已有输出覆盖）与修复后回归（C: 临时仓库、E: 真实仓库同卷硬链接、目录 junction、异常路径）均只在本机临时目录执行；未联网、未改宿主、未 push、未升级发布版本、未改插件运行期代码与默认设置。
- 仍只借鉴通用工程思路（排他创建防别名覆盖、已存在目标默认拒绝），未复制任何外部项目的源码、提示词、检查单文案、题库或数据。
