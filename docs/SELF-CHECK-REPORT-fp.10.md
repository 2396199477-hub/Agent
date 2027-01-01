# 阶段自检报告 · 0.3.0-fp.10（每 3 个任务回头检查）

日期：2026-12-31　范围：本地仓库 `<REPO_ROOT>`（未提交、未联网、未调模型、未上真机）
批次任务（对应 fp.9 报告列出的下一批）：**C1 `verify-release.selftest` 纳入 exit 7（7 类）**、**C2 `boundedSkillActivation` 改为块边界截断**、**C3 离线模型侧 A/B 请求生成器 + 检查单附录 G**。

## 0. 当前位置

- 已完成批次：P0（10 项，fp.5）→ P1（4 项，fp.6）→ fp.7（3 项）→ fp.8（3 项）→ fp.9（3 项）→ **fp.10（3 项）**，累计 **26 个任务 / 6 个批次**。
- 当前版本 **`0.3.0-fp.10`**；设置 25 个键、路由 16 个处理点、测试 13 个 `.test.mjs`。
- 本批完成后：测试 **108/108**、zip 校验 PASS（含 repo 86/86 字节一致）、负例自测 **7/7**（0/2/3/4/5/6/7）、只读冒烟 exit 0。
- 尚未做：真机执行 `DEVICE-CHECKLIST.md`；带模型调用的 A/B 执行与评分（本批只生成离线请求快照与判定规则）。

## 1. 完成情况

| 任务 | 新增/修改 | 默认/边界 | 测试 |
|---|---|---|---|
| C1 selftest 7 类 | `scripts/verify-release.selftest.mjs` 新增 exit 7 场景（好归档 + 在仓库副本 `knowledge.mjs` 追加一行 → `--plugin-dir` 指向副本）；头部注释与输出更新为 7 类 | 仅改负例自测脚本，不影响校验逻辑 | p5-features 1 例 |
| C2 块边界截断 | `technical.mjs` 新增 `chooseTruncationCut(inner, room)`；`boundedSkillActivation` 改用它：优先闭合代码围栏 / 空行（段落）/ 整行边界，落入未闭合围栏内则回退到围栏之前，最后才硬截断 | `skillLibraryChars:0` 默认输出不变；仍 opt-in | p4 3 例（回归）+ p5 2 例（新增） |
| C3 离线 A/B + 检查单 | 新增 `scripts/ab-requests.mjs`（npm `ab:requests`）：经真实 `_transformRequest` 在临时 home 生成 `0/4000/8000` 三档请求（system + 非 system 消息 + token 估算）与 `rubric`，写 `bench/ab-requests-<version>.json`；不联网、不调模型、不读凭据。`docs/DEVICE-CHECKLIST.md` 新增附录 G（生成 → 受控发送 → 写 `bench/results/` → 按 `decisionRule` 判定 → 记录） | 默认不执行；脚本只写 `bench/` 或 `--out` | p5-features 2 例 |

## 2. 截断前后对比（`context-budget.mjs`，同一技术请求，无模型调用）

| skillLibraryChars | fp.9 system 字符 / 激活块字符 / tokens | fp.10 system 字符 / 激活块字符 / tokens | 变化 |
|---|---|---|---|
| 0（默认） | 42,954 / 41,837 / 15,186 | 42,954 / 41,837 / 15,186 | 不变（逐字节） |
| 4,000 | 5,147 / 4,030 / 2,720 | 5,013 / 3,896 / 2,686 | 边界回退 −134 字符 |
| 8,000 | 9,147 / 8,030 / 3,757 | 9,008 / 7,891 / 3,722 | −139 字符 |
| 12,000 | 13,161 / 12,044 / 4,836 | 12,913 / 11,796 / 4,774 | −248 字符 |
| 18,000 | 19,166 / 18,049 / 6,337 | 18,868 / 17,751 / 6,262 | −298 字符 |
| 30,000 | 31,166 / 30,049 / 9,374 | 30,725 / 29,608 / 9,264 | −441 字符 |

