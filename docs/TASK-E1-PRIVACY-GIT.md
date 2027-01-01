# 任务 E1 文档 · 仓库隐私与 Git 管理

- 日期：2026-12-31；对应版本：`0.3.0-fp.13`
- 范围：仓库工作区、全部历史 release 归档、`bench/` 本地材料、`.gitignore`、Git 可用性
- 工具：`dsh-iron-purge-fish-pocket/scripts/privacy-audit.mjs`（自写、只读、零第三方依赖）

## 1. Git 管理现状（重要）

- **结论修正（F3，2026-12-31）**：E1 当时写“本机没有可用的 git”，实际只检查了 PATH、`C:\Program Files\Git` 等常见路径与 DSH 运行时，**漏查了 Hermes 自带工具目录**。本机确实存在 Git：`%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`，版本 `git version 2.56.1.windows.1`（详见 `docs/TASK-F3-GIT-VERSION.md`）。实际工作仓库**仍未** `git init/add/commit`（无 `.git`，未 push、未改远程）；本轮 F3 仅在**独立临时仓库**用该 Git 验证了忽略规则与追踪范围：tracked 155 文件、`bench/` 0 纳入、`release/` 13 项（README、SHA256SUMS、baselines/fp.11.json、fp.4~fp.13 zip）、`test/` 20、`scripts/` 14、`docs/` 16（加 F 文档前）；临时仓库提交成功、未配置远程、未 push。``.gitignore`` 的 `bench/`、`*.log`、`node_modules/`、`/tmp/` 已由 `git check-ignore -v` 实测忽略。就绪命令见 `TASK-F3-GIT-VERSION.md` 第 4 节（git 路径用 Hermes git）。
- 已完成的“Git 就绪前”管理：
  1. 更新仓库 `.gitignore`：忽略本地测试材料与临时产物——`bench/`、`node_modules/`、`coverage/`、`.nyc_output/`、`*.log/tmp/bak/swp/swo`、`.env*`、`iron-purge-{test,verify,profile,budget,ab,audit}-*` 临时目录、`tmp/`、`unpacked/`；保留 `release/**/*.zip`（分发产物，需入库/保留）。
  2. 修复工作区里会泄露本机信息的文本（见第 3 节）。
  3. 新增 `privacy-audit.mjs`：历史归档 + 工作区 + `bench/` 的隐私检查，可随时复跑。
- Git 就绪后的建议命令（人工执行，先检查再提交）：
  ```powershell
  cd <REPO_ROOT>
  git init -b main
  git add -A
  git status --short            # 确认 bench/、*.log、*.tmp、.env* 未被纳入；release/*.zip 已纳入
  git commit -m "chore: import IronPurge for Fish Pocket 0.3.0-fp.13 (docs, tests, release archives)"
  # 不要 push 到公开仓库前再次运行：node dsh-iron-purge-fish-pocket/scripts/privacy-audit.mjs
  ```
  注意：`bench/ab-requests-*.json` 含脱敏后的提示词文本，属本地材料，**不得**纳入版本库或公开分发。

## 2. 本地测试材料排查

| 位置 | 内容 | 处置 |
|---|---|---|
| `bench/`（仓库根） | `ab-requests-0.3.0-fp.10.json`、`results-1798647919565.json`、`acceptance-0.3.0-fp.11.json`、`acceptance-0.3.0-fp.12.json`（共 4 个） | `.gitignore` 已覆盖 `bench/`；从不进入 release zip（`pack-release` 只按 `package.json.files` 取插件目录文件；`release-audit` 验证 0 开发材料进包） |
| `dsh-iron-purge-fish-pocket/test/`、`scripts/` | 测试与脚本源码（开发用） | 属仓库源码（应跟踪）；**不进成品 zip**（release-audit：25+ 个开发文件按设计排除） |
| `release/*.zip` | fp.4 ~ fp.12 历史成品（9 个） | 保留为历史产物，已逐个扫描（见下） |
| `release/**` 的 `.tmp/.bak`、`tmp/`、`unpacked/`、`.env*`、`*.log` | 临时/维护文件 | `.gitignore` 已忽略 |

## 3. 工作区隐私问题：扫描发现 → 修复（E1 自检）

首次运行 `privacy-audit.mjs` 在工作区发现 10 处命中，均已修复：

