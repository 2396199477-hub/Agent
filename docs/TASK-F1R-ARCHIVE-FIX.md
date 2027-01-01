# 任务 F1-R 文档 · 发布归档不可变性修复（独立复现 → 修复 → 回归）

- 日期：2026-12-31；性质：工程维护批次 F 的修复轮（**未升级 fp.13 / fp.14**；版本仍 `0.3.0-fp.13`，fp.13 zip 与 `release/SHA256SUMS` 未变）
- 涉及：`scripts/pack-release.mjs`（重写参数解析与正式发布写入路径）、`scripts/acceptance.mjs`（未改，仍用 `--check` 与前后快照）、`scripts/acceptance-lib.mjs`（`validateStep("pack")` 规则保持不变）、`test/p11-fix-regression.test.mjs`（新增 F1-R 回归 4 例）

## 1. 先复现（在独立临时仓库副本，修复前代码）

用 `%TEMP%` 下的临时仓库副本执行（源脚本 = 当时仓库内的 `pack-release.mjs`）：

| # | 命令 | 修复前实际结果（复现记录） |
|---|---|---|
| R1 | `node pack-release.mjs --official --out <tmp>\scratch.zip` | **exit 0**；输出 `result : scratch build written outside…`；scratch.zip 被创建、正式 zip 未创建 → `--official` 与 `--out` 冲突被静默当作 scratch，未拒绝 |
| R2 | `node pack-release.mjs --out --official`（`--out` 缺值） | **exit 0**；输出 `packed : release/...zip`、`sums : release/SHA256SUMS updated`；正式归档被创建 → 缺值参数被忽略并执行了正式发布 |
| R3 | `node pack-release.mjs --bogus-flag --check` | **exit 0**；未知参数被忽略，按验证构建执行 |
| R4 | `node pack-release.mjs --out <tmp>\repo\RELEASE\leak.zip`（Windows 大小写变体指向 release 目录） | **exit 0**；`result : scratch build written…`；`RELEASE\leak.zip` **真实写入** release 目录 → Windows 大小写路径绕过保护 |
| R5 | 并发 3 个 `pack-release.mjs --official`（新临时仓库） | 三个进程 **全部 exit 0**（各输出 `sums : release/SHA256SUMS updated`）→ `existsSync` + `writeFileSync` 非排他，存在覆盖竞态 |

结论：复现成立。根因是（a）参数用 `includes/indexOf` 松散解析、模式判定按 `if(out) … if(official) …` 顺序优先级而非互斥校验、`--out` 缺值视为空串；（b）`--out` 的 release 目录判断用大小写敏感的 `startsWith`，未做 Windows 归一化/真实路径；（c）`--official` 用 `existsSync` 预检 + `writeFileSync` 覆盖写，既非排他创建也不是原子更新 SHA256SUMS。

## 2. 修复内容

### 2.1 严格参数解析（在任何文件写入前完成）
- 允许的旗标仅：`--official`、`--check`、`--json`、`--out <path>`。其他任何参数（位置参数、`--force`、`--total` 类）→ **exit 2**，不创建/修改任何文件。
- 重复旗标（`--official --official`、`--check --check`、`--out a --out b`）→ exit 2。
- `--out` 缺失值/空值/下一个 token 以 `-` 开头（含 `--out --official`）→ exit 2，不执行正式发布。
- **模式互斥**：`--official`、`--check`、`--out` 三者任意共存（`--official --check`、`--official --out x`、`--check --out x`）→ exit 2「conflicting modes」，即使组合里带 `--json` 也一样；解析在任何 `fs` 写入（含 `mkdirSync`）之前完成。`--json` 仅改变输出格式（错误时输出 `{ok:false,mode:"invalid-args",error}`）。
- 默认（无模式旗标）与显式 `--check` 等价：验证构建。

### 2.2 正式发布：排他创建 + 原子 SHA256SUMS + 失败回滚
- 预检 `existsSync(zipPath)` 提供快速拒绝（exit 3）；真正创建用 **`fs.openSync(zipPath, "wx")` 排他创建**——即使预检被并发越过，OS 也只允许一个创建者，其余得到 `EEXIST` → exit 3，**绝不覆盖既有归档**。
- 写入 zip 后 `fs.fsyncSync`；若写入过程中失败，仅删除“本次已创建”的文件（`created` 标志），不会误删已存在归档。
- `release/SHA256SUMS`：先 `existsSync` 检查同名行+zip 缺失的不一致状态（exit 3）；成功写完 zip 后把新行写入同目录独占临时文件 `.SHA256SUMS.<pid>.<ms>.tmp`（`wx`）、fsync、`renameSync` 原子替换。
- 若 SHA256SUMS 原子替换失败：删除临时文件，并删除本次新建的 zip（回滚），exit 5，原有 ZIP 与 SHA256SUMS 不变。
- 其余写入异常（如权限）→ exit 5，错误提示。

