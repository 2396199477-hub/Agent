# 累计审查报告 · 0.3.0-fp.12（真机冒烟 + D1 / D2 / D3）

- 审查日期：2026-12-31（Asia/Shanghai）
- 审查对象：`<REPO_ROOT>`（本地仓库副本；未 commit / 未 push）
- 当前版本：**`0.3.0-fp.12`**；当前成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.12.zip`（307,951 字节；SHA-256 `720dac03402b88b8d9addc99b6e3b1aa86cee7d731dcf922d9d45a146ec7f31f`）
- 累计：8 个批次 / **32 个任务**（P0 10 + P1 4 + fp.7 3 + fp.8 3 + fp.9 3 + fp.10 3 + fp.11 3 + fp.12 3）
- 审查环境：本机模拟宿主（假 Cordis 上下文）+ 静态检查 + 本机脚本；插件运行期不联网、不调模型。**真机状态单独标注**（见第 1 节）。

---

## 0. 结论摘要

| 项 | 状态 |
|---|---|
| **真机冒烟（用户报告）** | **通过**：用户于 2026-12-31 报告 `0.3.0-fp.11` 包在真机 Fish Pocket 上“测试了都没有报错，运行正常”。记录与证据边界见 `docs/DEVICE-RUN-REPORT-fp.11.md`。 |
| **D1 真机运行记录归档 + 状态口径统一** | 完成：新增 `docs/DEVICE-RUN-REPORT-fp.11.md`；README / README.en / DEVICE-CHECKLIST / CUMULATIVE-REVIEW-fp.11 同步为“整体冒烟=用户报告通过；逐项结果待回填”。 |
| **D2 A/B 结果汇总器** | 完成：`scripts/ab-score.mjs`（npm `ab:score`）+ 任务文档 `docs/TASK-AB-SCORE.md`；当前无结果文件 → `no-results` → 保持默认 `skillLibraryChars:0`；不自动改默认。 |
| **D3 证据索引** | 完成：`docs/TEST-EVIDENCE.md`（fp.4~fp.12 的测试数、selftest 口径、zip 大小与 SHA-256、报告路径、真机状态）。 |
| 当前本地回归 | syntax **48/48**；tests **121/121**（15 个 `.test.mjs`，0 skipped）；verify PASS；selftest **7/7**；smoke exit 0；release-audit PASS；acceptance **7/7** 步通过 |
| 失败项 | **模拟环境：无**。真机：用户报告无报错（无失败数据）。 |
| 真机待验证/待回填 | 逐项验收结果（`selftest` 字段、`status.json`、可选开关逐项、回退/卸载细节）、fp.12 包是否单独复核、模型侧 A/B 执行与评分 |

---

## 1. 真机冒烟（用户报告，2026-12-31）

- 被测包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`（307,616 字节，SHA-256 `cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051`）。
- 用户报告原话：**“真机测试了都没有报错，运行正常”**。
- 结论：**整体冒烟通过（用户报告）**；本次没有报错记录、没有失败项。
- 证据等级与边界（避免过度解读）：
  1. 该结果是**用户口述的整体结论**；没有随附 `selftest` 输出、`status.json`、截图、耗时或逐项勾选。
  2. 因此只断言“fp.11 包在真机安装/运行后无报错、运行正常”；`docs/DEVICE-CHECKLIST.md` 的 A~G 逐项（6 seam 的 `selftest.checks`、`state.degraded`、各 opt-in 开关、禁用/恢复、卸载清理等）**仍为待回填**，不因整体结论自动标为逐项通过。
  3. 本批（fp.12）没有改运行期逻辑：插件目录运行期文件与 fp.11 除版本元数据（`package.json` 的 version 与新增 `ab:score` 脚本）和插件 `README.md` 外相同；fp.12 包本身未单独真机运行，真机复核时先看 `/selftest` 与 `/status` 的版本号即可。
- 记录文件：`docs/DEVICE-RUN-REPORT-fp.11.md`（D1 任务文档）。

