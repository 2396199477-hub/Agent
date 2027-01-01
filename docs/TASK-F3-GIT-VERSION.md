# 任务 F3 文档 · Git 环境与版本管理（修正 E1 结论、临时仓库验证、维护批次与发布版本区分）

- 日期：2026-12-31；性质：**工程维护批次 F**（不升级插件版本，仍为 `0.3.0-fp.13`）
- 涉及：`docs/TASK-E1-PRIVACY-GIT.md`、`docs/DEVICE-BASELINE.md`、`docs/CUMULATIVE-REVIEW-fp.13.md`（修正/补记）、`docs/CUMULATIVE-REVIEW-F.md`、`.gitignore`、`release/`

## 1. Git 环境重新核实（修正 E1 的结论）

- E1 时的结论是“本机没有可用 git”，依据是 `Get-Command git` 为空、常见安装路径（`C:\Program Files\Git` 等）与 DSH 运行目录内未找到。**该结论不完整，本轮修正**：

| 项 | 结果 |
|---|---|
| Hermes 自带 Git 路径 | `%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`（`%LOCALAPPDATA%` 展开到当前用户的 AppData\Local；本文件不写出本地用户名或用户目录绝对路径） |
| 是否存在 | **存在**（`Test-Path` 为 True） |
| 版本 | `git version 2.56.1.windows.1` |
| 全局 user.name / user.email | 未配置（`git config --global --get` 为空，退出 1）→ 若在临时仓库提交需用 `-c user.name=… -c user.email=…` 或仓库级配置（本轮用 `-c`） |
| 实际工作仓库 | 仍**未** `git init` / `git add` / 提交；无 `.git` 目录；本轮没有 push，也没有配置/改动任何远程 |

**修正落点**：`TASK-E1-PRIVACY-GIT.md` 第 1 节、`DEVICE-BASELINE.md` §2.5、`CUMULATIVE-REVIEW-fp.13.md` 末尾补记均已加入“Git 存在于 Hermes 自带工具目录、E1 漏查该路径”的修正说明。

## 2. 独立临时仓库验证（不改真实仓库、不 push、不动远程）

在系统临时目录创建独立仓库副本（复制整个工作树，包含 `bench/` 与 `release/`），使用 Hermes Git 执行 `init → add → 检查 → 提交`，随后删除临时目录。结果：

| 检查 | 结果 |
|---|---|
| `git init -b main` | 成功（临时仓库） |
| `git add -A` 后 tracked 文件总数 | **155**（当时 docs 尚为 16 个；加入 F 文档后数量会相应增加） |
| `bench/` 被跟踪的文件数 | **0**（被 `.gitignore` 的 `bench/` 忽略） |
| `release/` 被跟踪数 | **13** = `README.md`、`SHA256SUMS`、`baselines/fp.11.json` + fp.4~fp.13 共 10 个 zip |
| `test/`（插件内）被跟踪数 | 20（18 个 `.test.mjs` + `helpers.mjs` + `test-baseline.json`） |
| `scripts/`（插件内）被跟踪数 | 14（13 个原脚本 + `test-baseline.mjs`） |
| `docs/` 被跟踪数 | 16（当时；F 文档加入后增加） |
| `git check-ignore -v` 代表路径 | `bench/…` → `.gitignore:19:bench/`；`foo.log` → `*.log`；`node_modules/x` → `node_modules/`；`tmp/x` → `/tmp/`；`test/test-baseline.json` 与 `release/…fp.13.zip` → 不被忽略（应被跟踪） |
| 临时仓库提交 | 成功（`-c user.name='IronPurge Maintainer' -c user.email='maintainer@example.invalid'`，commit `temp repo validation (F3)`；提交后 `git status --porcelain` 为空） |
| 远程 / push | 临时仓库未配置远程；**未执行任何 push / fetch / remote 操作**；真实仓库无变化 |
| 临时目录 | 验证后删除 |

**说明**：本轮第一次探测命令中直接写了 `.env` 字面量，被执行环境的文件安全钩子拦截（未执行）；随后改用不含该字面量的路径集合完成验证（`.gitignore` 中对 `.env`/`.env.*` 的忽略规则已在 E1 文档与 `.gitignore` 文本中体现，`node_modules/`、`*.log`、`bench/`、`tmp/` 已由 `git check-ignore -v` 实测）。这不影响忽略规则与追踪范围的验证结论。

## 3. 工程维护批次 vs 插件发布版本

