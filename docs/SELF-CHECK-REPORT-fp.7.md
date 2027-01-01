# 阶段自检报告 · 0.3.0-fp.7（每 3 个任务一次回头检查）

日期：2026-12-31　范围：本地仓库 `<REPO_ROOT>`（未提交、未联网、未上真机）
批次任务：**T1 同域拒答记忆与升档**（P1-3 收尾）、**T2 本地自定义技能 zip 导入/启停/有界注入**（P2）、**T3 自写知识卡选择与有界注入**（P2）。

## 1. 完成情况

| 任务 | 新增/修改 | 默认状态 | 测试 |
|---|---|---|---|
| T1 同域拒答记忆与升档 | `guards.mjs` 新增 `domainBucket` / `createRefusalMemory` / `REFUSAL_ESCALATE_AFTER`；`index.mjs` 构造/清理/onRetry 记录/retryStream 判定；`telemetry.mjs` 新增 `escalated` | 无需新开关；连续同域第 2 次拒答自动生效，其余行为不变 | p2-features 2 例 |
| T2 本地自定义技能 | 新增 `skills-store.mjs`（zip 读取、导入、去重、启停、移除、有界注入）；`settings.customSkills`；index 注入；3 条新路由 | `customSkills: false` | p2-features 4 例 |
| T3 自写知识卡 | 新增 `knowledge.mjs`（6 张自写检查表、选择、渲染）；`settings.knowledgeCards`；index 注入；1 条新路由 | `knowledgeCards: false` | p2-features 3 例 |

## 2. 验证证据（可复跑）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | 37/37 文件通过 |
| 单元/契约测试 | `node --test test/*.test.mjs` | **80/80 通过**（10 个 `.test.mjs` + helpers，约 2.7 s） |
| 打包 | `node scripts/pack-release.mjs` | `release/dsh-iron-purge-fish-pocket-0.3.0-fp.7.zip`，88 entries（86 插件文件 + MANIFEST + INSTALL），重复打包 hash 一致 |
| 发布校验 | `node scripts/verify-release.mjs` | PASS；SHA-256 `0eb724ead913dcc9ca9e6b350bbb022ae1476a3de572f7e7b60f1308137ef0e5`；87 个插件文件、52 篇技能文档、21/21 JS 语法通过 |
| 校验器负例自测 | `node scripts/verify-release.selftest.mjs` | 6/6（0/2/3/4/5/6 退出码） |
| 文档一致性 | `node --test test/docs-consistency.test.mjs` | 7/7（含两项本次新增的强校验） |

## 3. 三个任务之间的交叉自检

本次回头检查重点看“单个任务都对、合起来不一致”的问题，结果如下：

1. **设置项 ↔ README 配置表**：新增 `customSkills`、`knowledgeCards` 后，加强 `docs-consistency.test.mjs` 为“`DEFAULT_SETTINGS` 的键集合 与 README 默认设置表逐项相等”。结果：**完全一致**（24 个键，无多写/漏写）。
2. **路由 ↔ README API 表**：新增 4 个处理点（`custom-skills`、`custom-skills/import`、`custom-skills/enable`、`knowledge`）后，加强文档测试为“README 中出现的 `/api/iron-purge/*` 路径集合 == 代码注册路径集合”。结果：**完全一致**（14 个处理点）。
3. **版本 ↔ 各文档 ↔ zip**：`package.json` / 插件 README 首行 / 根 README badge / CHANGELOG / zip 外层目录名五处均为 `0.3.0-fp.7`；根 README 无 `fp.6` 残留（历史章节只在 CHANGELOG 与 release 说明中保留）。
4. **测试数 ↔ README 结构说明**：README 写“10 个 `.test.mjs`”，磁盘实际 10 个；`test/docs-consistency.test.mjs` 列表同步包含 `p2-features.test.mjs`。
5. **任务间共享状态**：T1 的记忆只在 `_onStream` 的 `onRetry` 写入；T2/T3 只改 `_transformRequest` 的克隆对象，不触碰冻结输入、不触碰 T1 的记忆；T2/T3 默认关闭时 `_transformRequest` 输出与 fp.6 相同（有测试断言 `<custom_skills>` / `<knowledge_card>` 不出现）。
6. **遥测计数**：新增 `escalated` 加入 `COUNTER_NAMES`；管理路由（custom-skills 等）不计入 `requests`（有断言）；记忆不存正文，快照中无用户文本（沿用既有断言）。
7. **边界扫描**（静态 grep）：新运行时模块 `combat.mjs`、`telemetry.mjs`、`variants.mjs`、`guards.mjs`、`knowledge.mjs` 无网络调用、无文件写入；`skills-store.mjs` 无网络调用，7 处写操作全部限定在 `<home>/custom-skills/`（临时文件 + rename），不写内置 `skills/`、不写宿主目录。
8. **依赖**：无新增第三方依赖；`package.json` 无 `dependencies`。
9. **打包内容**：`verify-release.mjs` 白名单已含 `skills-store.mjs`、`knowledge.mjs`；`test/`、`scripts/`、`docs/` 不进 zip（verify 的“多余文件”检查通过）。

## 4. 本批次发现的问题与处理

- **补丁顺序导致的机械错误**：给 `package.json` 打补丁时 hunks 顺序与文件实际顺序不一致，整批被拒；改为按文件顺序拆补丁后通过（无残留错误改动）。
- **没有发现运行时/文档不一致**：上述新增的强校验第一次运行即通过，说明 fp.7 的三项功能在 README、settings、路由三处口径一致。
- **设计上需要记录的取舍**：
  - T1 的记忆按“脱敏前的用户文本”分桶（`STATE.userBucket`），否则掩码后关键词丢失会一律落到 `general`；已在该处显式记录并在测试中覆盖。
  - T2 的 zip 读取只支持 stored/deflate（不支持 zip64/加密）；这是有意的体积与依赖约束，错误信息明确返回 400。
  - T2 的自定义技能注入与内置技能库独立：`skills/` 目录零改动，避免污染 52 篇内置文档的校验与计数。
  - T3 的 `selected` 卡按“命中关键词得分最高，否则该模式首张”选择；空查询不会在非技术模式注入。

## 5. 已知限制与遗留风险

- **未在真机 Fish Pocket 上运行**；`combat.mjs` 的 seam 探测、`/selftest`、流式探针都只在假 Cordis 上下文与单元测试里验证过。上真机前建议先 `GET /api/iron-purge/selftest` 与 `node --test`。
- **`streamingProbe` 的语义取舍**：开启后探测窗口内未命中即透传，后续尾部拒答不会再整段缓冲重试；需要全缓冲判定时保持关闭（默认关）。
- **T2 的导入不是沙箱**：只接受 `.md` 并在大小/层级/路径上做校验，但技能正文会进入系统提示，内容质量由使用者负责；不执行其中任何代码。
- **T1 的记忆只在内存**：进程重启或 `dispose` 即清空；跨重启的连续拒答不会被升档，这是有意的隐私/体积取舍。
- **尚未做的后续项**：技能删除路由、内置技能库与自定义技能的合并索引、真机兼容回归、A/B 质量评测（当前仅有自写 fixture + 纯函数基准）。

## 6. 下一批（每 3 个任务后再自检）

建议下一批按以下三项推进，完成后同样生成自检报告：
1. 真机/仿真宿主冒烟脚本（只读 selftest 报告 + 安装包结构校验，不改宿主）；
2. 自定义技能删除/清空路由与 `status` 中的技能摘要（不含正文）；
3. 针对 P1/P2 全部开关组合的矩阵测试（默认全关、单开、全开，验证不互相干扰与预算上限）。