说明：fp.10 的激活块在脱敏前 ≤ budget，脱敏后仍会因占位符略微放大（如 4,000 档 3,896 是含截断标记与回退后的脱敏后长度）。回退掉的是“预算末尾那一段不完整围栏/半行”，换来的是**代码围栏成对、不会给模型半个代码块**；真实 pentest 包在 4,000 / 8,000 / 12,000 三档测试断言围栏数为偶数且内容是全量包内层前缀。

## 3. 本批次发现与处理

1. **边界回退会让块略小于预算**（见上表 −134 到 −441 字符）：这是有意的取舍——宁可少给几行不完整内容，也不把半个代码块送进系统提示；p4 旧断言“使用预算 >3000 字符”仍通过（4,000 档内层 >3,000）。
2. **`ab-requests.mjs` 依赖 `test/helpers.mjs`**：作为仅在仓库内使用的开发脚本，它需要 `test/` 目录存在；不进成品包，不用于设备。已在脚本头部与 PROVENANCE 说明。
3. **需要当前版本 zip 的两个测试会自动 skip**：`p4` 的 exit 7 用例与 `p5` 的 selftest 7 类用例在未打包时 `t.skip`，打包后全量测试中实际执行并通过（108/108，skipped=0）。因此发布前请按 `pack → verify → selftest → 全量测试` 顺序收尾；README 已加“顺序提示”说明这一点。
4. **脱敏后长度不可直接用预算断言**：本批的 `context-budget` 与 `p5` 用真实流路径读到的 4,000 档激活块为 3,896（含截断标记）；精确的“≤budget”断言仍在 `cloudMask:false` 下做，README 配置表与 fp.9 报告口径保持一致。