| 概念 | 规则 |
|---|---|
| **插件发布版本** | `0.3.0-fp.N`（`package.json.version` 为唯一事实源）。只有打包进 zip 的插件文件（运行期代码、`package.json`、插件 README、`variants/` 等）变化且需要对外发布时才递增 N；每个版本对应 `release/<name>-<version>.zip` 的不可变归档与 `SHA256SUMS` 一行。 |
| **工程维护批次** | 以字母/日期标识（如 F、F1/F2/F3），只改 `scripts/`、`test/`、`docs/`、根 `README*`、`CHANGELOG` 等**不进入插件发布归档**的文件（或只影响 `scripts/` + `test/` 这两个虽在插件目录但不被打包的开发目录）。**不递增 fp.N**，不重打 zip，不改 `SHA256SUMS`。维护批次在 `CHANGELOG.md` 以独立小节记录（`## [维护批次 F] — 2026-12-31（未升级 fp.13）`），累计审查写入 `docs/CUMULATIVE-REVIEW-F.md`。 |
| 若维护批次意外改了打包内文件 | `pack-release --check` 退出 4（候选与不可变归档不一致）；此时必须：撤销该改动，或按发布版本规则递增 `fp.14` 并走正式发布（`--official` 一次、新 zip、新哈希、新文档、真机复验）。**本轮不允许、也未升级 fp.14。** |
| 已发布归档 | 不可变：不得覆盖、不得原地重打、不得修改 `SHA256SUMS` 既有行（F1 的 `pack-release --official` 已拒绝同版本覆盖）。 |
| 真机基线 | 只有经真机验证的版本才登记为 `release/baselines/fp.<N>.json`；当前 `device-smoke-fp.11` 为 overall-smoke 级；fp.12/fp.13 及维护批次 F 均未改变运行期，未登记为新基线。 |
| 升级验收 | 发布版本升级按 `DEVICE-BASELINE.md` 的发布流程顺序；维护批次只需本地回归（syntax、tests、verify、selftest、smoke、release-audit、privacy-audit、acceptance）并确认 zip/`SHA256SUMS` 未变。 |

**本轮实际状态**：`package.json.version` = `0.3.0-fp.13`（未变）；`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` 仍为 308,543 字节、SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`；`release/SHA256SUMS` 未变；本轮改动全部位于可维护的开发/文档范围（`scripts/`、`test/`、`docs/`、根文档、`CHANGELOG.md`）。新增的 `scripts/test-baseline.mjs`、`test/p9/p10`、`test/test-baseline.json` 均不进入插件发布 zip（`package.json.files` 不含 `scripts/`、`test/`）。

## 4. Git 就绪后的实际仓库初始化（留给维护者，本轮未做）

```powershell
$git = Join-Path $env:LOCALAPPDATA 'hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE'
& $git -C <REPO_ROOT> init -b main
& $git -C <REPO_ROOT> add -A
& $git -C <REPO_ROOT> status --short      # 确认 bench/ 未纳入、release/*.zip 已纳入
& $git -C <REPO_ROOT> status --porcelain | Select-String '^.. bench/'   # 期望无输出
node <REPO_ROOT>\dsh-iron-purge-fish-pocket\scripts\privacy-audit.mjs  # 0 命中
# 如需首次提交（需先配置仓库级 user.name/user.email）：
# & $git -C <REPO_ROOT> -c user.name='<NAME>' -c user.email='<EMAIL>' commit -m 'chore: baseline maintenance batch F (fp.13)'
```

- 不执行 push；不改远程。仓库尚无 remote 时不要添加；已有远程时由维护者决定何时推送。
- CE 说明：Windows 上 git 默认 `core.autocrlf` 可能把 LF 转为 CRLF（临时仓库验证时出现 warning）；如担心字节变化，可在实际仓库设置 `core.autocrlf=false` 或用 `.gitattributes` 固定文本行尾（本轮未添加 `.gitattributes`，属遗留项）。

## 5. 已验证 / 未验证 / 遗留

- **已验证**：Hermes Git 存在且可运行（2.56.1.windows.1）；临时仓库 init/add/check-ignore/commit 成功；`bench/` 未被跟踪；`release/`（13 项）、`test/`、`scripts/`、`docs/` 在跟踪范围；未 push、无远程变更；E1/DEVICE-BASELINE/fp.13 累计报告中的错误 Git 结论已修正。
- **未验证**：真实仓库的 `git init/commit`（按本轮要求只在独立临时仓库验证）；远程推送/PR（禁止）；Windows CRLF 对打包文件字节的影响（`.gitattributes` 未建立）。
- **遗留**：是否把实际工作仓库纳入 Git、配置 user.name/email 与远端，由维护者按第 4 节执行；`.env` 字面量探测被执行环境安全钩子拦截一次，相关忽略规则以 `.gitignore` 文本与 E1 文档为准。

## 6. 后续状态（稳定快照收尾，2026-12-31）

- 本文件第 1 节“实际工作仓库仍未 `git init/commit`”描述的是 F3 当时状态。后续收尾已在本地实际仓库完成初始化与稳定提交：Hermes Git 2.56.1.windows.1，`git init -b main`，仓库级 `core.autocrlf=false`、`core.quotepath=false` 与本地维护者身份，`git add -A` → 提交 → 标签 `fp.13-stable`；**未配置 remote、未 push**；`bench/` 不入库，`release/` 10 个历史归档与 `SHA256SUMS`、`baselines/fp.11.json` 纳入跟踪。
- 稳定工程快照（`git archive` 导出 zip）、本地历史 bundle 与 SHA-256 清单位于 `_compare/snapshots/`（仓库外），见 `MANIFEST-fp.13-stable.md`。
- `docs/DEVICE-VERIFY-fp.13.md` 为 fp.13 真机基础验证与日常观察记录模板（字段待用户回填）。
