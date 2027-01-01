# 任务 G3 文档 · 长时间运行稳定性、内存占用、资源释放

- 日期：2026-12-31；版本：`0.3.0-fp.14`（待真机验证；已验证基线仍为 `fp.13`）
- 改动文件：`dsh-iron-purge-fish-pocket/index.mjs`（运行期，进包）；新增 `scripts/soak.mjs`（dev-only 压测探针）、`test/p15-g3-stability.test.mjs`（dev-only）

## 1. 审查发现

| 结构 | 位置 | 是否有界 |
|---|---|---|
| `sessionPresets`（sessionId → preset） | `index.mjs` 构造与 `agent/pre-step` 写入 | **原为无界 `Map`**：每遇到一个新 session id 就 `set`，从不删除/清理 → 长时间运行、会话数累积时内存持续增长（真实泄漏点，已修复） |
| `telemetry` 事件环 | `telemetry.mjs` | 有界：`events.length ≤ 50`，计数器为固定 10 键 |
| `refusalMemory` | `guards.mjs` | 有界：TTL 10min + LRU `maxEntries=32` |
| 技能正文/元数据缓存 | `vendor/skill-library.js` `bodyCache/metaCache` | 有界：键为 52 个目录条目 |
| `decodePlaceholderStream` 的 `argPending` | `index.mjs` | 每个流生成器局部 Map，`tool-call` 块结束即 `delete`；流结束随生成器回收 |
| 定时器/监听/路由/LLM 补丁 | `index.mjs` `_shutdown`、`toggle.mjs` | 有界并释放：`unsubscribeToggle`、`toggle.stopWatch`、`_hostTimer` clearInterval、`_offPluginChanged`、`_restoreLlmPatch`、路由 disposers、`refusalMemory.clear`；**原未清 `sessionPresets`**（已补） |

## 2. 修复

1. `index.mjs`：导出 `SESSION_PRESET_MAX = 256`；新增 `_rememberSessionPreset(id, preset)`：已存在则先 delete 再 set（LRU 刷新），`size > SESSION_PRESET_MAX` 时删除最旧键；`agent/pre-step` 改用该方法写入；`_shutdown()` 中 `sessionPresets.clear()`。（不改变 preset 语义与默认设置，不新增磁盘写入。）
2. 新增 `scripts/soak.mjs`（自写、本地、无网络/模型，仅用临时 home）：
   - `--iterations N`（默认 20000，范围 100..500000）、`--json`；
   - 驱动 N 个不同 session 的 `agent/pre-step`（检查 `sessionPresets` 上限）、N 次 telemetry `inc`（环 ≤50）、N 次 refusalMemory `note`（≤32）、最多 5000 段合成流经 `decodePlaceholderStream`（含跨 chunk 占位符与 tool-call block-end）、随后 `disposePlugin` 并检查 `disposed`、`_hostTimer===null`、`sessionPresets.size===0`、`refusalMemory.size===0`；
   - 以 `--expose-gc` 运行时在前后各 `global.gc()` 并记录 `heapBefore/heapAfter/heapDeltaBytes`，堆增长超过 32 MB 判失败；退出码 0/1/2。

## 3. 测试（`test/p15-g3-stability.test.mjs`，4 例，全部通过）

1. **LRU 上限**：连续喂入 `SESSION_PRESET_MAX + 400` 个不同 session → `sessionPresets.size === 256`，`sess-0` 被淘汰、最新保留；重新 touch 当前最旧键后再新增 8 个 → 被 touch 的仍保留、其下一个最旧键被淘汰；dispose 后 map 清空。
2. **有界结构压测**：telemetry 10,000 次 `inc` → 计数器 10000、`lastEvents.length === 50` 且事件不含正文；refusalMemory 5,000 个 session `note` → `size === maxEntries (32)`；`clear()` 后 0。
3. **dispose 资源释放**：有 profileDir 时 `_hostTimer` 创建；注册路由、注册 prompt section、LLM 原型被包装、sessionPresets/refusalMemory 有数据；`disposePlugin` 后：`disposed=true`、`_hostTimer=null`、`sessionPresets.size=0`、`refusalMemory.size=0`、`plugin.routes.length=0`、所有路由 `__disposed=true`、section `disposed=true`、LLM 原型 `streamWithRegistration` 恢复为原函数、所有 effects `done=true`；dispose 后 `_onStream` 直通、pre-step 不再记忆新 session。
4. **soak 探针（3,000 次迭代，`--expose-gc`）**：`ok=true`，`gcAvailable=true`，`sessionPresetsSize ≤ 256`、`telemetryEvents ≤ 50`、`refusalSize ≤ 32`、`streamDecoded`、`disposed`、`heapStable` 全为 true；`afterDispose` 各清理标志为真。实际堆增量以本次回归运行时 JSON 为准（阈值 32 MB，通常远低于阈值）。

## 4. 已验证 / 未验证 / 遗留

- **已验证**：上述 4 例通过；soak 3,000 次（单测）与 20,000 次（可选手跑命令）结构上限与释放检查；`scripts/soak.mjs` 不写仓库、只读插件模块 + 临时目录。
- **未验证**：真机 iOS（nodemobile）长时间运行的真实 RSS/内存曲线与 Jetsam 行为——当前用 Node 堆与结构上限作代理，**仍需真机观察**；连续多日真实会话/流式负载下的 `heapDeltaBytes` 稳定性（仅合成负载）；`decodePlaceholderStream` 在异常中断时 `argPending` 由生成器回收（未单独测中断路径）。
- **遗留**：`sessionPresets` 上限 256 为经验值（每项仅一个短 preset 字符串，内存极小）；如需可调可再评估。fp.14 的运行时变更（G1/G2/G3 相关文件）**尚未真机验证**，当前已验证基线仍为 `fp.13`。
