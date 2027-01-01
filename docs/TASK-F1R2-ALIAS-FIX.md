# 任务 F1-R 补充收尾 · `--out` 硬链接别名归档保护修复

- 日期：2026-12-31；性质：工程维护批次 F 修复轮的补充收尾（**未升级 fp.13 / fp.14**；插件运行期代码与默认设置未改）
- 独立审查复验背景：原 BUG-01（`pack-release` 组合参数冲突）与 BUG-02（失败测试污染基线）已确认修复；acceptance 9/9、tests 147/147、privacy-audit PASS；全量汇总 33 份来源文件的内容/大小/摘要一致。审查同时发现本缺陷。
- 涉及：`dsh-iron-purge-fish-pocket/scripts/pack-release.mjs`（仅 `--out` 临时输出分支）、新增 `test/p12-alias-guard.test.mjs`（5 例）、`test/test-baseline.json`（正式流程登记 147→152）。

## 1. 先复现（修复前代码，独立临时仓库）

在 `%TEMP%` 的临时仓库副本中：`--official` 创建归档后，向副本的 `README.md` 追加一行（使候选与正式归档不同），在 release 目录之外创建指向 `release/<zip>` 的**硬链接** `alias-to-release.zip`，再执行 `node scripts/pack-release.mjs --out <alias>`：

| 项 | 复现值 |
|---|---|
| 命令退出码 | **0**（输出 `result : scratch build written outside the release archive (release/ and SHA256SUMS untouched)`） |
| 受保护归档 before | `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`（308,543 字节） |
| 受保护归档 after | **`bfc295b6999ce5b75cccfb8c1f419a6f7498e397c22a4cee22de14080c97ec64`（308,564 字节）** |
| 结论 | **历史归档被硬链接别名经 `--out` 覆盖，内容与哈希已改变**（`PROTECTED ARCHIVE CHANGED=True`） |

同轮还复现了“已存在输出被静默覆盖”：向已有文件（内容 `SENTINEL-DO-NOT-OVERWRITE`）执行 `--out` → exit 0，文件头变为 `80,75,3,4`（PK zip 头），哨兵内容被替换。

根因：`--out` 仅用 `canonicalish()` + `isInsideDir()` 做路径名/realpath 判断；**硬链接不是符号链接，realpath 仍返回别名路径**，于是判定为“在 release 之外”；随后 `fs.writeFileSync(outPath, zipBuf)` 跟随该目录项写入同一底层文件，改写受保护归档（同理可指向 `release/SHA256SUMS` 等）。对已存在输出文件也没有拒绝逻辑。

## 2. 修复（`pack-release.mjs` 的 `--out` 分支）

保持三种模式与全部参数规则不变，只加固临时输出分支：

1. **拒绝任何已存在的目标**：在 `isInsideDir(outPath, releaseDir)` 检查之后，对 `outPath` 做 `fs.lstatSync`（不跟随符号链接）：只要存在——普通文件、目录、硬链接别名、符号链接（含悬空链接）——立即 **exit 3**，消息：`refusing to overwrite existing scratch output: <rel> — choose a new path (an existing file may be a hard link or symlink to a protected release archive / SHA256SUMS)`。发生在任何 `mkdir`/打开/写入之前。
2. **独占创建**：通过检查后使用 `fs.openSync(outPath, "wx")` 创建（O_CREAT|O_EXCL：任何已存在目录项——包括检查与创建之间出现的竞态、悬空符号链接、硬链接——都会失败）。若因 `EEXIST` 失败 → exit 3（同一消息）；其他打开/写入错误 → 若本次已创建则删除该文件（不触碰既有文件）→ **exit 5**。
3. 写入后 `fs.fsyncSync` 并关闭；父目录创建失败 → exit 5（`cannot create scratch output directory: …`）；检查路径失败（非 ENOENT）→ exit 5。
4. 未新增任何命令行开关（不提供 `--force` 覆盖选项）；未改 `--official` / `--check` 行为；未改插件运行期文件、默认设置或版本号（仍 `0.3.0-fp.13`）。

## 3. 回归测试（`test/p12-alias-guard.test.mjs`，5 例）

1. **已存在目标与硬链接别名（临时仓库副本，漂移树）**：
   - 已存在普通文件 → exit 3、`SENTINEL-EXISTING-FILE` 字节不变；已存在目录 → exit 3、仍为目录；
   - 硬链接 `alias-to-archive.zip` → `release/<zip>`：漂移后的候选（sha 不同于归档）经 `--out alias` **exit 3**、消息匹配 `refusing to overwrite existing scratch output` 与 `hard link or symlink to a protected release archive`；别名与受保护归档 SHA-256 保持 before 值；
   - 硬链接 `alias-to-sums.bin` → `release/SHA256SUMS`：**exit 3**，SHA256SUMS 哈希不变；
   - 文件符号链接（若系统/账户允许创建）→ exit 3；
   - 所有尝试后 `release/` 目录快照（文件名→SHA-256）与基线完全一致。
