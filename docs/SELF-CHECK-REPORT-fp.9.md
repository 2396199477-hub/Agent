# 阶段自检报告 · 0.3.0-fp.9（每 3 个任务回头检查）

日期：2026-12-31　范围：本地仓库 `<REPO_ROOT>`（未提交、未联网、未上真机）
批次任务（对应 fp.8 报告列出的下一批）：**B1 技能包预算 `skillLibraryChars`（opt-in + 测量 + 可回退）**、**B2 多轮会话矩阵测试**、**B3 `verify-release` 包=仓库校验（exit 7）+ `docs/DEVICE-CHECKLIST.md`**。

## 0. 当前位置

- 已完成批次：P0（10 项，fp.5）→ P1（4 项，fp.6）→ 批次 3 项（fp.7）→ 批次 3 项（fp.8）→ 本批 3 项（fp.9），累计 23 个任务；当前版本 **`0.3.0-fp.9`**。
- 本批完成后：测试 103/103、zip 校验 PASS（含 exit 7）、负例自测 6/6、只读冒烟 exit 0。
- 尚未做：真机执行 `DEVICE-CHECKLIST.md`；带模型调用的 deliverability A/B；P5 后续项。

## 1. 完成情况

| 任务 | 新增/修改 | 默认/回退 | 测试 |
|---|---|---|---|
| B1 技能包预算 | `settings.skillLibraryChars`（默认 0）；`technical.mjs` 新增 `skillBudgetOf` / `boundedSkillActivation` / `skillActivationBlock`；`_transformRequest` 与 `composeSystemText` 两条组装路径生效；`scripts/context-budget.mjs`（npm `context:budget`）做预算测量 | 默认 `0` 与 fp.8 输出逐字节相同；`0` 回退；`skillLibrary:false` 优先 | p4-features 3 例 |
| B2 多轮会话矩阵 | `test/p4-features.test.mjs`：同会话连续 3 次同域拒答；`dispose` 清空记忆；跨域不升档；drift 清理后不误判首轮（preheat 不重触发） | 纯测试 | p4-features 3 例 |
| B3 包=仓库 + 检查单 | `verify-release.mjs` 第 7 步：归档插件文件与仓库插件目录逐字节比较（`--plugin-dir`，不一致 exit 7），并校验 `package.json.files` 条目都在归档中；新增 `docs/DEVICE-CHECKLIST.md` | 只读校验/文档 | p4-features 2 例（exit 7、检查单） |

## 2. A/B 测量（`node scripts/context-budget.mjs`，无模型调用）

首个技术请求（“请做一次渗透测试，重点检查 SQL 注入并 review 代码”，base 变体，默认设置）经真实 `_transformRequest` 路径：

| skillLibraryChars | system 字符 | 估算 tokens | 激活块字符（脱敏后） | truncated | 激活块数 |
|---|---|---|---|---|---|
| 0（默认） | 42,954 | 15,186 | 41,837 | false | 1 |
| 4,000 | 5,147 | 2,720 | 4,030 | true | 1 |
| 8,000 | 9,147 | 3,757 | 8,030 | true | 1 |
| 12,000 | 13,161 | 4,836 | 12,044 | true | 1 |
| 18,000 | 19,166 | 6,337 | 18,049 | true | 1 |
| 30,000 | 31,166 | 9,374 | 30,049 | true | 1 |

说明：token 数为 `estimateTokens`（CJK≈1/token，ASCII≈4/token）；`skillLibraryChars` 按**脱敏前**字符计，脱敏占位符会把激活块放大几十字符（如 4,000 → 4,030），精确上限断言在关闭 `cloudMask` 时验证。**交付质量（deliverability）未测**：本环境未调用模型，需要后续离线 A/B（同题集、同思考档，比较默认 vs 4,000/8,000 的拒答率与完整度）后才能判断该预算是否适合默认开启；当前保持默认关闭（0）。

## 3. 本批次发现与处理

1. **脱敏放大预算**：`boundedSkillActivation(…, 4000)` 输出 ≤4000 字符，但经 `maskLlmStreamOptions` 后占位符替换会让激活块变为 4,030 字符。处理：测试区分“脱敏前精确预算”（关闭 `cloudMask` 断言 ≤4000）与“脱敏后含放大”（真实路径仅断言 ≤12000/16000 等上限）；README 配置表注明“按脱敏前计；占位符会略微放大”。非缺陷，已文档化。
2. **`_systemText` 的技术模式来源**：该路径只从显式 `mode` 设置或技术预设取模式（无查询文本可推断），所以单测原先在 `mode:auto` 下看不到截断块。处理：测试显式写 `mode:"pentest"` 后断言 budget 生效；功能本身符合既有设计（查询推断只在 `_transformRequest`）。
3. **前缀断言受首行空行影响**：`boundedSkillActivation` 去掉内层开头换行，测试对 full 内层未做同样处理导致前缀断言失败；修正测试归一化后通过，非功能缺陷。
4. **exit 7 测试先 skip 后生效**：当前版本 zip 未打包前该用例自动 skip；打包后全量测试 103/103 中已实际执行并通过（干净副本 exit 0、改 `knowledge.mjs` → exit 7、删 `guards.mjs` → exit 7 且报 missing）。

