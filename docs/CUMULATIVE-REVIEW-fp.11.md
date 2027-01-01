# 累计审查报告 · 0.3.0-fp.11（A1 / A2 / A3 完成后）

- 审查日期：2026-12-31（Asia/Shanghai）
- 审查对象：`<REPO_ROOT>`（IronPurge for Fish Pocket 本地仓库副本；未 commit / 未 push）
- 当前版本：**`0.3.0-fp.11`**；当前成品包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`
- 审查环境声明：**仅在模拟宿主（假 Cordis 上下文）+ 静态检查 + 本机 Node 脚本中验证；未在真机 Fish Pocket 上运行，未调用模型 API，插件运行期无网络。** 本报告中的“通过”均指模拟环境/本机验证通过，不等同于真机通过。
- 累计进度：7 个批次、29 个任务（P0 10 + P1 4 + fp.7 3 + fp.8 3 + fp.9 3 + fp.10 3 + fp.11 3）

---

## 0. 结论（摘要）

| 项 | 结论 | 关键证据 |
|---|---|---|
| **A1 文档与版本统一** | 完成，模拟环境通过（文档一致性测试） | 英文 README 从 fp.4 重写至 fp.11 对齐；中文 README 修正 4 处遗留口径；`package.json` / 中英文 README badge / CHANGELOG / 插件 README / release README / 检查单版本一致；EN 与中文的 API 路径集合均等于代码注册集合（13 条路径 / 16 处理点）；25 个默认设置键在 EN 默认块中齐全 |
| **A2 发布完整性与隐私检查** | 完成，通过；未发现意外打包或隐私命中 | 新增 `scripts/release-audit.mjs`（npm `audit:release`）；对 fp.11 归档：`release-audit: PASS`，**86 个声明文件 ⇄ 87 个归档文件（86 + MANIFEST）双向完整**，**0 个开发/禁止文件进包**，**0 个隐私/密钥命中**（扫描 87 个文本文件 / 618,780 字节），86/86 字节一致；25 个仓库内开发专用文件（test/ + scripts/）按设计排除 |
| **A3 独立回归与宿主验收** | 模拟环境回归 **7/7 步通过**、**115/115 测试通过**；**失败项：无**；真机待验证项 10 类（见第 3 节） | `scripts/acceptance.mjs`（npm `acceptance`）按 syntax → pack → verify → verify-negative → smoke → privacy → tests 执行；结果写入 `bench/acceptance-0.3.0-fp.11.json`；报告即本文件 |
| **是否进入 Fish Pocket 真机运行** | **建议：可进入真机“只读验收”阶段**（满足前置条件），但**本报告不宣称真机已通过**；是否最终启用由真机结果按 `docs/DEVICE-CHECKLIST.md` 决定 | 真机步骤、期望值、回退与记录表见 `docs/DEVICE-CHECKLIST.md`；默认设置保持保守（新开关全关/中性） |

当前 zip：大小 307,616 字节；SHA-256 `cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051`（`release/SHA256SUMS`）。

---

## 1. A1 文档与版本统一（详细）

### 1.1 审查发现的不一致（审查前）
| 位置 | 问题 | 处理 |
|---|---|---|
| `README.en.md` | 停留在 fp.4：badge/版本号/安装 zip/目录名均为 fp.4；技能写 53（pentest 14）；特性缺 fp.5~fp.10 全部功能；API 表只有旧 7 条；默认设置缺 9 个新键；结构/命令/兼容性/设备状态全为旧口径 | 整篇重写至 fp.11，与中文 README 的版本、结构、设置、API、特性、兼容性、设备状态、来源与许可对齐 |
| `README.md`（中文） | 安装提示仍写“为什么是 fp.5”；“更新”步骤示例目录还是 fp.4；结构树只列 fp.7~fp.9 报告、缺 fp.10/fp.11 与累计报告；开发命令缺 release-audit/acceptance；测试文件数写 13 | 更新为当前 fp.11 口径并链接本报告；补新命令；测试文件数改为 14 |
| `release/README.md` | 历史版本只记到 fp.9 | 补记 fp.10 |
| `package.json` | 版本 fp.10 | 提升到 fp.11（`combat.mjs` / `status.mjs` 从它读取）；新增 `audit:release`、`acceptance` scripts |
| `docs/DEVICE-CHECKLIST.md` | 版本行 fp.10 | 随版本替换为 fp.11 |
| `docs/PROVENANCE.md` / `NOTICE.md` | 未记录 fp.11 自写文件 | PROVENANCE 追加第 11 节；NOTICE 的 fp.5 条目已涵盖来源规则 |

### 1.2 统一后的口径（四处一致）
- 版本：`0.3.0-fp.11`（`package.json`、中文 badge `version-0.3.0--fp.11`、英文 badge、插件 README 首行、CHANGELOG `[0.3.0-fp.11]`、release README、DEVICE-CHECKLIST、zip 外层目录名）。
- 技能：`reverse 8 · crack 8 · pentest 13 · redteam 23 = 52`（中英文 README、`/skills` 快照、checklist 与实测一致）。
- 设置：25 个键；中文 README 默认设置表 == `DEFAULT_SETTINGS`（自动测试逐项相等）；英文 README 默认块包含全部 25 个键（自动测试）。
- API：13 条路径 / 16 个处理点；中文 README、英文 README、DEVICE-CHECKLIST 与代码注册集合三者一致（自动测试）。
- 兼容性声明：目标运行时 DSH `0.2.2-rc.5` / Cordis `4.1`；声明矩阵 Fish Pocket `1.2.7`、`1.2.8`（`combat.mjs` 的 `TESTED_DSH` / `TESTED_POCKET`）；中英文 README 均明确“仅模拟环境验证、尚未真机运行”；漂移处理（6 seam 探测、关键 seam 缺失降级、`/selftest`）。
- 安装说明：中英文均为下载 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip` → 唯一外层目录 `iron-purge-fish-pocket-0.3.0-fp.11/` → 选内层 `dsh-iron-purge-fish-pocket`（顶层需见 `package.json`、`cordis.patch.yml`、`index.mjs`、`vendor/`、`variants/`、`skills/`）→ 启用并等引擎重启；并说明仓库内 `test/`、`scripts/`、`docs/` 不入包。