### 待回填清单（真机）
- [ ] `GET /api/iron-purge/selftest` 输出；`GET /api/iron-purge/status` 关键字段；`<home>/status.json` 拷回本机跑 `smoke-host.mjs --home <目录>` 的结果。
- [ ] `DEVICE-CHECKLIST.md` F 表：A~E 各项勾选与通过项数；设备/宿主版本字符串。
- [ ] 可选开关逐项（变体、流式早停、`skillLibraryChars`、漂移清洗、预热、重锚、自定义技能导入/启停/删除/清空、知识卡）在真机上的结果与计数。
- [ ] fp.12 包在真机上的 `selftest` 与版本号确认（建议只需一次只读检查）。

---

## 2. D1 / D2 / D3 任务与文档

每完成一份任务对应一份文档：

| 任务 | 交付 | 文档 |
|---|---|---|
| D1 真机运行记录归档 + 状态口径统一 | `docs/DEVICE-RUN-REPORT-fp.11.md`；README（新增“真机冒烟”行、兼容性“开发基线”、检查单条目）、README.en（Status / 安装后检查 / How this was verified）、DEVICE-CHECKLIST（顶部 2026-12-31 补记）、CUMULATIVE-REVIEW-fp.11（第 8 节真机补记） | `docs/DEVICE-RUN-REPORT-fp.11.md` |
| D2 A/B 结果汇总器 | `scripts/ab-score.mjs`（npm `ab:score`）；`test/p7-features.test.mjs` 5 例覆盖；当前 `bench/results/` 无结果文件 → `no-results`、保持默认 0 | `docs/TASK-AB-SCORE.md` |
| D3 证据索引 | `docs/TEST-EVIDENCE.md`（fp.4~fp.12 版本/测试/哈希/报告/真机状态/复跑命令）；README 与 README.en 链接 | `docs/TEST-EVIDENCE.md`（本索引即 D3 文档） |
| 累计审查 | 本文件 | `docs/CUMULATIVE-REVIEW-fp.12.md` |

### D2 判定规则（`ab-score.mjs`，只读本地、不改默认）
1. 必须有 budget 0 结果，否则 `missing-baseline` → 保持 0；
2. 每个所比档位样本数 ≥ `--min-samples`（默认 20），否则 `insufficient-samples` → 保持 0；
3. 非零档位需 `passRate ≥ 默认档` 且 `failRate ≤ 默认档` 才进入候选；多候选取最小预算；
4. 无候选 → `no-budget-qualified` → 保持 0；有候选也只输出“有资格人工考虑”（`qualified-budget-found`），不自动改默认；
5. 无结果文件 → 退出 0、`reason:"no-results"`；输入非法 → 退出 2。
6. 测试场景：合格档取最小预算（0/4000/8000 各 20 条 → 推荐 4000）；失败率超标者被排除（4000 失败率 5% > 默认 0%，仅 8000 合格）；样本不足 / 缺基线 / 无候选均保持默认；非法 outcome / 负 budget / 显式文件缺失 / `--min-samples 0` → 退出 2。

---

