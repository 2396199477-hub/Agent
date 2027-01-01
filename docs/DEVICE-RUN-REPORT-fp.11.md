# 真机运行记录 · 0.3.0-fp.11（用户报告）— 任务 D1 文档

- 记录日期：2026-12-31（Asia/Shanghai）
- 被测成品包：`release/dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`
  - 大小：307,616 字节
  - SHA-256：`cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051`
  - 结构：88 entries = 86 个插件文件 + `MANIFEST-SHA256.txt` + `INSTALL.txt`；52 篇技能文档
- 设备与宿主：用户本人的 Fish Pocket 真机（具体机型、iOS 版本、Fish Pocket 版本、DSH 版本字符串未回传）
- 执行人：用户
- 用户报告原话：**“真机测试了都没有报错，运行正常”**

## 1. 结论

**整体冒烟：通过（用户报告）。** 真机运行过程没有报错、功能运行正常；本记录没有失败项。

## 2. 证据等级与边界（避免过度解读）

1. 这是**用户口述的整体结论**，不是逐项验收表：没有附带 `selftest` 输出、`status.json`、截图、耗时或逐项勾选结果。
2. 因此本记录只断言：“`0.3.0-fp.11` 包在真机安装/运行后，用户报告无报错、运行正常”。`docs/DEVICE-CHECKLIST.md` 的 A~G 逐项（例如 6 个 seam 的 `selftest.checks`、`state.degraded`、逐项 opt-in 开关、禁用/恢复、卸载清理）**仍为待回填**，不因本次整体结论而自动标记为已逐项验证。
3. 本次真机测试对应的包是 **fp.11**；之后本地代码仅做过文档、脚本、测试与版本文案调整（fp.12 的 D1/D2/D3 不改运行期行为），fp.12 包与 fp.11 包的运行期文件（插件目录中除 `README.md`、`package.json` 版本号外）相同；重新打包后的 fp.12 包仍建议按同一检查单复验一次或至少确认 `selftest` 与版本号。
4. 模型侧 A/B（`skillLibraryChars` 0 vs 4000/8000）未执行、未评分；各 opt-in 开关的真实效果仍待逐项开启验证。

## 3. 据此更新的文档

| 文档 | 更新 |
|---|---|
| `README.md`（中文） | 特性表新增“真机冒烟”行；兼容性“开发基线”与“真机前检查单”条目更新为“用户 2026-12-31 报告整体无报错、运行正常；逐项待回填” |
| `README.en.md` | Status 行、安装后检查说明、兼容性 “How this was verified so far” 同步为相同口径 |
| `docs/DEVICE-CHECKLIST.md` | 顶部说明改为“2026-12-31 补记：用户已报告整体运行无报错、正常；逐项勾选与 `status.json` 待回填” |
| `docs/CUMULATIVE-REVIEW-fp.11.md` | 末尾追加真机补记 |
| `docs/CUMULATIVE-REVIEW-fp.12.md` | 本批累计审查（D1/D2/D3 + 真机冒烟） |
| `docs/TEST-EVIDENCE.md` | 证据索引新增“真机冒烟（用户报告）”状态与链接 |

## 4. 待回填清单（真机）

- [ ] `GET /api/iron-purge/selftest` 输出（`ok`、`checks` 6 项、`tested`）
- [ ] `GET /api/iron-purge/status` 关键字段（`version`、`state.active`、`state.degraded`、`customSkills`）
- [ ] `<home>/status.json` 拷回本机后 `node scripts/smoke-host.mjs --home <目录>` 的结果
- [ ] `docs/DEVICE-CHECKLIST.md` F 表：A~E 各项勾选、可选开关逐项结果、通过项数
- [ ] 设备信息：机型 / iOS / Fish Pocket / DSH 版本字符串
- [ ] 若要在真机验证 opt-in 开关：按 D 节逐项开启，记录每项计数（`earlyAbort`、`driftRemoved`、`preheated`、`reanchored`、`escalated`、`customSkills` 摘要）与观察结果