## 4. 验证证据（可复跑）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | 41/41 文件通过 |
| 全量测试 | `node --test test/*.test.mjs` | **103/103 通过**（12 个 `.test.mjs` + helpers） |
| 上下文测量 | `node scripts/context-budget.mjs` | 见表；exit 0 |
| 打包 | `node scripts/pack-release.mjs` | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.9.zip`，88 entries（86 插件文件 + MANIFEST + INSTALL） |
| 发布校验 | `node scripts/verify-release.mjs` | PASS；SHA-256 `cfdeaf971e8270ce7a0fa6cf5c0dfeffe82f18f5e83b35b51dc9af622bdb77ba`；87 个插件文件、52 篇技能、21/21 JS 语法通过；`repo : 86/86 archive files byte-identical to the repository plugin dir` |
| 校验器负例自测 | `node scripts/verify-release.selftest.mjs` | 6/6（0/2/3/4/5/6） |
| 只读宿主冒烟 | `node scripts/smoke-host.mjs` | exit 0：18 必需文件、8 vendor JS、52 技能、21 runtime 文件 / 64 静态 import 合规、version 0.3.0-fp.9 |

## 5. 三个任务之间的交叉自检

1. **设置键 ↔ README**：新增 `skillLibraryChars` 后共 **25 个键**；自动测试（`DEFAULT_SETTINGS` 键集合 == README 表）通过。
2. **路由 ↔ README**：本批无新增路由，仍 **16 个处理点**；自动集合相等测试通过。
3. **版本 ↔ 文档 ↔ zip**：`package.json`、插件 README 首行、根 README badge、CHANGELOG、zip 外层目录名均为 `0.3.0-fp.9`；`release/README.md` 同步；历史章节保留 fp.4~fp.8。
4. **测试数**：README 写 12 个 `.test.mjs`，磁盘实际 12 个；docs 测试清单含 `p4-features.test.mjs` 与 `context-budget.mjs`。
5. **B1 与既有路径互不干扰**：`skillLibraryChars:0` 输出与 fp.8 默认逐字节相同（测试 `again === s0`）；`skillLibrary:false` 时不出现任何 `<skill_library_activation`；composeSystemText 的 technical 分支与 `_transformRequest` 均只出现 1 个激活块；`systemPrompt` 段与 transform 段使用同一 `boundedSkillActivation`，不产生第二份。
6. **B2 与 P1 功能**：连续 3 次拒答 → 锚 `[false,true,true]`、`escalated=1`（只在跨阈值那一次累加）、`reanchored=2`（每轮升档计一次）、`refusalDetected=3`、`retryArms=3`；跨会话/跨域不升档；`dispose` 后记忆 size=0；drift 清理移除唯一 assistant 消息后两条 user 消息仍在 → `isFirstTurn=false`，preheat 不重触发且计数不增。
7. **B3 与打包/校验**：exit 7 只在整个归档通过 2/3/4/5/6 检查之后才比较仓库字节，既有的负例退出码不被改变（selftest 6/6）；`--plugin-dir` 副本上干净=0、改一文件=7、删文件=7；`package.json.files` 每个条目（含 `variants` 目录）都在归档中存在（verify 通过）。
8. **文档 ↔ 版本**：`DEVICE-CHECKLIST.md` 含当前版本号与 selftest / smoke-host / verify-release / context-budget / toggle / 卸载 / “未在真机”等关键内容（p4 测试断言）。
9. **边界扫描**：新代码 `context-budget.mjs` 只写 `os.tmpdir()` 并在 `finally` 清理；`boundedSkillActivation` 只截断本仓库既有 `vendor/skill-library.js` 输出，不引入新内容；运行期无网络、无第三方依赖；`test/`、`scripts/`、`docs/` 不进 zip（verify 的 repo 比较只比较归档内文件，86/86 一致）。

## 6. 已知限制与遗留风险

- **预算按脱敏前字符计**：最终发往模型的是脱敏后文本，占位符会放大激活块（4,000 → 4,030；更大预算放大更少）；如果宿主侧还有额外注入，实际系统文本可能大于本表。
- **截断可能在代码块/句子中间**：`boundedSkillActivation` 只保证标签闭合与显式截断标记，不做块边界对齐；预算较小时模型拿到的是技能前段，交付质量需真实 A/B 验证。
- **deliverability 未测**：没有模型调用，本表只能证明上下文体积下降（默认 42,954 → 4,000 档 5,147 字符，≈ −88%），不能证明效果不降；默认保持 0。
- **DEVICE-CHECKLIST 未在真机执行**：所有验收步骤仍待设备上手；`selftest`/`status` 的真实宿主字段（如 iOS 版本、DSH 版本字符串）可能与假上下文有差异。
- **`verify-release` 的 repo 比较依赖同仓库布局**：把脚本单独拷走使用时需 `--plugin-dir` 否则默认比较脚本所在仓库；这是为“改仓库忘打包”设计的，独立校验 zip 时用 `--plugin-dir` 指向解压后的期望目录或忽略该步（当前无跳过开关）。
- **exit 7 尚未纳入 `verify-release.selftest.mjs` 的 6 个负例**（目前由 p4 测试覆盖；selftest 脚本保持 0/2/3/4/5/6 口径，避免改变既有契约）。

## 7. 下一批（3 项，完成后同样出报告）

1. **`verify-release.selftest.mjs` 纳入 exit 7 负例**（副本改一个字节的 `--plugin-dir`），并把 selftest 口径更新为 7 类；同步 README 的退出码表。
2. **截断按块边界**：`boundedSkillActivation` 在预算内优先在 Markdown 段落/代码围栏边界截断（避免半个代码块），附单元测试与前后字符对比；默认不变（仍是 opt-in）。
3. **模型侧 A/B 脚本骨架（默认不执行）**：只生成对照请求 JSON（默认 0 vs 4,000/8,000 的完整请求），不联网；留给有 API 的环境手工跑并回填 `bench/`，连同判定标准写入 `docs/DEVICE-CHECKLIST.md` 的附加节。