## 3. 本批验证证据（最终运行，可复跑）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | 48/48 文件通过 |
| 打包 | `node scripts/pack-release.mjs` | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.12.zip`，88 entries（86 插件文件 + MANIFEST + INSTALL），307,951 字节；重复打包 hash 一致 |
| 成品校验 | `node scripts/verify-release.mjs` | PASS；SHA-256 `720dac03402b88b8d9addc99b6e3b1aa86cee7d731dcf922d9d45a146ec7f31f`；`repo : 86/86 archive files byte-identical to the repository plugin dir` |
| 负例自测 | `node scripts/verify-release.selftest.mjs` | 7/7（0/2/3/4/5/6/7） |
| 只读冒烟 | `node scripts/smoke-host.mjs` | exit 0（18 必需文件、8 vendor JS、52 技能、21 runtime 文件 / 64 静态 import 合规、version 0.3.0-fp.12） |
| 发布完整性与隐私审计 | `node scripts/release-audit.mjs` | PASS（86 声明文件 ⇄ 87 归档文件；0 开发/禁止文件进包；0 隐私/密钥命中；86/86 字节一致） |
| 单元/契约测试 | `node --test test/*.test.mjs` | 121/121 通过（15 个 `.test.mjs` + helpers，0 skipped） |
| 独立回归编排 | `node scripts/acceptance.mjs` | 7/7 步通过；快照 `bench/acceptance-0.3.0-fp.12.json` |
| A/B 汇总器 | `node scripts/ab-score.mjs` | `keepDefault=true, recommendedBudget=null, reason=no-results`（尚无 `bench/results/ab-*.json`） |

### 模拟环境 vs 真机 vs 失败项

- **模拟环境通过**：全部既有单元/契约测试、发布校验、负例自测、只读冒烟、隐私审计、acceptance 7 步（覆盖 R1~R21：目录/约束、请求改写、掩码、拒答重试、技能/模式、开关/宿主禁用、路由、selftest/降级、遥测、P1 四项、拒答记忆、自定义技能、知识卡、技能预算与截断、发布/文档/隐私审计等）。
- **真机（用户报告通过）**：fp.11 包整体运行无报错、运行正常（见第 1 节证据边界）。
- **真机待验证 / 待回填**：逐项验收结果、可选开关逐项、fp.12 包只读复核、模型侧 A/B 执行与评分、iOS 内存/首 token 延迟等。
- **失败项**：模拟环境 **无**；真机无报错报告。历史已修复缺陷（流式探针漏判短拒答、技能激活重复注入 84,793→42,954 字符）见 fp.8 报告与 CHANGELOG，不在本批复现。

---

## 4. 当前默认参数（fp.12）

- 25 个设置键；新增 9 个默认关闭/中性：`promptVariant:"base"`、`streamingProbe:false`、`probeChars:192`、`driftCleanup:false`、`preheat:false`、`reanchor:false`、`customSkills:false`、`knowledgeCards:false`、`skillLibraryChars:0`。
- 16 个路由处理点 / 13 条路径；52 篇技能（reverse 8 / crack 8 / pentest 13 / redteam 23）；15 个 `.test.mjs` + helpers；11 个 `scripts/*.mjs`。
- 真机/模型侧 A/B 未完成前，默认值保持不变；任何 opt-in 开关改为默认都需要人工决定并走发布流程。

---

## 5. 下一批候选（尚未开始）

1. **真机逐项回填**：用户按 `DEVICE-CHECKLIST.md` D 节逐项开启 opt-in 开关并回填 F 表（最少回填：`selftest` 输出、`status.json` 关键字段、fp.12 版本复核）；
2. **A/B 执行与评分**：有 API 的环境按附录 G 跑 `bench/ab-requests-0.3.0-fp.10.json` 的三档请求，写 `bench/results/ab-*.json`，再 `node scripts/ab-score.mjs`；按结果决定是否人工调整 `skillLibraryChars` 默认；
3. **运行期行为变更**（仅在真机/AB 有结论后）：例如把某个 opt-in 开关默认打开、或基于真机反馈调整预算/截断策略——需要新版本、重新打包、全量校验与真机复验。

---

## 6. 复跑与核查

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
& $node scripts/acceptance.mjs
& $node scripts/ab-score.mjs
```

预期：syntax 48/48；tests 121/121；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；acceptance 7/7；ab-score `no-results`（尚无结果文件时）。

关联文档：`docs/TEST-EVIDENCE.md`（证据索引）、`docs/DEVICE-RUN-REPORT-fp.11.md`（D1）、`docs/TASK-AB-SCORE.md`（D2）、`docs/DEVICE-CHECKLIST.md`（A~G）、`docs/PROVENANCE.md`、`CHANGELOG.md`、`README.md`、`README.en.md`。