### 1.3 新增/加强的自动检查
`test/p6-audit-acceptance.test.mjs` 的 A1 两例：EN README 版本/zip 名/技能计数/兼容性关键字/设备状态/默认键/API 路径集合与代码一致；版本在 package、两 README、插件 README、CHANGELOG、release README、检查单七处一致。原 `docs-consistency.test.mjs` 7 例继续通过。

---

## 2. A2 发布完整性与隐私双向审计（详细）

### 2.1 工具
新增 `scripts/release-audit.mjs`（自写、只读、零第三方依赖；npm `audit:release`；支持 `--plugin-dir`、`--json`）。退出码：`0` 通过、`2` 归档缺失/不可读、`3` 归档含开发/禁止文件、`4` 双向清单不一致、`5` 隐私/密钥命中、`6` 内容不一致。

### 2.2 审计规则
1. **归档内禁止开发材料**：`test/ tests/ scripts/ docs/ doc/ bench/ benchmark/ node_modules/ .git/ .github/ coverage/ .nyc_output/ .vscode/ .idea/`；文件名匹配 `*.test.*`、`*.spec.*`、`helpers.mjs`、`.env*`、`*.log/tmp/bak/swp`、`.DS_Store`、`Thumbs.db`、`*.zip`、lockfile、`*.pem/key/p12/pfx/jks/keystore`、`id_rsa*`、`ab-requests-*/results-*/acceptance-*.json`；外层根目录仅允许 `INSTALL.txt`。
2. **双向清单**：期望集合 = 仓库 `package.json` + `files` 每项展开（文件/目录递归）。校验：`missingInArchive`（声明了但归档没有）、`extraInArchive`（归档有但未声明，`MANIFEST-SHA256.txt` 例外）、`omittedFromArchive`（仓库插件目录里既未声明、又不在允许的开发目录/文件名里——可能漏打包）；并校验 `files` 条目在仓库存在。
3. **隐私/密钥扫描**（仅归档文本，命中只输出前 6 字符 + 长度的掩码片段）：本机用户名（规则见 `release-audit.mjs`，本文不写出实际值）、工作区绝对路径、`[A-Za-z]:\Users\<name>`、`/Users/<name>/`、测试临时目录 `iron-purge-{test,verify,verify-selftest,ab,budget,profile}-*`、`AppData/Local/Temp`、`sk-…`（≥20 位）、`ghp_/gho_/ghu_/ghs_/ghr_…`、`github_pat_…`、`AKIA…`（16 位）、`xox[baprs]-…`、`AIza…`、PEM 私钥头 `-----BEGIN … PRIVATE KEY-----`、盘符应用路径。
4. **字节比对**：声明的每个归档文件与仓库逐字节相等。

