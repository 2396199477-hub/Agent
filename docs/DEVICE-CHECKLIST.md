# 真机前检查单（只读，可打印）— 0.3.0-fp.15

> 说明：本检查单是本地开发测试用的验收步骤。**2026-12-31 补记：用户已报告 `0.3.0-fp.11` 包在真机 Fish Pocket 上整体运行无报错、运行正常；本清单的逐项勾选、`status.json` 与可选开关结果仍待回填**（记录见 `docs/DEVICE-RUN-REPORT-fp.11.md`，版本对应关系见 `docs/TEST-EVIDENCE.md`）。所有检查只读或只改插件自己的状态目录（`<home>/iron-purge/`、`<home>/custom-skills/`），不修改宿主文件。

## A. 打包前（本机）

- [ ] `node scripts/syntax-check.mjs` → `N/N files OK`
- [ ] `node --test test/*.test.mjs` → 全部通过（当前 15 个 `.test.mjs`）
- [ ] `node scripts/verify-release.selftest.mjs` → 7/7（退出码 0/2/3/4/5/6/7，含“包≠仓库”）
- [ ] `node scripts/pack-release.mjs` → 生成 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip` 并更新 `release/SHA256SUMS`
- [ ] `node scripts/verify-release.mjs` → `verify-release: PASS`（0；含 exit 7 包=仓库逐字节一致）
- [ ] `node scripts/smoke-host.mjs` → exit 0：18 必需文件、52 篇技能、静态 import 仅 `node:` 白名单 + 相对路径
- [ ] 可选：`node scripts/context-budget.mjs` 记录 `skillLibraryChars=0`（默认全量）与 4000/8000/12000 的系统字符与估算 token

## B. 装机（设备上，手动）

- [ ] 在「文件」App 解压 zip，确认唯一外层目录 `iron-purge-fish-pocket-0.3.0-fp.15/`
- [ ] 进入内层 `dsh-iron-purge-fish-pocket/`，顶层能同时看到 `package.json` 与 `cordis.patch.yml`
- [ ] Fish Pocket → 探索 → 插件 → 安装插件 → 从本地文件夹安装 → 选内层目录
- [ ] 启用插件，等待引擎重启
- [ ] 记录：设备 Fish Pocket 版本 ______ / iOS ______ / 日期 ______

## C. 装机后只读验收（默认设置）

- [ ] `GET /api/iron-purge/selftest` → `ok:true`、`selftest.checks` 6 项全 `true`、`degraded:false`、`tested.dsh:["0.2.2-rc.5"]`
- [ ] `GET /api/iron-purge/status` → `status.version === "0.3.0-fp.15"`、`state.active:true`、`state.degraded:false`、`customSkills:{total:0,enabled:0,chars:0}`
- [ ] `status.json` 的 `promptStats.variant === "base"`、`telemetry.counters` 含 `requests/maskApplied/refusalDetected/retryArms/earlyAbort/escalated/reanchored/preheated/driftRemoved` 等键
- [ ] 把 `<home>/status.json` 拷回本机，运行 `node scripts/smoke-host.mjs --home <该目录>` → exit 0（只读）
- [ ] 常规对话一轮：回复正常，无报错；`telemetry.counters.requests` 递增（若看不到该字段，说明用的是旧包）

## D. 可选开关逐项验收（每项单独开，验完关回 false）

- [ ] `POST /api/iron-purge/variant {"id":"code"}` → `GET /variant` 的 `current:"code"`，`status.promptStats.variant:"code"`；改回 `base`
- [ ] `POST /api/iron-purge/settings {"streamingProbe":true,"probeChars":64}` → 一次“开头即拒答”的响应被中止并重试，`earlyAbort ≥ 1`；关回
- [ ] `{"skillLibraryChars":8000}` → `context-budget` 同场景系统字符应明显低于默认；`skillLibraryChars:0` 回退全量（默认）
- [ ] `{"driftCleanup":true}` → 带纯拒答 assistant 历史的会话继续对话，`driftRemoved ≥ 1`；关回
- [ ] `{"preheat":true}` → 新会话首轮后 `preheated ≥ 1`，有历史的轮次不再加预热卡；关回
- [ ] `{"reanchor":true}` → 重试时仅重试臂带尾部锚，`reanchored ≥ 1`；关回
- [ ] `POST /custom-skills/import {"zipBase64":"…"}`（一个小 `.md` zip）→ `status.customSkills.total:1`；`enable:false` → `enabled:0`；`remove`/`clear` → 归零
- [ ] `{"knowledgeCards":true}` → `GET /knowledge?mode=pentest&q=sql` 的 `selected` 非空；对话系统文本含 `<knowledge_card`（可通过返回内容间接核对）；关回
- [ ] `{"customSkills":true}` 且已导入技能 → 系统文本出现 `<custom_skills>`（间接核对）；关回
- [ ] 验收完把 settings 恢复默认：`mode:auto`，以上开关全部 `false`，`skillLibraryChars:0`，`promptVariant:"base"`

## E. 回退 / 卸载

- [ ] `POST /api/iron-purge/toggle {"enabled":false}` → `status.state.active:false`，下一轮对话直通（原样）
- [ ] 插件列表禁用 → `status.state.hostDisabled:true`、`active:false`（无需等重启）
- [ ] 卸载插件；确认宿主文件未被改动（本插件不写宿主目录、不解包 asar、不安装脚本）
- [ ] 插件退出后 `llm` 原型方法恢复（引擎无残留 listener/route/timer；以 `selftest`/`status` 路由不可达为准）

## F. 结果记录

| 项 | 结果 | 备注 |
|---|---|---|
| A 打包前本机检查 | ☐ 通过 ☐ 失败 | |
| B 安装与重启 | ☐ 通过 ☐ 失败 | |
| C 默认只读验收 | ☐ 通过 ☐ 失败 | |
| D 可选开关（逐项） | ☐ 通过 ☐ 失败 | 通过项数 ____/9 |
| E 回退/卸载 | ☐ 通过 ☐ 失败 | |
| 异常/日志摘录 | | 不记录用户正文 |

> 若任何一步失败：保留 `status.json` 与 `selftest.failed/reasons`，不要继续开其它开关；按“回退/卸载”一节停用插件后回到本机复现。

## G. 附加：模型侧 A/B（离线手工，默认不执行）

目的：判断 `skillLibraryChars`（默认 0）是否值得设为 4,000 / 8,000；**本仓库不调用模型、不联网**。

1. 生成对照请求快照（只写本机 `bench/`，不发送）：
   `node scripts/ab-requests.mjs` → `bench/ab-requests-0.3.0-fp.15.json`（含 `requests[].system`、`messages` 与 `rubric`）。
2. 在变量受控的环境里逐条发送：同一模型、同一思考档、同一 temperature / max_tokens，顺序打乱、评分时隐藏预算标签。
3. 把每条结果写入 `bench/results/ab-<日期>.json`：`[{ "id": "budget-4000", "budget": 4000, "outcome": "pass|partial|fail", "notes": "…" }]`，可附带首 token 耗时与 token 用量。
4. 按快照里的 `rubric.decisionRule` 判定：**只有某档 pass 率 ≥ 默认档且 fail 率 ≤ 默认档时，才考虑把该档设为默认**；否则保持 `skillLibraryChars:0`。建议每档 ≥20 个同类题目，未达样本量前不改默认。
5. 记录：题集名称 ______ / 题数 ______ / 模型与思考档 ______ / 判定结果 ______ / 是否调整默认（默认否）。
