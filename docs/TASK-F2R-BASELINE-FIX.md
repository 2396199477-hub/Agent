# 任务 F2-R 文档 · 测试基线更新可信度修复（独立复现 → 修复 → 回归）

- 日期：2026-12-31；性质：工程维护批次 F 的修复轮（**未升级 fp.13 / fp.14**）
- 涉及：`scripts/test-baseline.mjs`（重写）、`test/p10-integrity.test.mjs`（更新 helper 断言，避免套内递归调用全量测试）、`test/p11-fix-regression.test.mjs`（新增 F2-R 回归 4 例）、`test/test-baseline.json`（真实绿跑更新 139→147）

## 1. 先复现（最小临时插件树，修复前代码）

在 `%TEMP%` 建立最小插件树（`scripts/test-baseline.mjs` + `scripts/acceptance-lib.mjs` + `test/a.test.mjs` + `test/test-baseline.json`，`totalTests=2`）后执行：

| # | 场景 | 修复前实际结果（复现记录） |
|---|---|---|
| R1 | 测试套件**故意失败**（`assert.equal(1,2)`），旧基线 `totalTests=2`，执行 `node scripts/test-baseline.mjs --reason "failing suite"` | **exit 0**；输出 `updated · totalTests 2 → 1`；基线文件被改写（`totalTests=1`），失败测试被接受 |
| R2 | 同一失败套件执行 `node scripts/test-baseline.mjs --total 99 --reason "manual total"` | **exit 0**；`totalTests 2 → 99`；`--total` 直接绕过真实测试 |
| R3 | 套件仅含 `test('skipped', {skip:true})`，旧基线 2，执行 `--reason "skip suite"` | **exit 0**；`updated · totalTests 2 → 1`；跳过测试被接受 |
| R4（代码审查） | 写入方式 | `fs.writeFileSync(FILE, …)` 直接覆盖原文件，非临时文件+原子替换；测试退出码/汇总失败状态从未参与判定 |

结论：复现成立。根因是脚本只解析 `node:test` 的 `tests` 数字，不校验退出码与 pass/fail/skipped/cancelled/todo/executed，且允许 `--total` 跳过测试运行。

## 2. 修复内容（`scripts/test-baseline.mjs` 重写）

1. **取消手动数量**：`--total`（含 `--total=5`）→ **exit 2**「`--total is not supported: the baseline total must come from a real, fully passing test run`」，不运行、不写文件。未知参数同样 exit 2；`--reason` 缺值/重复 → exit 2。
2. **必须真实运行全套测试**：`spawnSync(process.execPath, ["--test", ...test/*.test.mjs], {cwd: PLUGIN_DIR, timeout:180000})`；清掉 `NODE_TEST_CONTEXT`（嵌套在测试运行器内调用时仍以顶层进程运行，输出正常汇总）。运行器错误/超时（`run.error`）→ exit 4。
3. **全绿严格判定**（复用 `acceptance-lib.validateStep("tests", exit, output)`，并再断言一次）：`exit === 0`、汇总可解析、`tests > 0`、`fail === 0`、`skipped === 0`、`cancelled === 0`、`todo === 0`、`pass === tests`、`executed === pass`；任一不满足 → **exit 4**，不进入写入路径，原基线字节不变。
4. **零测试守卫**：`test/*.test.mjs` 为空 → exit 4；任一测试文件不包含任何 `test(`/`it(` 声明（空/注释文件会被 node:test 计为 1 个平凡通过条目）→ exit 4「zero-test guard」，不写基线。
5. **已有基线不可读**：`test/test-baseline.json` 存在但解析失败 → exit 2「refusing to overwrite」，不覆盖损坏文件。
6. **变更需原因**：文件清单或总数有变化且无 `--reason` → **exit 3**，原文件不变；无变化 → exit 0 `unchanged`（不写）；`--dry-run` 只打印 `would change/would update`，不写。
7. **原子替换**：新内容序列化后写入同目录独占临时文件 `.test-baseline.<pid>.<ms>.tmp`（`fs.openSync(tmp,"wx")`）→ `fs.writeFileSync` → `fs.fsyncSync` → 关闭 → 读回 `JSON.parse` 校验 `totalTests`/`testFiles` → `fs.renameSync(tmp, FILE)` 原子替换。任何步骤抛错（如 Windows 下目标只读 `EPERM`、磁盘/权限）→ exit 5，删除临时文件，**原基线保持逐字节不变**。
8. **输出**：成功/信息走 stdout，失败信息走 stderr；`--json` 输出机器可读对象。exit 码：0 成功/未变；2 用法/基线不可读；3 变更无原因；4 测试非全绿/不可解析/零测试/运行器失败；5 原子写失败。

