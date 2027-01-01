# Release 成品包

| 项目 | 值 |
| --- | --- |
| 文件 | `dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip` |
| 版本 | `0.3.0-fp.15`（真机基础验证通过，2027-01-01 13:59:50 +08，报告 `(4)`） |
| 打包日期 | 2027-01-01 |
| 大小 / 条目 | 314,958 字节；88 entries = 86 个插件文件 + `MANIFEST-SHA256.txt` + `INSTALL.txt` |
| SHA-256 | 见 `release/SHA256SUMS` 中对应 zip 行（该文件**只记录 zip 级 SHA-256**：每行 `<zip sha256><两个空格><zip 文件名>`；**不含自己这一行**，也**不包含包内逐文件哈希**） |
| 包内逐文件哈希 | zip 内 `dsh-iron-purge-fish-pocket/MANIFEST-SHA256.txt`（列出插件目录除自身外每个文件的 SHA-256；由 `verify-release.mjs` 逐文件校验） |
| `SHA256SUMS` 自身完整性 | `SHA256SUMS` 没有自证行；其当前 sha256 需从独立记录/版本库历史核对（本文件生成时 fp.15 状态下为 `bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`；历史上每新增一个归档此值都会变化，旧文档中的 `5ed4…`/`335b…`/`671d…` 是各自当时的状态值，不是当前值） |
| 内容 | `INSTALL.txt` + `dsh-iron-purge-fish-pocket/`（19 个顶层运行期/说明文件、`variants/` 3、`vendor/` 8 JS、`skills/` 52 篇技能文档 + 5 份许可、`MANIFEST-SHA256.txt`） |
| 不入包 | `test/`、`scripts/`、`docs/`、`bench/`（仅仓库内开发使用） |

## 解压后结构

```text
iron-purge-fish-pocket-0.3.0-fp.15/
├── INSTALL.txt
└── dsh-iron-purge-fish-pocket/
    ├── package.json / cordis.patch.yml / README.md / LICENSE
    ├── index.mjs / combat.mjs / settings.mjs / status.mjs / toggle.mjs
    ├── skills-store.mjs / prompt.mjs / technical.mjs / guards.mjs / knowledge.mjs
    ├── telemetry.mjs / variants.mjs / host-platform.mjs / default-prompt.md
    ├── variants/            # base.md / code.md / concise.md
    ├── vendor/              # 8 个 JS（audit/capability-protocol/continue-retry/refusal-retry/sensitive-mask/skill-library/stream-observation/zero-refusal）
    ├── skills/              # reverse 8 / crack 8 / pentest 13 / redteam 23 + THIRD-PARTY-LICENSES（5 份）
    └── MANIFEST-SHA256.txt
```

## 安装

在 iPhone / iPad 上解压后，打开 Fish Pocket → 探索 → 插件 → 安装插件 → 从本地文件夹安装，选择内层的 **`dsh-iron-purge-fish-pocket`** 文件夹。详细步骤见仓库根目录的 [README](../README.md#安装)。

## 校验

```bash
# 仓库内一键校验（zip 哈希 → 结构 → 版本 → 逐文件 MANIFEST 摘要 → node --check）
node dsh-iron-purge-fish-pocket/scripts/verify-release.mjs release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip

# 手工对比 zip 哈希（应等于 release/SHA256SUMS 中对应 zip 行）
sha256sum release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip        # Linux / macOS
Get-FileHash .\release\dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip -Algorithm SHA256   # PowerShell
```

包内 `MANIFEST-SHA256.txt` 列出插件目录除自身外每个文件的 SHA-256；改任何一个文件都会在 `verify-release.mjs` 中失败。`release/SHA256SUMS` 与 `MANIFEST-SHA256.txt` 分工：前者是 **zip 级**清单（同时作为 `verify-release` 的期望哈希输入，供 `acceptance` 前后比对），后者是 **包内逐文件**清单；两者都不包含自身的哈希行。

## 归档与基线状态（更新至 G6-R 收尾，版本仍 `0.3.0-fp.15`）

- 当前版本：`0.3.0-fp.15`（`release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`，314,958 字节，SHA-256 `c355c389a2987429afe9d545761c40066e69d650726fb975658387049e281a73`）；**真机基础验证通过**（2027-01-01 13:59:50 +08，报告 `(4)`：selftest 6/6、skills 52/52、13 路由、25 设置键、diagnosis 5 条全 info），当前基线 `release/baselines/fp.15.json`（`device-basic-fp.15`）。
- 历史版本：`0.3.0-fp.4.zip`、`fp.5`、`fp.6`、`fp.7`、`fp.8`、`fp.9`、`fp.10`、`fp.11`、`fp.12`、`fp.13`、`fp.14` 保留在同一目录，仅作对照/回滚，不作为当前版本；共 **12 个归档**。其中 `fp.11` 经用户报告整体冒烟（`baselines/fp.11.json`）；`fp.13`、`fp.14`、`fp.15` 均已完成真机基础验证（`baselines/fp.13.json`、`fp.14.json`、`fp.15.json`，后者为当前基线）。
- `SHA256SUMS` 当前自身 sha256：`bbb189c81a863a9658948ed04ab94e9fc074b04583c5fa15aa7abf26a79ad5eb`（12 行 zip 记录 + 换行；每次新增归档会变化，需同步更新相应文档记录）。
- G6-R 收尾（未升级 fp.16，版本仍 `0.3.0-fp.15`）：仅修改 dev-only `scripts/install-audit.mjs`（补全 29 个运行时必需文件 + `NOT_FILES` + 技能分类目录 `SKILLS_DIR_COUNT`）、`test/p18-g6-install-audit.test.mjs`（+4 例，至 8 例）、文档/验收记录；**插件运行期代码与 fp.15 归档未变**（`pack-release --check` 应继续匹配归档，12 个归档哈希不变）。版本升级/回滚规则见 `docs/DEVICE-BASELINE.md`；G6-R 记录见 `docs/TASK-G6R-INSTALL-AUDIT-FIX.md`、`docs/CUMULATIVE-REVIEW-G6R.md`。