### 2.3 临时输出 `--out` 的路径安全（Windows 大小写 / 归一化 / 链接）
- 新增 `canonicalish(p)`：`path.resolve` → 对尚不存在的尾部逐级上溯到最近存在祖先，取 `fs.realpathSync.native`（解析 junction/symlink、8.3 短路径）→ 拼回尾部。
- `isInsideDir(child, dir)`：两侧 `canonicalish`；Windows 下转小写后 `path.relative`，相对路径为空或非 `..` 开头且非绝对路径即“在内部”。
- `--out` 目标解析后若位于 `release/` 内（含 `RELEASE`/`ReLeAsE` 大小写变体、`sub/..` 穿越、`.`、符号链接/junction 指向）→ **exit 2**，在 `mkdirSync`/写入前拒绝。
- `--out` 普通路径：`mkdirSync(dirname, {recursive})` + `writeFileSync` 包 try/catch；失败 → exit 5（不再抛未捕获异常）。

## 3. 修复后的独立临时仓库回归测试（`test/p11-fix-regression.test.mjs`，4 例）
1. **冲突/未知/畸形参数在写入前失败**：16 组参数（`--official --out`、`--out --official`、`--official --check`、`--out … --check`、`--official --out` 缺值、`--out --official`、重复 `--official/--check/--out`、`--out` 指向 release/、`--bogus`、`--force`、位置参数、`--official --json --out`）在全新临时仓库副本上全部 exit 2；每组后 `release/` 目录快照不变、scratch 未创建。
2. **并发排他创建**：4 个 `--official` 进程同时启动 → 退出码排序为 `[0,3,3,3]`；`release/` 仅含 `SHA256SUMS` 与 zip；zip 头 `PK\x03\x04` 合法；SHA256SUMS 恰有 1 行且哈希等于实际 zip 的 sha256；无临时文件残留。
3. **Windows 大小写/穿越与失败后字节不变**：先成功 `--official`；随后 `--out release/sub/../x.zip`、`--out release/./x2.zip`、Windows 下 `--out RELEASE\leak.zip`、`ReLeAsE\sub\..\leak2.zip` 全部 exit 2；每步后 release 目录快照（全部文件名→SHA-256）一致；再次 `--official` exit 3 后仍一致；`--check` exit 0。
4. **真实仓库只读尝试**：`--official`（已有归档）→ exit 3；`--official --out release/nope.zip`、`--check --out …`、`--out release/nope.zip`、`--out --official`、`--bogus` → exit 2；每次后真实 `release/` 目录（10 个历史 zip + `SHA256SUMS`）逐文件 SHA-256 与快照完全一致；`nope.zip` 不存在；`--check` 仍 exit 0。

首轮实现曾因测试断言/路径假设出现 4 个失败（`FAIL:` 输出前缀未被正则接受、Windows 下 `repo\RELEASE` 实际等于已存在的 `release` 目录导致断言写错、零测试场景由 node:test 计为 1 个通过条目——见 F2-R 文档、`test-baseline` 的 `--total` 行为变化），已分别修正测试断言与实现后全绿（最终 147/147）。

## 4. 已验证 / 未验证 / 遗留
- **已验证**：p11 的 F1-R 4 例通过（含并发、16 组异常参数、Windows 大小写、真实仓库只读尝试）；复现表中 R1~R5 的行为在修复后已被负例覆盖；真实仓库 10 个历史 zip 与 `SHA256SUMS` 在所有尝试前后 SHA-256 不变（见 `CUMULATIVE-REVIEW-F-R.md` 哈希表）；`--check` 仍 exit 0，verify/selftest/smoke/release-audit 通过。
- **未验证**：跨进程文件系统级掉电/crash 一致性（仅做 fsync + 原子 rename 的常规保证）；网络共享盘/NTFS junction 指向 release 的极端场景未逐一构造（realpath 逻辑已覆盖，但只实测了大小写与 `..` 穿越）；真实仓库的 `--official` 新版本发布未执行（不升 fp.14）。
- **遗留**：`--out` 允许覆盖“非 release 目录内”的已有文件（scratch 语义，有意）；若需防止误覆盖任意用户文件，应自行选择新的临时路径。