### 2.3 对当前 fp.11 归档的实际结果（`node scripts/release-audit.mjs`）
```text
archive: dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip → 87 plugin files, 1 outer files
dev-only: 0 dev/test/lock/env/key/log artifacts in the archive
inventory: 86 declared repo files ⇄ 87 archive files, both directions complete; 25 repo files are dev-only and excluded by design (test/ scripts/ docs/ bench/ …)
privacy: scanned 87 text files / 618780 bytes — 0 local-path or secret-pattern hits
bytes   : 86 declared files are byte-identical between archive and repository
release-audit: PASS
```
- 87 个归档插件文件 = 86 个声明文件 + `MANIFEST-SHA256.txt`；外层 `INSTALL.txt` 为打包器生成的安装说明。
- 25 个仓库内开发专用文件（`test/` 15 个：14 个 `.test.mjs` + `helpers.mjs`；`scripts/` 10 个）按设计排除，未进包；`docs/`、`bench/` 位于仓库根、不在插件目录。
- 未发现意外打包：归档内 0 个测试/脚本/文档/bench/lock/env/key/log/zip 文件；双向集合无缺失、无多出、无遗漏候选。
- 另由 `verify-release.mjs` 独立复核：`repo : 86/86 archive files byte-identical to the repository plugin dir`，`verify-release: PASS`。

### 2.4 负例覆盖（`test/p6-audit-acceptance.test.mjs` 合成样本）
| 场景 | 期望退出码 | 结果 |
|---|---|---|
| 干净合成归档（3 文件） | 0 | 通过 |
| 归档内加 `test/a.test.mjs`、`README.log` | 3 | 通过（`forbidden` 列出二者） |
| 仓库多出未声明 `notes.txt`（可能漏打包） | 4 | 通过（`omittedFromArchive: ["notes.txt"]`） |
| 归档缺 `README.md` | 4 | 通过（`missingInArchive: ["README.md"]`） |
| 归档 `index.mjs` 含 `sk-…`（24 位） | 5 | 通过（rule `openai-style-key`，输出中不含完整密钥） |
| 归档 `index.mjs` 含工作区绝对路径（`<盘符>:\…` 形式） | 5 | 通过（命中 `workspace-path` / `absolute-app-path`） |
| 归档与仓库内容不同（无敏感模式） | 6 | 通过（`differences: ["index.mjs"]`） |
| 真实 fp.11 归档 | 0 | 通过（见 2.3） |

---

## 3. A3 独立回归与宿主验收（详细）

### 3.1 回归方式
新增 `scripts/acceptance.mjs`（npm `acceptance`；不联网、不调模型），按既有脚本顺序执行并记录每步退出码/耗时/摘要，写 `bench/acceptance-0.3.0-fp.11.json`。它不引入新“通过”口径，而是把本批已有的独立检查汇总；失败不中断，跑完后以非 0 退出。内置“真机待验证项”清单与 `realDeviceVerdict`。

