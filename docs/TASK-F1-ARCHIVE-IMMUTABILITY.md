# 任务 F1 文档 · 发布归档不可变性

- 日期：2026-12-31；性质：**工程维护批次 F**（不升级插件版本，仍为 `0.3.0-fp.13`）
- 涉及：`dsh-iron-purge-fish-pocket/scripts/pack-release.mjs`、`scripts/acceptance.mjs`、`scripts/acceptance-lib.mjs`、`test/p9-immutability.test.mjs`、`docs/DEVICE-BASELINE.md`

## 1. 审查发现的问题（真实缺陷，已修复）

1. **`pack-release.mjs` 原先无条件覆盖同版本归档**：`fs.writeFileSync(zipPath, zipBuf)` 直接重写 `release/<name>-<version>.zip` 并重写 `SHA256SUMS` 中对应行。任何人改了工作区后重跑打包，都会覆盖已发布的 fp.13 归档，破坏“已发布归档不可变”与哈希证据链。
2. **`acceptance.mjs` 的 `pack` 步骤原先直接调用 `pack-release.mjs`（写入 release/）**：验收本身会重写 ZIP 与 `SHA256SUMS`，且无法证明“验收前后历史产物一致”，与 F1 验收要求冲突。
3. 两者叠加意味着“正式发布”与“临时构建验证”没有区分，存在验收过程改动发布产物的风险。

## 2. 修复后的行为

`pack-release.mjs` 三种模式（`--json` 可选）：

| 模式 | 命令 | 行为 | 退出码 |
|---|---|---|---|
| 正式发布 | `node scripts/pack-release.mjs --official` | 目标不存在：写入 `release/<name>-<version>.zip` 并把新行加入 `release/SHA256SUMS`；**目标已存在：拒绝覆盖且不写任何文件** | 0 成功；3 已存在（拒绝）；3 `SHA256SUMS` 有同名条目但 zip 缺失（不一致状态，拒绝） |
| 临时构建验证（默认 / `--check`） | `node scripts/pack-release.mjs --check` | **不写 release/、不写 SHA256SUMS**；在内存中构建候选并与已发布归档逐字节比较：一致→exit 0；不一致→exit 4（提示需升级版本或 `--out`）；归档不存在→exit 2 | 0 / 2 / 4 |
| 临时构建输出到指定路径 | `node scripts/pack-release.mjs --out <file>` | 把候选写到 `--out` 指定的临时路径（通常为系统临时目录），用于本地实验；若 `--out` 指向 `release/` 内且未同时 `--official`→exit 2 | 0 / 2 |

输出标记：
- 正式：`packed : release/...` / `files : ...` / `sha256 : <64hex>` / `sums : release/SHA256SUMS updated`
- 验证：`verify-build : release/...` / `files : ...` / `sha256 : <64hex>` / `result : matches immutable release archive (nothing written; SHA256SUMS untouched)`
- 差异：`sha256 : <candidate>` + `FAIL: candidate build ... differs from immutable release archive ...`

`acceptance.mjs` 改动：
- `pack` 步骤改为 `scripts/pack-release.mjs --check`（验证构建），不再写 release/；
- 运行前后对 `release/*.zip`（逐文件 SHA-256）与 `release/SHA256SUMS` 做快照对比（`releaseBefore` / `releaseAfter` / `releaseUnchanged`）；任一变化 → 新增的 `release-integrity` 步骤判 FAIL 并使验收整体失败；
- 快照写入 `bench/acceptance-0.3.0-fp.13.json` 的 `releaseIntegrity{ before, after, unchanged }`；
- `acceptance-lib.validateStep("pack")` 要求输出含 `packed :` 或 `verify-build :`、64 位 `sha256 :`、以及 `sums : release/SHA256SUMS updated` 或 `matches immutable release archive` 之一（缺“不可变结果标记”判失败）。

## 3. 回归测试（`test/p9-immutability.test.mjs`，3 例）

1. **真实仓库 `--check`**：退出 0、输出 `verify-build : release/<zip>` 与 `matches immutable release archive`；运行前后 `release/*.zip` 哈希与 `SHA256SUMS` 哈希完全相等（无写入）。
2. **临时仓库副本**（复制插件目录到临时 repo）：
   - `--official` 首次成功（zip 与 SHA256SUMS 生成，hash 对应）；
   - 再次 `--official` → exit 3、提示 `refusing to overwrite existing release archive`，zip 字节与 SHA256SUMS 完全不变；
   - `--check` 无改动 → exit 0 匹配、无写入；
   - 改副本 `README.md`（打包内文件）后 `--check` → exit 4 提示 `differs from immutable release archive`，release zip 与 sums 不变；
   - 此时 `--official` 仍 exit 3（同版本已存在，不可覆盖）；
   - `--out <tmp>/scratch.zip` 成功写出候选（内容反映改动），release/ 与 sums 不变；`--out` 指向 release/ 内且无 `--official` → exit 2、不落盘。
3. **静态契约**：`acceptance.mjs` 使用 `--check`、包含 `releaseBefore/releaseAfter/releaseUnchanged/release-integrity` 与 `changed during acceptance`，且不调用 `--official`、不写 release/；`pack-release.mjs` 含三条保护提示语。

## 4. 已验证（本轮实际运行）

- 真实仓库 `pack-release.mjs --check` exit 0，`verify-release.mjs` PASS（repo 86/86 字节一致）；fp.13 zip 仍为 308,543 字节、SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`。
- 完整 `acceptance.mjs` 运行前后：`release/*.zip`（10 个）与 `release/SHA256SUMS` 哈希不变；`release-integrity` PASS。
- `test/p9-immutability.test.mjs` 3/3 通过。

## 5. 未验证 / 遗留

- 未在真机上验证（与发布归档机制无关，属本地脚本行为）。
- 未实际发布新版本（fp.14 未升级）；`--official` 的“首次发布”路径只在临时仓库副本中验证，未对真实仓库执行新版本正式打包。
- `--out` 允许覆盖任意临时路径（不检查已存在文件），这是“临时构建”的预期语义；不要把它指向 `release/`（已被拒绝，除非同时 `--official`）。
- `acceptance` 的 release 快照只覆盖 `release/*.zip` 与 `SHA256SUMS`（`release/baselines` 与 README 不在其范围；由 release-audit / privacy-audit 与人工审查覆盖）。
