# 任务 G2 文档 · 设置持久化、重启恢复、异常状态回退

- 日期：2026-12-31；版本：`0.3.0-fp.14`（待真机验证；已验证基线仍为 `fp.13`）
- 改动文件：`dsh-iron-purge-fish-pocket/settings.mjs`、`toggle.mjs`（运行期，进包）；新增 `test/p14-g2-persistence.test.mjs`（dev-only）；未改默认设置（25 键与取值保持原样）

## 1. 审查发现与改进

| 项 | 现状/问题 | fp.14 改进 |
|---|---|---|
| 设置损坏可见性 | `readSettings()` 对缺失/非法 JSON 一律静默回退默认值，没有诊断状态 | 新增导出 `readSettingsState(home)` → `{ exists, valid, error, settings }`：缺文件 `exists:false, valid:true`；非 JSON/非对象/数组 → `valid:false, error` 且 `settings` 为完整默认值；`readSettings()` 改为返回其 `settings`（行为不变） |
| 设置写入原子性 | 临时文件名为 `${file}.${pid}.${Date.now()}.tmp`、`openSync(tmp,"w")`，同毫秒并发可能复用名字 | 临时名加入随机后缀 `${pid}.${Date.now()}.${rand}.tmp`，改用独占创建 `openSync(tmp,"wx",0o600)`；写入 + fsync + 原子 rename；失败清理临时文件、原文件字节不变并抛出 |
| 设置非法字段 | `normalizeSettings` 已拒绝非法值并回退默认；写回合并时非法 patch 字段会回退为默认（非保留旧值） | 保持该语义并写入测试固化：非法/未知字段不会持久化，合法未涉及的字段保留 |
| toggle 初次读取错误码 | `createToggle` 初始 `toggle.json` 非法时只设置 `lastError`，`lastErrorCode` 为空 | 初始错误同时设置 `lastErrorCode = "ERR_IRON_PURGE_TOGGLE_READ"` |
| `persisted` 失真 | `info().persisted` 在文件被删除/损坏后仍可能沿用上次的 `true` | `persisted` 仅在当前能读到合法 `toggle.json`（`enabled` 为布尔）时为 `true`；文件被删/损坏时显示 `false`（回退状态） |
| 外部损坏/修复不通知 | `pollExternal` 读到损坏文件只设 `lastError` 不通知订阅者；文件修复为合法值但开关未翻转时也不清错误 | 损坏首次被检测 → 更新 `lastError/lastErrorCode` 并 `notify()`；恢复合法后清空错误，若有错误状态或值变化则 `notify()`；非法文件永不翻转当前生效开关（保持默认/上次状态） |

## 2. 测试（`test/p14-g2-persistence.test.mjs`，5 例，全部通过）

1. **设置持久化/重启/损坏回退/修复**：初始默认；`writeSettings` 写入 `mode:"reverse"`、`promptVariant:"concise"`、`skillLibraryChars:8000`、`autoContinue:true`、`probeChars:512`、`postPrompt:"hello"`、`unknownKey` → 文件不含未知键；重新读取（模拟重启）得到全部持久化值；非法 patch（`mode:"bogus"`、`retryMax:999`、`promptVariant:"nope"`、`probeChars:5`、`skillLibraryChars:123`、`streamingProbe:"yes"`）回退为默认，未涉及的 `autoContinue:true` 保留；损坏 JSON / JSON 数组 → `readSettingsState().valid=false`、`readSettings()` 返回默认；随后 `writeSettings({promptVariant:"code"})` 原子修复文件，无 `.tmp` 残留。
2. **设置写失败回滚**：Windows 只读目标（rename 失败 EPERM；POSIX 用只读目录）；`writeSettings` 抛出，原 `settings.json` 字节完全一致、无 `.tmp` 残留、仍可读到旧值。
3. **toggle 重启/损坏回退/恢复**：`writeToggle(false)` → 新 `createToggle`（模拟重启）`config.enabled=false`、`persisted=true`；把 `toggle.json` 写坏 → 新实例保持默认 `enabled=true`（不抛错），`persisted=false`、`lastError` 非空、`lastErrorCode="ERR_IRON_PURGE_TOGGLE_READ"`；`setEnabled(false)` 修复文件后 `persisted=true`、错误清空。
4. **运行期外部损坏/修复通知**：订阅者收到损坏通知（错误码正确、开关不翻转）；外部写回合法同值 → 错误清空并通知；删除 `toggle.json` → `info().persisted=false`。
5. **插件 HTTP 路由的重启恢复与异常回退**：`POST /api/iron-purge/settings`（`mode:"reverse"`、`promptVariant:"concise"`、`autoContinue:true`、`skillLibraryChars:4000`）+ `POST /api/iron-purge/toggle {enabled:false}` → 销毁实例；同一 `home` 新建实例（模拟重启）`config.enabled=false`、`isActive()=false`，`GET /settings` 返回持久化值，`GET /status` 反映 `active:false`、`enabled:false` 与设置；把两个文件都写坏 → 新实例 `config.enabled=true`（默认回退）、`GET /settings` 返回默认、`GET /status` 的 `state.lastError`/`lastErrorCode` 暴露读取错误；再经 `POST /settings {mode:"crack"}` 与 `POST /toggle {enabled:true}` 修复两个文件（读回合法、无错误）。

## 3. 验证结果与边界

- `node --test test/p14-g2-persistence.test.mjs` → **5/5 通过**；既有 `settings-toggle`/`lifecycle`/`routes` 测试保持通过（全套见累计回归）。
- 未改动：默认设置（25 键）与取值、`/settings`、`/toggle` 响应结构（仅通过状态字段体现错误）；`writeSettings` 的非法字段语义为“回退默认”而非“保留旧值”。
- 仍未验证/遗留：真机（iOS nodemobile）上的实际文件系统 rename/fsync 行为与掉电一致性；设置 JSON 损坏时状态页/`status` 中仍无独立 `settingsError` 字段（`readSettingsState` 已导出，可供后续接入）；多进程同时写同一 `home` 的竞争（插件单进程运行，未实测）。