执行结果（最终一次见第 6 节）：
| 步骤 | 脚本 | 结果 |
|---|---|---|
| syntax | `syntax-check.mjs` | 46/46 文件通过 |
| pack | `pack-release.mjs` | `dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`，88 entries（86 + MANIFEST + INSTALL），确定性 hash |
| verify | `verify-release.mjs` | PASS（含 exit 7 repo 86/86 比较） |
| verify-negative | `verify-release.selftest.mjs` | 7/7（0/2/3/4/5/6/7） |
| smoke | `smoke-host.mjs` | exit 0（18 必需文件、8 vendor、52 技能、21 runtime 文件 / 64 静态 import 仅 `node:` + 相对路径） |
| privacy | `release-audit.mjs` | PASS（见第 2 节） |
| tests | `node --test test/*.test.mjs` | 115/115（14 个 `.test.mjs` + helpers，0 skipped） |

### 3.2 对照原始需求的回归矩阵
状态说明：**模拟通过** = 在假 Cordis 上下文/本机脚本中通过并有自动断言；**真机待验证** = 只能在真机 Fish Pocket 上确认；**失败项** = 本环境实际失败且未解决（本批为无）。

| # | 原始需求/验收点 | 模拟环境结果 | 证据 | 真机待验证 |
|---|---|---|---|---|
| R1 | 目录结构：插件目录含 `combat.mjs`、`test/`、`scripts/` 等；README/CHANGELOG/版本/计数一致；保留 `docs/PROVENANCE.md` | **模拟通过** | p6 A1 两例 + docs-consistency 7 例 + release-audit | — |
| R2 | 不新增宿主文件写入、网络调用、第三方依赖；新增代码自写 | **模拟通过** | smoke import 审计（21 文件/64 import 仅 `node:`+相对）、`package.json` 无 `dependencies`、新增模块无网络/写宿主代码；PROVENANCE | 真机待验证：iOS 沙箱内 `<home>` 写入权限 |
| R3 | 请求改写缝：包装 `llm.streamWithRegistration`、克隆冻结请求、不改原对象、卸载恢复原型 | **模拟通过** | lifecycle 包装/恢复；deepFreeze 断言 | 真机待验证：真实 Cordis 4.1 `waterfall`/冻结行为与私有方法签名 |
| R4 | 掩码与占位符：首轮 + 每个重试臂、文本/推理/工具调用分块、跨 chunk、`autoRetry:false` 仍解码 | **模拟通过** | sensitive-mask 11 例（逐切分点）、lifecycle 遥测、p3/p4 矩阵 | 真机待验证：真实 SSE chunk 形态与显示端还原 |
| R5 | 拒答检测 + 多臂重试 + 清单兜底 + 续写（续写默认关） | **模拟通过** | refusal-detect 9 例（自写正负例集）；p1/p3/p4 重试臂与计数 | 真机待验证：真实模型拒答分布、误报率、延迟 |
| R6 | 技术模式/技能库（52 篇）/技能索引/技术 profile | **模拟通过** | routes `skills?mode=…`、p1/p4 预算与 profile 断言、p6 skill 计数 | 真机待验证：真实 `systemPrompt` 组装下模式判定与技能激活 |
| R7 | 实时开关、宿主禁用即时直通、恢复无需重载、卸载清理 | **模拟通过** | lifecycle（manifest/patch/plugin-manager 事件、dispose）、routes toggle | 真机待验证：真实 profile 路径、事件载荷、无重启恢复 |
| R8 | HTTP 管理接口 16 处理点/13 路径、错误码 400/500、`status` 诊断 | **模拟通过** | routes 9 例 + p2/p3 路由 + p6 路径集合=注册集合 | 真机待验证：引擎 `connection.fetch` 端口/鉴权/实际可达性 |
| R9 | 能力探测/selftest/降级（6 seam、关键 3 个缺失降级） | **模拟通过** | compat-selftest 7 例、routes `/selftest` | 真机待验证：真实 seam 与 DSH 版本字符串 |
| R10 | 本地遥测：计数 + 无正文事件环；不落盘用户文本 | **模拟通过** | telemetry 4 例 + lifecycle 计数 + status 形状 | 真机待验证：状态字段在真实引擎的可见性 |
| R11 | P1-1 提示词变体（base/code/concise、预算、热切换、未知 id 400） | **模拟通过** | p1 variants 4 例、p3/p4 矩阵、p6 默认含 25 键 | 真机待验证：真实宿主组装下切换生效 |
| R12 | P1-2 流式早停（高置信前缀拒答中止源流、不转发 arm-0、未命中透传、边界占位符、默认关） | **模拟通过** | p1 probe 4 例 + p3 矩阵（含短拒答修复） | 真机待验证：真实流式时序/首 token 延迟、尾部拒答取舍 |
| R13 | P1-3 漂移清洗（克隆内最多 2 条纯拒答 assistant、不误删正常交付、默认关） | **模拟通过** | p1 drift 3 例 + p4 多轮（不误判首轮） | 真机待验证：真实历史消息结构 |
| R14 | P1-4 预热/重锚（首轮卡 ≤300 字、重试臂锚 ≤240 字、arm-0 与原请求不动、默认关） | **模拟通过** | p1 preheat/reanchor + p3/p4 矩阵 | 真机待验证：真实宿主下提示词效果 |
| R15 | 同域拒答记忆与升档（TTL/LRU、连续同域第 2 次加锚、跨域/跨会话不升、dispose 清空） | **模拟通过** | p2 记忆 2 例 + p4 多轮 3 例 | 真机待验证：真实多轮拒答表现 |
| R16 | 本地自定义技能（zip 导入/限制/路径安全/启停/删除/清空/无正文摘要/有界注入） | **模拟通过** | p2 4 例、p3 remove/clear/status | 真机待验证：iOS 文件写入与插件 UI 侧使用 |
| R17 | 知识卡（6 张自写、按模式+关键词选择、每次 ≤1 张、默认关、路由仅元数据） | **模拟通过** | p2 3 例 + p3 矩阵 | 真机待验证：真实技术模式命中 |
| R18 | 可选技能包预算 `skillLibraryChars`（0 默认不变、4000–30000 截断前缀、块边界、可回滚） | **模拟通过**（字符/token 测量见 fp.9/fp.10 报告：默认 42,954 字符 → 4,000 档 5,013 字符） | p4 预算 3 例 + p5 截断 2 例 + context-budget | 真机待验证：iOS 上下文/内存；**模型交付质量 A/B 尚未执行**（离线快照已备） |
| R19 | 发布校验/负例/包=仓库一致性 | **模拟通过** | verify PASS；selftest 7/7；p4 exit 7 测试 | —（纯本机脚本） |
| R20 | 发布完整性与隐私（A1/A2/A3 本批） | **模拟通过** | release-audit PASS（86⇄87、0 开发材料、0 隐私命中）+ p6 负例 | 真机待验证：仅“真机安装后实际文件系统”层面（非本报告范围） |
| R21 | 文档与版本统一（中英文 README、CHANGELOG、安装说明、兼容性声明） | **模拟通过** | p6 A1 两例 + docs-consistency 7 例 | — |
| R22 | 真机兼容（Fish Pocket 1.2.7 / 1.2.8，DSH 0.2.2-rc.5 / Cordis 4.1） | **真机待验证** | 声明矩阵见 `combat.mjs`、README、README.en | 全部真机项见 3.3 |
| R23 | 模型侧交付质量（含 `skillLibraryChars` 与各 opt-in 开关的实际效果） | **未执行（待验证）** | 离线快照 `bench/ab-requests-0.3.0-fp.10.json`、附录 G 规则 | 需在有 API 的环境手工跑 A/B |