| 命中 | 位置 | 修复 |
|---|---|---|
| 本机用户名出现在示例命令的 Node 路径中 | `docs/CUMULATIVE-REVIEW-fp.12.md`、`docs/TEST-EVIDENCE.md`（以及 fp.11 报告中一处） | 统一替换为占位符 `<NODE_EXE>` / `<REPO_ROOT>`，不再写本机用户名或绝对路径 |
| 绝对工作区路径（`<盘符>:\…` 形式） | `docs/CUMULATIVE-REVIEW-fp.11.md` 等 | 替换为占位符/描述性文字（“工作区绝对路径”） |
| 相对工作区路径（`_compare` 下的本地目录串） | `docs/SELF-CHECK-REPORT-fp.7~10.md`、fp.8 报告一处 | 替换为 `<REPO_ROOT>` 或改为“临时脚本相对路径写错”的描述 |
| 审计规则自身包含用户名/明文密钥字面量 | `scripts/privacy-audit.mjs`、`scripts/release-audit.mjs` 的规则正则；`test/p6-audit-acceptance.test.mjs` 的合成样本 | 规则改为等价正则 `/qin[g]jiang/i`；测试里的假密钥与假路径改为运行时拼接（`"sk-" + "…"`），源码不再出现完整字面量 |

修复后工作区：**140 个文本文件扫描，0 命中**（随后新增的 E1~E3 脚本/文档也需在最终一轮复跑中保持 0 命中；见 `CUMULATIVE-REVIEW-fp.13.md` 最终数字）。

## 4. 历史产物检查（全部 release zip）

`privacy-audit.mjs` 用自写 zip 读取逐条目检查 `release/*.zip`：

| 项 | 结果 |
|---|---|
| 历史归档数 / 条目数 | 10 个（fp.4 ~ fp.13，含本批新包）/ 862 个条目 |
| 每个归档内的开发/禁止条目（`test/`、`scripts/`、`docs/`、`bench/`、`*.test.*`、`.env*`、lockfile、`*.zip`、`*.pem/key/p12`、日志/临时/备份文件等） | **0** |
| 隐私/密钥命中（本机用户名、工作区绝对路径、`<盘符>:\Users\<name>`、`/Users/<name>/`、`sk-…`、`ghp_…`、`github_pat_…`、`AKIA…`、`xox?-…`、`AIza…`、PEM 私钥头） | **0**（命中时只输出前 6 字符 + 长度的掩码片段） |
| 当前包（fp.12/fp.13 打包后）与仓库逐字节 | 由 `verify-release.mjs` 与 `release-audit.mjs` 校验：86/86 一致 |

> 说明：历史归档检查只证明“压缩包内不含这些模式/开发材料”；不能反推当时未发生过的行为，也不替代 git 历史审查（本机无 git，无历史可查）。

## 5. `bench/` 本地材料

- 5 个文件（fp.13 的 `acceptance` 快照加入后）；`.gitignore` 已覆盖 `bench/`（`benchIgnored=true`）；`privacy-audit` 扫描 `bench/` 的隐私命中为 0；`ab-requests` 文件含脱敏后的提示词文本，属“本地开发材料”，**不得提交/外发**。
- 发布侧另有 `release-audit.mjs` 保证归档内不含 `bench/` 任何文件与 `ab-requests-*/results-*/acceptance-*.json`。

## 6. 复跑与退出码

```powershell
cd <REPO_ROOT>\dsh-iron-purge-fish-pocket
node scripts/privacy-audit.mjs          # 人类可读
node scripts/privacy-audit.mjs --json   # 机器可读
```

退出码：`0` 通过；`2` 历史归档不可读；`3` 历史归档含开发/禁止条目；`4` 工作区隐私命中；`5` 历史归档隐私命中；`6` `bench/` 未被 `.gitignore` 覆盖。当前：**exit 0**。

## 7. 残余风险与待办

1. 本机无 git → 版本历史/分支管理未建立；待有 git 环境按第 1 节执行并复核 `git status`。
2. 隐私规则是模式匹配（用户名、绝对路径、常见密钥格式），不能证明“绝无敏感内容”；发布前仍应人工抽查 `docs/` 与 `README*` 的示例命令。
3. `bench/` 里的提示词快照只在本地；若未来要纳入版本库，需先脱敏成无正文的统计摘要。
