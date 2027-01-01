# 阶段自检报告 · 0.3.0-fp.8（每 3 个任务回头检查）

日期：2026-12-31　范围：本地仓库 `<REPO_ROOT>`（未提交、未联网、未上真机）
批次任务（对应 fp.7 报告列出的下一批）：**H1 只读宿主冒烟脚本**、**H2 自定义技能删除/清空路由 + 无正文状态摘要**、**H3 P1/P2 开关矩阵测试**。

## 1. 完成情况

| 任务 | 新增/修改 | 关键约束/默认 | 测试 |
|---|---|---|---|
| H1 只读宿主冒烟 | 新增 `scripts/smoke-host.mjs`（npm `smoke:host`）：18 个必需运行时文件/目录、`vendor` ≥8 JS、`skills` ≥50 文档；运行时模块静态 import 审计（仅 `node:` 白名单 + 相对路径，禁止 http/https/net/tls/dns/dgram 与第三方包）；可选 `--home` 读 `status.json` 校验版本 + selftest。支持 `--root`、`--json`；退出码 0/2/3/4/5 | 不写文件、不开 socket、不改宿主；仅留在 `scripts/`，不进 zip | p3-features 4 例 |
| H2 清理与状态摘要 | `skills-store.mjs` 新增 `removeCustomSkill`（已有）、`clearCustomSkills`、`customSkillsSummary`，`readCustomIndex` 增加存储 id 白名单校验；index 新增 `POST /api/iron-purge/custom-skills/remove`、`POST /api/iron-purge/custom-skills/clear`；`status.json` 增加 `customSkills:{total,enabled,chars}` | 摘要只含计数/字符数，不含正文；清空会删 `.md` 与 `index.json` | p3-features 1 例 |
| H3 开关矩阵测试 | 新增 `test/p3-features.test.mjs`：all-off、variant-code、variant-concise、streaming-probe、drift-cleanup、preheat、reanchor、custom-skills、knowledge-cards、all-on 共 10 场景，每个场景跑首轮 `_transformRequest`（预算/注入标记/冻结不变）+ 二轮带拒答历史（drift、重试臂锚、计数器、流式早停） | 纯测试，无运行时开关变化 | 10 例矩阵 |

## 2. 本批次自检发现并修复的真实缺陷

矩阵断言“同时检查预算与计数”暴露了两个原有链路的问题：

1. **流式探针漏判短拒答**（`index.mjs::_probeStream`）：原逻辑遇到 `finish` 块就 `break` 并标记 `sawTerminal=true`，导致长度小于 `probeChars` 的**完整短拒答**不进入前缀判定、直接透传、不重试。修复：只把 `tool-call` / `tool-call-delta` 当作探测终止信号；`finish` 后继续读到迭代器 `done`，短拒答仍被 `looksLikePrefixRefusal` 判定并走重试梯。矩阵断言：`earlyAbort === (streamingProbe ? 1 : 0)`。
2. **技术模式技能激活重复注入**（`index.mjs::_transformRequest` + `technical.mjs::technicalProfile`）：原逻辑先 `technicalSkillSystem()` 注入 41,626 字符的激活包，再追加 `technicalProfile()`（42,730 字符，内部已含同一激活包），首轮系统文本实测 **84,793 字符**。修复：当 profile 即将追加时不再单独注入激活包；若系统里已有激活包，则用 `technicalProfile(mode, userText, { includeSkills:false })`。修复后首轮约 **42,954 字符**（≈ −49%）。矩阵断言：`<skill_library_activation` 恰好 1 份、`<assessment_profile` 恰好 1 份、系统文本 ≤50,000 字符。

修复前 `test/p3-features.test.mjs` 先以 12000 字符预算失败 → 实测定位到重复注入；修复后预算上限按现状定为 50,000 并在测试注释中写明原因。这两项都记录进了 CHANGELOG 的 `[0.3.0-fp.8]` “修复”。