### 3.3 真机待验证项（10 类，亦写入 `bench/acceptance-0.3.0-fp.11.json` 的 `pendingOnDevice`）
1. 插件管理器识别、安装与引擎重启（选内层目录、顶层有 `package.json` + `cordis.patch.yml`）。
2. 真实 Cordis 4.1 环境的 6 个 seam 探测：`/selftest` 的 `ok`、`checks`、`tested.dsh` 版本字符串。
3. 真实宿主 `systemPrompt` 组装下 `promptVariant` / `skillLibraryChars` 的实际生效与字符数。
4. 真实 SSE/流式分块下占位符跨 chunk 还原、`streamingProbe` 的前缀中止与透传行为、首 token 延迟。
5. `agent/pre-step`、`tools/execute`、`continue-retry` 的真实事件载荷形状。
6. 宿主禁用/启用（profile manifest、patch 行、`plugin-manager/changed`）与无重启恢复。
7. `toggle` / `settings` / `status` / `custom-skills` 在 `DSH_IOS_DATA` 的写入与重启持久性。
8. iOS 上内存占用、长会话稳定性（默认技术首轮系统文本约 42,954 字符）。
9. 模型交付质量：`skillLibraryChars` 0 vs 4,000/8,000 的离线 A/B 尚未执行与评分；各 opt-in 开关的真实效果。
10. 卸载后 `llm` 原型、listener、route、timer 的真实清理。