## 4. 验证证据（可复跑）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | 43/43 文件通过 |
| 全量测试 | `node --test test/*.test.mjs` | **108/108 通过**（13 个 `.test.mjs` + helpers，0 skipped） |
| 打包 | `node scripts/pack-release.mjs` | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.10.zip`，88 entries（86 插件文件 + MANIFEST + INSTALL） |
| 发布校验 | `node scripts/verify-release.mjs` | PASS；SHA-256 `5c0785eb0de9fd3a40ba9c288dcff69c291b596e35d03e3735894ac9ae15e759`；87 插件文件、52 技能、21/21 JS 语法通过、`repo : 86/86 archive files byte-identical to the repository plugin dir` |
| 负例自测 | `node scripts/verify-release.selftest.mjs` | **7/7**：0 良品、2 损坏、3 缺文件、4 版本漂移、5 多余文件、6 语法错、**7 包≠仓库** |
| 只读宿主冒烟 | `node scripts/smoke-host.mjs` | exit 0：18 必需文件、8 vendor JS、52 技能、21 runtime 文件 / 64 静态 import 合规、version 0.3.0-fp.10 |
| 上下文测量 | `node scripts/context-budget.mjs` | 见第 2 节表，exit 0 |
| 离线 A/B 快照 | `node scripts/ab-requests.mjs` | 写入 `bench/ab-requests-0.3.0-fp.10.json`（3 条请求，offline:true、modelCalled:false） |

## 5. 三个任务之间的交叉自检

1. **设置 ↔ README**：本批未新增设置键，仍 25 个；`DEFAULT_SETTINGS` 键集合 == README 默认设置表（自动测试）→ 通过。
2. **路由 ↔ README**：未新增路由，仍 16 个处理点；README 路径集合 == 注册集合 → 通过。
3. **版本 ↔ 文档 ↔ zip**：`package.json`、插件 README 首行、根 README badge、CHANGELOG、检查单版本、zip 外层目录名均为 `0.3.0-fp.10`；release README 的历史版本保留 fp.4~fp.9。
4. **测试数 ↔ README**：README 写 13 个 `.test.mjs`，磁盘实际 13 个；docs 测试清单含 `p5-features.test.mjs` 与 `ab-requests.mjs`。
5. **C1 与既有 6 类**：selftest 的负数用例顺序不变（2/3/4/5/6 先于 7 触发），原有 6 类退出码不受影响；`.selftest` 输出的 7 行逐类通过；`verify-release` 的 exit 7 比较仅在 0~6 全过后执行。
6. **C2 与 C1/打包**：截断只改 `technical.mjs` 输出内容，不改导出签名；`skillLibraryChars:0` 路径完全不经过截断（`full.length <= maxChars` 不可达，因为 0 直接返回 full），p4 回归断言默认输出与 fp.8 `s0` 逐字节相同；zip 的 manifest 与仓库 86/86 一致。
7. **C3 与边界约束**：`ab-requests.mjs` 源码静态检查不含 `node:http/https/net/tls/dns/dgram`、不含 `fetch(`、不含 api_key/authorization 字样；运行只写 `--out`/bench，临时 home 清理；快照中三档 `systemChars` 单调（42,954 > 9,008 > 5,013）；0 档无 `truncated="true"`、4,000/8,000 档有；`messages` 不含 system（system 单独携带），user 消息保留（脱敏后）。
8. **文档 ↔ 代码**：`DEVICE-CHECKLIST.md` 含当前版本、7/7 selftest 说明、A/B 附录 G（`ab-requests`、`bench/results`、`decisionRule`、`skillLibraryChars` 等关键字均有测试断言）；README 命令注释含 7 类说明，exit 7 写入退出码表。
9. **产物位置**：`bench/ab-requests-0.3.0-fp.10.json` 与 `bench/results-*.json` 均为仓库根 `bench/` 的开发产物，不在插件目录、不进 zip（verify 的 repo 比较只覆盖归档内 86 个文件）。

## 6. 已知限制与遗留风险

- **交付质量仍未测**：本批只完成“可复现的离线请求快照 + 判定规则 + 手工流程”，没有模型调用；`skillLibraryChars` 默认仍是 0，任何档位都未证明效果不降。附录 G 的 A/B 尚未执行。
- **块边界回退可能丢掉靠后的匹配技能**：`boundedSkillActivation` 只保留原激活包开头到某一边界；原包后半部分（含按查询即时匹配的技能块）在预算较小时可能整段被截掉。这是预算本身的取舍，需 A/B 观察对任务命中的影响。
- **快照含脱敏后的提示词内容**：`bench/ab-requests-*.json` 里是完整 system 文本（含占位符与图例），只应留在本地开发环境，不要提交/外发。
- **`chooseTruncationCut` 是行级启发式**：不解析 Markdown 语义（表格、缩进代码块等未识别为围栏）；围栏判定按行首 ```` ``` ````，标准三反引号围栏覆盖，但不覆盖 `~~~` 围栏。
- **`DEVICE-CHECKLIST` 仍未在真机执行**；`ab-requests.mjs` 依赖 `test/helpers.mjs`，只在仓库内可用。
- **`verify-release` exit 7 默认比较固定仓库目录**：在非仓库环境单独使用需 `--plugin-dir` 指向期望目录；目前没有“跳过 repo 比较”的开关。

## 7. 下一批（3 项，完成后同样出报告）

1. **A/B 结果汇总器 `scripts/ab-score.mjs`**：本地读取 `bench/results/ab-*.json` + 快照的 rubric，按 `decisionRule` 输出每档 pass/partial/fail 计数、通过率、是否建议调整默认（只读、不联网；无结果文件时给出明确提示）。
2. **一条命令的发布校验编排 `scripts/release-check.mjs`**：按 `syntax → pack → verify → selftest → smoke → 全量测试` 顺序执行并逐项回报；失败即停，不联网、不写宿主；同步 npm `release:check`。
3. **证据索引文档 `docs/TEST-EVIDENCE.md`**：把各版本（fp.5~fp.11）的测试数、zip SHA-256、selftest 口径、报告文件集中成一张表，并在 README “开发与自检”链接，避免历史数字散落。