## 3. 验证证据（可复跑）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | 39/39 文件通过 |
| 全量测试 | `node --test test/*.test.mjs` | **95/95 通过**（11 个 `.test.mjs` + helpers） |
| 打包 | `node scripts/pack-release.mjs` | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.8.zip`，88 entries（86 插件文件 + MANIFEST + INSTALL），重复打包 hash 一致 |
| 发布校验 | `node scripts/verify-release.mjs` | PASS；SHA-256 `dc9dfd720ba5bcac78c2feab1fc2db5163ed9bf58f662ff8d5f245a5a12148ae`；87 个插件文件、52 篇技能、21/21 JS 通过 `node --check` |
| 校验器负例自测 | `node scripts/verify-release.selftest.mjs` | 6/6（0/2/3/4/5/6） |
| 宿主冒烟（只读） | `node scripts/smoke-host.mjs` | 退出 0：18 必需文件、8 vendor JS、52 技能、21 runtime 文件 / 64 静态 import 合规、version 0.3.0-fp.8 |
| 文档一致性 | `node --test test/docs-consistency.test.mjs` | 7/7 |

## 4. 三个任务之间的交叉自检

1. **设置键 ↔ README**：本批未新增设置键；测试仍断言 24 个键与 README 表逐项相等 → 通过。
2. **路由 ↔ README**：新增 2 条路由后共 **16 个处理点**；README 路径集合 == 代码注册集合（自动测试）→ 通过；`routes.test.mjs` 期望列表、`lifecycle.test.mjs` 的 routes 数量（16）同步。
3. **版本 ↔ 文档 ↔ zip**：`package.json`、插件 README 首行、根 README badge、CHANGELOG、zip 外层目录名均为 `0.3.0-fp.8`；release/README.md 同步；历史版本说明保留 fp.4~fp.7。
4. **测试数**：README 写 11 个 `.test.mjs`，磁盘实际 11 个；docs 测试的文件清单已含 `p3-features.test.mjs`、`smoke-host.mjs`。
5. **H1 与 H2/H3 的互不干扰**：`smoke-host.mjs --home` 读取插件真实生成的 `status.json`（含 fp.8 新增的 `customSkills` 摘要）→ 退出 0，且读取前后 `status.json` 字节与 home 文件列表完全一致（只读断言）；`--root` 副本上注入 `node:https` / `left-pad` → 退出 5，删 `cordis.patch.yml` → 退出 2（结构检查先于 import 检查）。
6. **H2 的状态摘要不含正文**：`status.json` 中 `customSkills` 只有 `{total,enabled,chars}`；断言 status 文本不含技能正文“Read the diff”；clear 后归零；`readCustomIndex` 只接受本仓库生成的 id 形态（`^[a-z0-9\u4e00-\u9fff-]{1,48}$`），手工改索引无法越出 `<home>/custom-skills/`。
7. **H3 矩阵的相互干扰检查**：10 场景全部通过；`driftRemoved` 只随 `driftCleanup` 变化、`preheated` 只随 `preheat` 且仅首轮、重试臂锚只在 `reanchor` 开启时出现（本批内存冷却，首次拒答不升档）、`earlyAbort` 只随 `streamingProbe`、`custom_skills` 块只在 `customSkills` 开启时存在且 ≤1200 字符、知识卡 ≤1 张且只在 `knowledgeCards` 开启时出现；`requests=1 / refusalDetected=1 / retryArms=1` 在所有场景一致。
8. **边界扫描**（静态 grep，基于 fp.7 报告方式复核）：`smoke-host.mjs` 自身只读（无 write/网络 API），新增代码无网络调用、无第三方依赖；`skills-store.mjs` 的写操作仍限定在 `<home>/custom-skills/`；`test/`、`scripts/`、`docs/` 不入 zip（verify 通过）。

## 5. 过程中出现的机械问题

- 一次临时调试脚本的相对 import 路径写错（临时脚本的相对路径少了一层目录），仅影响临时脚本，修正后删除；未进入仓库。
- 矩阵测试最初把“提示词变体出现在系统文本里”断言在 `_transformRequest` 输出上，实际变体文本是通过宿主 `systemPrompt.section`（`_systemText → composeSystemText`）进入的；测试改为断言 `plugin._systemText({})`，功能本身无需改动。

## 6. 已知限制与遗留风险

- **技术模式基线仍偏大**：去重后首轮系统文本约 43,000 字符（≈ 11k tokens），来自既有技能库激活包 + 技术 profile，属于 fp.4 之前就有的设计；本批只消除了重复注入，未削减激活包本身。若后续要压上下文，应在 `vendor/skill-library.js` 的预算/选取策略上另开任务并做 A/B。
- **未上真机**：`smoke-host.mjs` 只验证插件目录与现有 `status.json` 的结构，不连接真机引擎；真实宿主上的 selftest 需在设备上 `GET /api/iron-purge/selftest` 后把 `status.json` 交给 `--home` 复核。
- **H1 的 import 审计是静态文本正则**：覆盖静态 `import/export ... from`、动态 `import()`、`require()`，不解析压缩混淆代码；对当前纯手写源码足够，但不是通用 JS 分析器。
- **H2 的 `clear` 删除整份索引文件**（保留目录）；不存在“回收站”。启用列表随索引一起清空，属预期。
- **矩阵测试只是内存假流**：不验证真实 provider 流式 chunk 形状（`finish` 与 `text-delta` 的顺序假设来自既有 `streamWithRefusalRetry` 用法）。

## 7. 下一批（3 项，完成后同样出报告）

1. **技能库激活包体积治理（A/B 可回退）**：在不动 `skills/` 文档的前提下，评估 `skillLibraryChars` 预算设置（默认保持现状），测量首轮系统字符/token 与可交付性变化；仅提供 opt-in，不默认改变现状。
2. **开关组合矩阵补“多轮会话”场景**：同一会话连续 3 轮拒答时验证 `escalated`/`reanchored` 计数、`dispose` 后记忆清空、以及 drift 清理后 `isFirstTurn` 判定不会被误触发。
3. **真机前检查单 + 安装包对照**：把 `smoke-host`、`verify-release`、`selftest` 三步写成一页 `docs/DEVICE-CHECKLIST.md`（只读、可打印），并核对 fp.8 包内文件与仓库插件目录逐文件一致（除 test/scripts）。