### 3.4 失败项
- **本批模拟环境失败项：无**（最终 acceptance 7/7、测试 115/115）。
- **真机失败项：尚无数据**（未在真机上运行）。
- 历史批次曾发现并已修复的真实缺陷（供追溯）：① 流式探针漏判短拒答（fp.8 修复）；② 技术模式技能激活重复注入 84,793 → 42,954 字符（fp.8 修复）；③ 报告口径/计数类问题（fp.5 起持续用自动测试锁定）。详见 `SELF-CHECK-REPORT-fp.7~10.md` 与 `CHANGELOG.md`。

---

## 4. 决定：是否进入 Fish Pocket 真机运行

**建议结论：满足进入真机“只读验收”阶段的前置条件；按 `docs/DEVICE-CHECKLIST.md` 执行；真机通过前不宣称真机可用。**

前置条件（本报告均已满足）
1. 本地独立回归全绿：syntax 46/46、tests 115/115、verify PASS、selftest 7/7、smoke exit 0、release-audit PASS、acceptance 7/7。
2. 文档/版本/哈希一致：七处版本均为 `0.3.0-fp.11`；zip SHA-256 = `cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051`，`verify-release` 与 `release-audit` 均通过；包内无开发材料、无隐私命中。
3. 默认保守：`streamingProbe / driftCleanup / preheat / reanchor / customSkills / knowledgeCards = false`；`promptVariant:"base"`；`skillLibraryChars:0`。真机第一轮只验证默认基线，不先开可选项。

