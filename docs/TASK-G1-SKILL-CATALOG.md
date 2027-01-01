# 任务 G1 文档 · 技能目录一致性、失效条目检查、资源完整

- 日期：2026-12-31；版本：`0.3.0-fp.14`（G1/G2/G3 批次，`fp.14` 待真机验证；已验证基线仍为 `fp.13`）
- 改动文件：`dsh-iron-purge-fish-pocket/vendor/skill-library.js`（运行期，进包）；新增 `test/p13-g1-skill-catalog.test.mjs`（dev-only）

## 1. 问题（真机观察到的真实不一致）

- fp.13 真机报告 `(2)` 的 `status` 显示 `skills: { version: 2, total: 53, available: 52 }`，但仓库打包 52 篇技能文档（reverse 8 / crack 8 / pentest 13 / redteam 23）。
- 审计脚本（临时 Node 检查，未入库）读取 `vendor/skill-library.js` 的 `CATALOG` 并与 `skills/` 磁盘文件对照：
  - `catalog entries 53`
  - `missing files: [{"mode":"pentest","dir":"pentest","name":"offensive-sqli","file":"skills/pentest/offensive-sqli.md"}]`
  - `orphan files: []`
  - `skillLibrarySnapshot() → total/available = 53 52`
- 根因：早期从 53 篇清理为 52 篇时（fp.5 文档口径修正），`CATALOG` 中 `pentest/offensive-sqli` 这一失效条目未删除；`skillLibrarySnapshot()` 的 `total = CATALOG.length`（53）而 `available = 存在文件的条目数`（52），导致真机状态出现“52/53 可用”的假缺口；同时 `pentest` 模式的 core 技能包在选择时引用了不存在的条目（读取静默为空）。

## 2. 修复

1. 从 `CATALOG` 删除失效条目 `{ mode: "pentest", dir: "pentest", name: "offensive-sqli", … }`；注释“渗透（自带 14 项）”改为“自带 13 项”。
2. 新增导出 `skillCatalogAudit()`（只读）：返回 `{ ok, version, total, available, missing, orphans, duplicates }`；`ok` 要求无缺失、无未登记文件、无重复且 `available === total`。`skillLibrarySnapshot()` 形状不变，`total`/`available` 恢复一致（52/52）。
3. 资源完整性测试（`test/p13-g1-skill-catalog.test.mjs`，3 例）：
   - 目录审计：`skillCatalogAudit().ok === true`、`total === 52`、`available === 52`、`missing/orphans/duplicates` 均为空；`missing` 不含 `pentest/offensive-sqli`；`snapshot.total === snapshot.available === 52`；磁盘计数 reverse 8 / crack 8 / pentest 13 / redteam 23；每个模式的 `core_skills/boost_skills` 均能找到对应文件。
   - 每篇技能文档完整：≥200 字符；YAML frontmatter 存在；`name:` 与文件名一致；`description:` 与 `whenToUse:` 非空；正文 ≥120 字符。
   - 配套资源完整：5 份第三方许可文本各 ≥500 字节；`default-prompt.md` 非空（>200 字符）；`variants/{base,code,concise}.md` 各 >100 字节；`knowledge.mjs` 存在且 >1000 字节。
4. 配套文档/测试计数：README 技能总数仍为 52（无需改）；`docs-consistency` 测试文件清单加入 p13/p14/p15 与 `scripts/soak.mjs`。

## 3. 验证结果

- `node --test test/p13-g1-skill-catalog.test.mjs` → **3/3 通过**。
- 真机侧影响：fp.14 安装后 `status.skills` 应为 `total: 52, available: 52`（`formatStatus` 显示 `52/52 v2`）——**待真机验证**（当前真机已验证的是 fp.13 的 `53/52` 显示，为旧目录计数）。
- 未改技能文档内容/数量（52 篇不变）；未改插件设置默认值。

## 4. 未验证 / 遗留

- fp.14 真机实际加载后的 `skills` 计数与 `pentest` 核心技能包行为待真机确认（本机模拟/单测已覆盖目录与快照一致性）。
- `skillCatalogAudit()` 目前用于测试；未接入 `/selftest` 或 `status` 输出（避免改变已验证的 status 结构；如需可在后续版本加为诊断字段）。
- `skills.total` 在 fp.13 真机上是 53/52；fp.14 修复后不再存在该差异，历史记录保留在 `docs/DEVICE-VERIFY-fp.13.md`。