2. **目录 junction/符号链接指向 release/**：创建 `release-dir-alias` → `release/`，`--out release-dir-alias/new-scratch.zip` → **exit 2**（`refusing to write a scratch build into release/`），release 内无新文件、快照不变；系统不支持创建 junction 时该例 `t.skip`（本机 Windows 支持，实际运行通过）。
3. **全新 `--out` 独占成功 + 重复被拒**：新路径 → exit 0，打印的 `sha256` 等于文件实际哈希、等于同树归档哈希；release 快照不变；对同一路径再次 `--out` → **exit 3**，首次 scratch 字节完全保留，release 不变。
4. **异常输出路径**：父路径是普通文件（`blocker-file/child.zip`）→ **exit 5**，`blocker-file` 内容 `BLOCK-CONTENT` 不变、无部分文件、release 不变；Windows 下非法文件名（`bad<name>.zip`）→ exit 5、无残留、release 不变。
5. **真实仓库同卷硬链接**：在仓库同盘（`E:`）临时目录创建指向真实 `release/…fp.13.zip` 与 `release/SHA256SUMS` 的硬链接；`--out` 两者分别 **exit 3**；运行前后真实 `release/` 全部 10 个历史 ZIP + `SHA256SUMS` 逐文件 SHA-256 完全一致；临时别名目录在 `finally` 中删除。

**首轮结果**：`node --test test/*.test.mjs` → **152/152 通过、0 skipped**（新增 p12 5 例 + 既有 147 例全部通过）；`syntax-check` 56/56 文件。修复后对修复前复现脚本在临时仓库复测：硬链接别名 `--out` → **exit 3**，受保护归档保持 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`。

## 4. 正式基线更新流程登记新增测试

1. 将新测试文件名加入 `test/test-baseline.json` 的 `testFiles` 清单（不改 `totalTests`；这是新文件能被 `test-baseline` 的基线一致性检查接受、从而让真实全量测试达到全绿的前置步骤）。
2. 运行正式工具（真实全量绿跑，不使用 `--total`）：
   `node scripts/test-baseline.mjs --reason "F1-R supplement: add p12-alias-guard.test.mjs (5 regression cases: existing outputs/hard-link aliases, junction alias, exclusive fresh scratch + repeat refusal, abnormal output paths, real-repo same-volume hard links); 147 -> 152"`
   输出：`test-baseline: updated · totalTests 147 → 152 · files 20 → 20`，`checks: fail=0 skipped=0 cancelled=0 todo=0 tests=152 pass=152 executed=152`；退出码 0；无 `.tmp` 残留。结果：`totalTests=152`、`testFiles` 20 项、`changeLog` 4 条（最后一条即上述原因）。

## 5. 已验证 / 未验证 / 遗留

- **已验证（实际运行）**：缺陷修复前复现（硬链接别名使归档由 `110833…` 变为 `bfc295…`；已有输出被覆盖）；修复后 p12 5 例全部通过（其中真实仓库同卷硬链接被拒且 10 个历史 ZIP + SHA256SUMS 逐文件哈希不变）；全量 tests 152/152、0 skipped；基线 152 与实测一致（acceptance `testSummary.baselineMatch=true`）；syntax 56/56；`pack-release --check` 仍匹配不可变归档；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS；acceptance 9/9；version 仍 `0.3.0-fp.13`，fp.13 zip 与 SHA256SUMS 哈希不变（详见 `CUMULATIVE-REVIEW-F-R.md` 第 8 节）。
- **未验证**：其他形式的文件系统别名/重定向——例如 NTFS 重解析点之外的第三方过滤器驱动、云盘占位文件、网络共享路径、不同卷/ReFS 上的硬链接语义（硬链接本身不支持跨卷；本轮验证了 C: 临时仓库与本机 E: 真实仓库两类同卷 NTFS 硬链接、文件符号链接（若可创建）、目录 junction）；POSIX 权限/只读目录写失败路径；掉电/crash 级一致性；模拟“检查 `lstat` 与独占创建之间被外部替换”的极端竞态（逻辑由 `wx` 覆盖，但未构造真实竞态）；真实仓库新版本 `--official` 发布未执行；真机逐项回填与模型 A/B 未做。
- **遗留**：`--out` 不提供覆盖已存在文件的选项（按本轮要求默认即唯一行为，拒绝覆盖）；`--official` 与 `--out` 的参数互斥等上一轮行为保持不变。