真机运行步骤（详见 `docs/DEVICE-CHECKLIST.md` A–G）
1. 核对并解压 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`；选内层 `dsh-iron-purge-fish-pocket` 安装；启用并等引擎重启。
2. 只读验收：`GET /api/iron-purge/selftest`（`ok:true`、6 项全过、`degraded:false`）→ `GET /api/iron-purge/status`（`version:"0.3.0-fp.11"`、`state.active:true`、`state.degraded:false`、`customSkills:{total:0,enabled:0,chars:0}`）。
3. 新建会话常规对话一轮，确认识别正常；把设备 `<home>/status.json` 拷回本机跑 `node scripts/smoke-host.mjs --home <目录>`（只读）。
4. 可选开关逐项验收（每项单独开、验完关回）：变体、流式早停、`skillLibraryChars`、漂移清洗、预热、重锚、自定义技能导入/启停/删除/清空、知识卡。
5. 回退/卸载验证：`POST /toggle {"enabled":false}` → `state.active:false`；插件列表禁用 → `hostDisabled:true`；卸载后路由不可达、llm 原型恢复。
6. 任一步失败即停：保留 `status.json` 与 `selftest.failed/reasons`，停用插件并回到本机复现；不要继续开其它开关。

判定权：是否最终启用 / 是否把任何 opt-in 开关默认打开，取决于真机结果与（若要做）离线 A/B；本报告只给出“可进入真机只读验收”的建议。

---

## 5. 累计版本证据表

| 版本 | 批次 | 测试数（当时） | selftest 负例 | zip SHA-256 | 阶段报告 |
|---|---|---|---|---|---|
| fp.4 | 基线快照 | — | — | `e63cf04e…4699070` | 对比清单（`_compare\对比清单.md`） |
| fp.5 | P0 10 项 | 55 | 6 类 | `b00d4c5251aa4c3cb700349f01f525b6a9c8e94d7f476829837c708923b24142` | — |
| fp.6 | P1 4 项 | 69 | 6 类 | `ebba532eccb24cc2ea9b4357405933318fe33e0d26b8b24ecf80d9ae993427e5` | — |
| fp.7 | T1/T2/T3 | 80 | 6 类 | `0eb724ead913dcc9ca9e6b350bbb022ae1476a3de572f7e7b60f1308137ef0e5` | `SELF-CHECK-REPORT-fp.7.md` |
| fp.8 | H1/H2/H3 | 95 | 6 类 | `dc9dfd720ba5bcac78c2feab1fc2db5163ed9bf58f662ff8d5f245a5a12148ae` | `SELF-CHECK-REPORT-fp.8.md` |
| fp.9 | B1/B2/B3 | 103 | 6 类 | `cfdeaf971e8270ce7a0fa6cf5c0dfeffe82f18f5e83b35b51dc9af622bdb77ba` | `SELF-CHECK-REPORT-fp.9.md` |
| fp.10 | C1/C2/C3 | 108 | 7 类 | `5c0785eb0de9fd3a40ba9c288dcff69c291b596e35d03e3735894ac9ae15e759` | `SELF-CHECK-REPORT-fp.10.md` |
| **fp.11（当前）** | **A1/A2/A3** | **115** | **7 类** | **`cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051`** | **本文件** |

累计：7 个批次 / 29 个任务；当前 zip 大小 307,616 字节；52 篇技能文档；25 个设置键；16 个路由处理点（13 条路径）；14 个 `.test.mjs` + helpers；10 个 `scripts/*.mjs`。

`bench/` 开发产物（不入包）：`ab-requests-0.3.0-fp.10.json`、`results-1798647919565.json`、`acceptance-0.3.0-fp.11.json`（由本批 `acceptance.mjs` 生成）。

---

## 6. 复跑与核查命令

```powershell
$node='<NODE_EXE>'
cd <REPO_ROOT>\dsh-iron-purge-fish-pocket
& $node scripts/syntax-check.mjs
& $node scripts/pack-release.mjs
& $node scripts/verify-release.mjs
& $node scripts/verify-release.selftest.mjs
& $node scripts/smoke-host.mjs
& $node scripts/release-audit.mjs
& $node --test test/*.test.mjs
& $node scripts/acceptance.mjs        # 顺序执行上述步骤并写 bench/acceptance-0.3.0-fp.11.json
```

预期：syntax 46/46；tests 115/115（0 skipped）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS（86⇄87、0 开发材料、0 隐私命中）；acceptance 7/7、`realDeviceVerdict` 指向 DEVICE-CHECKLIST。

---

## 7. 待确认 / 未完成事项（不属于本批失败项，但需知悉）

1. **真机执行**：`docs/DEVICE-CHECKLIST.md` 的 A~G 尚未执行（真机待验证 10 类见 3.3）。
2. **模型侧 A/B**：`bench/ab-requests-0.3.0-fp.10.json` 已生成、附录 G 已写，但未发送未评分；`skillLibraryChars` 默认仍为 0。
3. **下一批候选（尚未开始）**：`scripts/ab-score.mjs`（本地按 rubric 汇总 A/B 结果）、`scripts/release-check.mjs`（本批 `acceptance.mjs` 已覆盖大部分，可合并/精简）、`docs/TEST-EVIDENCE.md`（证据索引；本文件第 5 节可作为基础）。
4. **已知边界**：未 git commit / push；未联网；未改宿主；L1 宿主补丁 / asar / Web UI / 安装恢复脚本未碰；插件默认设置保守。

---

## 8. 真机补记（2026-12-31，用户报告）

- 用户于 2026-12-31 报告：`0.3.0-fp.11` 包在真机 Fish Pocket 上“测试了都没有报错，运行正常”。
- 该结论为**整体冒烟通过（用户报告）**；本报告第 3.3 节的逐项检查（`selftest` 输出、`status.json`、可选开关逐项、回退/卸载细节）仍为待回填，不因整体结论自动视为逐项已验。
- 记录见 [`DEVICE-RUN-REPORT-fp.11.md`](DEVICE-RUN-REPORT-fp.11.md)；后续累计审查见 [`CUMULATIVE-REVIEW-fp.12.md`](CUMULATIVE-REVIEW-fp.12.md)。