## 3. 回归测试（`test/p11-fix-regression.test.mjs`，F2-R 4 例 + p10 更新）

- **F2-R 场景矩阵**（最小临时插件树，基线 `totalTests=2`）：`failing`、`skipped`、`todo`、缺失依赖（`import 'node:definitely-missing-module…'`）、语法错误、零测试（仅注释文件）、无测试文件（删除 `a.test.mjs`）→ 全部 **exit 4**、错误信息匹配、**基线文件字节逐一比对不变**、无临时文件残留。
- **手动 `--total` 拒绝**：失败套件 + `--total 99`、`--total 99 --reason bypass`、`--reason x --total=5` → 全部 **exit 2**、匹配 `--total is not supported|unknown argument`、基线字节不变。
- **缺原因拒绝 + dry-run + 正常更新**：2 个通过测试的新插件（旧基线 1）：无 `--reason` → exit 3、字节不变；`--dry-run --reason` → exit 0 `would change`、字节不变、无残留；`--reason "add test b (F2-R normal update check)"` → exit 0 `updated · totalTests 1 → 2`，输出 `fail=0 skipped=0 cancelled=0 todo=0 tests=2 pass=2 executed=2`，新基线 `totalTests=2`、`changeLog` 追加 `totalBefore:1,totalAfter:2,reason:…`、无 `.test-baseline.*.tmp` 残留；随后无参数再运行 → exit 0 `unchanged`。
- **原子写失败**（Windows 只读目标）：根基线 `chmod 0o444` 后执行带 `--reason` 的真实更新（2 通过测试）→ **exit 5**（`EPERM`）、原基线字节不变、临时文件已清理（继续使用后恢复权限并删除临时目录）。
- **p10 原有 helper 测试更新**：不再用 `--total` 构造场景（该参数现按设计被拒）；断言 `--total` → exit 2、未知参数 → exit 2、脚本源码包含 `validateStep("tests"` / 清除 `NODE_TEST_CONTEXT` / `openSync(tmp,"wx")`+`renameSync(tmp, FILE)`；**不在测试内部调用脚本跑真实全量套件**（会递归），真实 dry-run/更新路径改由 p11 的最小临时插件验证。
- **真实仓库基线更新（正常流程）**：新增 p11 后运行 `node scripts/test-baseline.mjs --reason "F1-R/F2-R: add p11-fix-regression.test.mjs (8 …); 139 -> 147"` → exit 0；`totalTests 139 → 147`、19 个文件、changeLog 3 条、checks `fail=0 skipped=0 cancelled=0 todo=0 tests=147 pass=147 executed=147`、无临时文件残留；该次输出证明工具能在真实绿跑后成功更新。

## 4. 已验证 / 未验证 / 遗留
- **已验证**：上述全部负例与正常流程（p11 4 例全部通过；真实全量 147/147、基线 147 匹配，acceptance `test-baseline` 步骤通过）。
- **未验证**：POSIX 下的只读目录写失败分支（当前环境为 Windows，只验证了 Windows 只读目标 → `EPERM` 路径；POSIX 逻辑由同一 try/catch 覆盖但未实测）；磁盘写满/断电级原子性（仅 fsync + rename 常规语义）；从损坏的旧基线恢复（当前按设计拒绝并退出 2，需要人工修复或删除基线文件）。
- **遗留**：正常“先加测试再更新基线”的流程依赖冻结基线——新增测试文件在基线更新前会使 `p10` 的文件基线断言与 acceptance 失败，因此需由维护者先手动把新文件名（或临时旧总数）写入 `test-baseline.json`，再运行 `test-baseline.mjs --reason` 让真实绿跑写入精确总数；这是“先有鸡还是先有蛋”的已知操作顺序，已在 `TASK-F2-TEST-INTEGRITY.md` 与本文件说明。
