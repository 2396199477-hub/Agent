# 任务 G5 文档 · 插件状态可视化、中文诊断信息、故障定位

- 日期：2027-01-01；版本：`0.3.0-fp.15`（待真机验证；已验证基线仍为 `fp.14`）
- 改动：`status.mjs`（`diagnose()`、增强 `formatStatus()`、`buildStatus()` 增 `compat`）、`index.mjs`（`_refreshStatus()` 写入 `report.diagnosis`）；新增 `test/p17-g5-diagnostics.test.mjs`（dev-only）。不新增 Web UI、不写宿主；仍是只读状态输出（`status.json` 照旧由 `_refreshStatus` 写入插件自己的 home）。

## 1. 状态可视化（`GET /api/iron-purge/status` 的 `text` 与 `status` JSON）

保留全部旧行（兼容既有使用/测试）：`IronPurge <version> · fish-pocket · id/runtime`、`状态:`、`数据目录:`、`开关文件:`、`技术模式:`、`技能库:`、`接口:`、`进程:`、`最近错误:`。新增中文段：

```
自检摘要: 通过 · 降级=false · seam 6/6
设置摘要: 变体=base · 技能预算=0 · 流式早停=关 · 自动续写=开/关 · 自定义技能=关 · 知识卡=关
兼容性: 实测矩阵 DSH 0.2.2-rc.5 · Fish Pocket 1.2.6 / 1.2.7 / 1.2.8 · 实际宿主版本=未暴露（以 selftest seam 结果为准）
诊断:
- [提示] SELFTEST_OK: 自检 6/6 通过，未降级。
  建议: 无需处理。
- [提示] SKILLS_OK: 技能库完整：52/52 可用（v2）。
  建议: 无需处理。
...
```

- JSON 增字段：`status.compat`（矩阵 + overall）、`status.selftest.compat`、`status.diagnosis`（数组：`{code, level:"error"|"warn"|"info", message(中文), action(中文建议)}`）；`status.json` 同步包含 `diagnosis`。原有字段与技能/设置/开关语义不变。

## 2. 故障定位规则（`diagnose(report)`，纯函数、只读）

| 代码 | 级别 | 触发条件 | 中文诊断/建议（摘要） |
|---|---|---|---|
| `STATUS_MISSING` | error | report 为空/非对象 | 状态报告缺失；调用 `/status`，检查插件启用 |
| `SELFTEST_MISSING` | warn | 无 `selftest` | 缺自检结果；调用 `/selftest` |
| `SELFTEST_DEGRADED` | error | `selftest.ok===false` 或 `degraded===true`（state 或 selftest） | 自检未通过：关键兼容 seam 缺失（列 reasons/failed），已降级直通；核对宿主版本、回退上一基线、保留 selftest 输出 |
| `SELFTEST_OK` | info | selftest ok 且未降级 | 自检 6/6 通过 |
| `TOGGLE_READ_FAILED` | error | `state.lastError(Code)` 含 TOGGLE / toggle.json / 开关 | toggle.json 读取失败（错误码+消息），已回退默认/上次可用状态；修复或删除坏 JSON 后重新 `POST /toggle` |
| `STATE_ERROR` | error | 其他 `lastError` | 运行状态异常；保留输出/日志，重启复现，必要时回退 |
| `TOGGLE_DEFAULT` | info | `persisted=false` 且 `disk.exists=false` | 开关为默认启用，toggle.json 未落盘；需要持久化时调用 `POST /toggle` |
| `SKILLS_UNLOADED` | warn | `skills` 为空 | 技能库未加载；确认 52 篇与安装完整 |
| `SKILLS_MISMATCH` | warn | `total !== available` | 目录 X 条/可用 Y 条（失效或缺失文件）；重新安装完整包，核对 52 篇，避免旧目录残留 |
| `SKILLS_EMPTY` | warn | `total===0` | 技能库条目 0；检查安装包并重启 |
| `SKILLS_OK` | info | `available===total>0` | 技能库完整（52/52 v2） |
| `ROUTES_INCOMPLETE` | warn | `surface.routes.length < 13` | HTTP 路由不完整 n/13；检查 `connection.fetch.register` 并重启引擎 |
| `COMPAT_UNKNOWN` | info | `compat.overall` 为 unknown/partial-unknown | 宿主实际版本未暴露；列出实测矩阵，以 6 seam 为准；记录实际版本 |
| `HEALTHY` | info | 无 error/warn 项 | 未发现异常：版本/自检/路由/技能库/设置正常 |

（`TOGGLE_DEFAULT` 等提示级项不会阻止 `HEALTHY`：健康定义是“无 error/warn”。）

## 3. 测试（`test/p17-g5-diagnostics.test.mjs`，4 例，全部通过）

1. `formatStatus`：健康报告输出含旧行（`状态: 已开启（已持久化）`、`技能库: 52/52 v2` 等）与中文新段（`自检摘要: 通过 · 降级=false · seam 6/6`、`设置摘要: 变体=base · 技能预算=0`、`兼容性: 实测矩阵 DSH 0.2.2-rc.5 · Fish Pocket 1.2.6 / 1.2.7 / 1.2.8`、`诊断:`、`SELFTEST_OK`/`SKILLS_OK`/`HEALTHY`）；空输入返回 `""`。
2. 故障报告（selftest degraded、reasons `ctx.on`、toggle 读取错误、skills 53/52、routes 1 条）：命中 `SELFTEST_DEGRADED`（error，中文/回退建议）、`TOGGLE_READ_FAILED`（error，toggle.json/修复或删除坏文件）、`SKILLS_MISMATCH`（warn，`目录 53 条、可用 52 条`）、`ROUTES_INCOMPLETE`（`1/13`），不含 `HEALTHY`；所有条目 message 含中文、action 为字符串。
3. 边界：`diagnose(null)` → `["STATUS_MISSING"]`；无 selftest/skills null/未落盘/兼容未知 → `SELFTEST_MISSING`、`TOGGLE_DEFAULT`、`SKILLS_UNLOADED`、`COMPAT_UNKNOWN` 且无 error；健康报告全为 info 且含 `HEALTHY`；`skills.total=0` → `SKILLS_EMPTY`。
4. 插件 `/status` 路由：返回 `status.diagnosis` 数组含 `SELFTEST_OK`/`SKILLS_OK`/`COMPAT_UNKNOWN`；`status.selftest.compat` 与 `status.compat` 矩阵存在；`text` 含 `诊断:`、`自检摘要:`、`技能库: 52/52 v2`、`SELFTEST_OK` 与实测矩阵（1.2.6/1.2.7/1.2.8）；写入 home 的 `status.json` 也含 `diagnosis`。

## 4. 已验证 / 未验证 / 遗留

- **已验证（模拟环境）**：上述 4 例 + 既有 routes/status 测试通过；无 Web 前端改动（仓库不包含 App UI）。
- **未验证**：真机 iOS 上完整 `text` 的显示效果（当前状态文本供 App/接口展示与复制，未做图形界面）；极长错误消息的排版；其他语言环境；`diagnosis` 字段接入 App 原生 UI 的呈现。
- **遗留**：实际宿主版本自动采集仍缺；`diagnose` 规则为只读文本层面，不会自动修复问题（避免越权改宿主）；新增故障码时同步更新本文与测试。
