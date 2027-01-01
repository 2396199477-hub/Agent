# 累计审查报告 · 修复轮 F-R（F1-R / F2-R / F3-R）— 独立复现两个缺陷后的修复与累计回归

- 日期：2026-12-31（Asia/Shanghai）
- 审查对象：`<REPO_ROOT>`（IronPurge for Fish Pocket 本地仓库副本）
- 版本：**仍为 `0.3.0-fp.13`（未升级 fp.14）**；`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` = 308,543 字节、SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`（与修复前一致）
- 累计进度：9 个发布批次 / 35 个发布任务 + 维护批次 F（3 任务）+ **修复轮 F-R**（F1-R、F2-R 两个修复任务 + F3-R 累计回归与独立复核）
- 审查环境：本机模拟宿主 + 静态检查 + 本机脚本（Node v24.22.3）；不联网、不调模型；实际仓库未 `git init/commit`，未 push、未改远程

---

## 0. 结论速览

| 项 | 状态 |
|---|---|
| **先复现** | 两个缺陷均已在**独立临时仓库/临时插件树**上以修复前代码实际复现（见第 1 节，非仅根据描述）：F1-R 五类（模式冲突不拒绝、`--out` 缺值触发正式发布、未知参数被忽略、Windows 大写 `RELEASE` 路径写入 release、并发 3×`--official` 全部 exit 0）；F2-R 三类（失败套件被接受并改写基线、`--total 99` 绕过真实测试、skip 套件被接受） |
| **F1-R 修复** | `pack-release.mjs` 严格参数解析（未知/重复/缺值/冲突 → exit 2，写入前失败；三模式互斥）；`--official` 改为 `fs.openSync(zipPath,"wx")` 排他创建 + `SHA256SUMS` 独占临时文件/fsync/rename 原子替换 + 失败回滚；`--out` 用 `canonicalish`（realpath/短路径解析）+ Windows 小写化的 `path.relative` 判断，大小写变体/`..` 穿越写入 release 被 exit 2 拒绝 |
| **F2-R 修复** | `test-baseline.mjs` 重写：必须真实运行全套测试；复用 `validateStep("tests")` 且要求 exit 0、可解析、tests>0、fail=0、skipped=0、cancelled=0、todo=0、pass=tests=executed；零测试守卫；`--total`（含 `=N`）直接 exit 2；缺 `--reason` 的变更 exit 3；原子写（独占临时文件→fsync→读回校验→rename），任何失败 exit 5；原基线在任何失败下逐字节不变 |
| **新增回归测试** | `test/p11-fix-regression.test.mjs` 8 例（F1-R 4 + F2-R 4）；`p10` 的 helper 用例按新契约更新断言；真实绿跑更新基线：139 → **147** 用例、**19** 个 `.test.mjs`、changeLog 3 条（无手工改总数） |
| **F3-R 累计回归** | syntax **55/55**；tests **147/147**（0 skipped）；`pack-release --check` 匹配不可变归档；verify PASS（86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS（0 命中）；**acceptance 9/9**（`testSummary` declared 147 / executed 147 / pass 147 / fail 0 / skipped 0 / baseline 147 / match true；`releaseIntegrity.unchanged=true`） |
| **历史归档不变** | 10 个历史 zip（fp.4~fp.13）逐一 SHA-256 与修复前已知值一致；`release/SHA256SUMS` 的 SHA-256 = `5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c`（与 F 批次验收时相同）；修复前后所有 ZIP 与 SHA256SUMS 字节不变 |
| 版本 | 未升级 fp.14；`package.json.version` = `0.3.0-fp.13`；F-R 仅改 `scripts/`、`test/`、`docs/`、根文档与 `CHANGELOG`（均不进发布 zip） |

---

## 1. 独立复现证据（修复前代码，实际执行）

### 1.1 F1-R（`pack-release.mjs`，临时仓库副本）

| 场景 | 修复前实测 |
|---|---|
| `--official --out <tmp>\scratch.zip` | exit 0；仅创建 scratch，`result : scratch build written outside…`；冲突未拒绝 |
| `--out --official` | exit 0；输出 `packed : release/...fp.13.zip`、`sums : release/SHA256SUMS updated`；正式归档被创建 |
| `--bogus-flag --check` | exit 0；未知参数被忽略 |
| `--out <tmp>\repo\RELEASE\leak.zip` | exit 0；`leak.zip` 写入 `RELEASE`（Windows 下即 release 目录）→ 大小写保护被绕过 |
| 并发 3 × `--official`（新仓库） | 三个进程全部 exit 0（`sums : release/SHA256SUMS updated`）→ 非排他创建 |

### 1.2 F2-R（`test-baseline.mjs`，最小临时插件树，旧基线 totalTests=2）

| 场景 | 修复前实测 |
|---|---|
| 失败套件（`assert.equal(1,2)`）+ `--reason "failing suite"` | exit 0；`updated · totalTests 2 → 1`；基线被改写（失败被接受） |
| 失败套件 + `--total 99 --reason "manual total"` | exit 0；基线 `totalTests=99`（手动数量绕过真实测试） |
| 仅 `{skip:true}` 套件 + `--reason "skip suite"` | exit 0；`updated · totalTests 2 → 1`（跳过被接受） |
| 代码审查 | `fs.writeFileSync(FILE, …)` 直接覆盖，无临时文件/原子替换 |

**修复后行为复测**：p11 的 8 个用例在隔离的临时仓库/临时插件树上验证——冲突参数 16 组全部 exit 2 且不落盘、4 并发 `--official` → `[0,3,3,3]`、大小写/穿越 `--out` 全部 exit 2 且 release 快照不变；失败/跳过/todo/缺依赖/语法错误/零测试/无测试文件全部 exit 4 且基线字节不变、`--total` exit 2、无原因 exit 3、只读目标原子写失败 exit 5 且原基线逐字节保持并清理临时文件、正常更新 1→2 成功并追加 changeLog。

---

## 2. 修复内容清单

| 文件 | 变更 |
|---|---|
| `dsh-iron-purge-fish-pocket/scripts/pack-release.mjs` | 严格参数解析（互斥/未知/重复/缺值 → exit 2，写入前）；`canonicalish` + `isInsideDir`（Windows 小写化、realpath、`..`/短路径）；`--official` 用 `openSync(zipPath,"wx")` 排他创建、fsync、仅清理本次创建的失败产物；`SHA256SUMS` 经独占临时文件 fsync + rename 原子替换，失败回滚新 zip；`--out` 写失败捕获为 exit 5 |
| `dsh-iron-purge-fish-pocket/scripts/test-baseline.mjs` | 重写：拒绝 `--total`/未知参数/缺值（exit 2）；真实运行全套测试并清除 `NODE_TEST_CONTEXT`；`validateStep("tests")` + 全绿强断言（exit 4）；零测试静态守卫；已有基线不可读拒绝覆盖；变更需 `--reason`（exit 3）；dry-run 不写；独占临时文件+fsync+读回校验+rename 原子替换，失败 exit 5 且原文件不变；失败输出到 stderr |
| `dsh-iron-purge-fish-pocket/test/p11-fix-regression.test.mjs` | 新增 8 个回归/负例测试（F1-R 4、F2-R 4） |
| `dsh-iron-purge-fish-pocket/test/p10-integrity.test.mjs` | helper 用例改为断言 `--total`/未知参数被拒、源码使用 `validateStep("tests")`/`openSync(tmp,"wx")`/`renameSync`；不再在测试内部运行真实全量套件（避免递归） |
| `dsh-iron-purge-fish-pocket/test/test-baseline.json` | 由真实绿跑更新：`totalTests 139→147`、加入 `p11-fix-regression.test.mjs`、changeLog 记录原因（此前先手动补入新文件名以解“先有蛋”循环，再由工具写入精确总数） |
| `dsh-iron-purge-fish-pocket/test/docs-consistency.test.mjs` | 测试文件清单加入 `test/p11-fix-regression.test.mjs` |
| 文档 | 新增 `TASK-F1R-ARCHIVE-FIX.md`、`TASK-F2R-BASELINE-FIX.md`、本文件；更新 `CUMULATIVE-REVIEW-F.md`（补记指针）、`TEST-EVIDENCE.md`（§7 F-R 注记）、`CHANGELOG.md`、`README.md`、`README.en.md`、`docs/PROVENANCE.md` |

**本轮发现的次生问题（一并修复）**：
1. `test-baseline.mjs` 在 `node --test` 进程内被调用时，子进程继承 `NODE_TEST_CONTEXT` 导致汇总不可解析 → 子进程环境清除该变量。
2. p10 旧用例用 `--dry-run` 真实调用脚本跑全套测试 → 套内递归（运行超 120s 被终止）→ 改为静态机制断言，真实运行路径由 p11 最小临时插件覆盖。
3. 仅注释的“零测试”文件会被 node:test 计为 1 个通过条目 → 增加静态零测试守卫。
4. p10 的 `--total` 旧断言与 F2-R 新契约冲突 → 更新为拒绝断言；p11 首轮两处测试断言错误（`FAIL:` 前缀、Windows `RELEASE` 等价于已有 `release` 目录）→ 修正断言后 147/147。

---

## 3. E1～E3、F1～F3 累计变更与模块衔接回查

| 模块/衔接 | 回查结论 |
|---|---|
| E1 隐私 → F-R：新文档/新测试 | 文档不写本机用户名或用户目录绝对路径（Git 路径仅 `%LOCALAPPDATA%` 占位）；p11 临时样本中的假用户名/密钥只在运行时拼接；`privacy-audit` 最终 PASS（工作区文本 0 命中；历史 10 归档/862 条目 0 开发材料/0 隐私命中；`bench/` 5 文件被 `.gitignore` 覆盖） |
| E2 `acceptance-lib.validateStep` → F2-R `test-baseline` | `test-baseline.mjs` 复用 `validateStep("tests")`，与 acceptance 同一口径（fail/skip/cancelled/todo/零测试/可解析/计数自洽）；`acceptance` 的 `test-baseline` 步骤校验文件清单与 changeLog；`validateTestCount` 校验精确总数 |
| E3 版本/基线 → F1-R/F2-R | 本轮只改 `scripts/`、`test/`、`docs/`、根文档；`package.json.version` 仍 `0.3.0-fp.13`；`--check` 证明打包包内文件未变；`release/SHA256SUMS` 未改；真机基线 `device-smoke-fp.11` 不受影响 |
| F1 `--check`/`--official` → F1-R 严格模式 | `acceptance` 仍以 `--check` 运行并做前后快照；`--official` 仍拒绝已存在归档，现在由 OS 级 `wx` 排他创建保证并发下仅一个成功 |
| F2 基线/工具 → F2-R 可信更新 | 基线值 139→147 由真实绿跑工具写入；文件清单/总数/changeLog 完整；`test-baseline` 的失败路径全部退出非 0 且不写 |
| `verify-release` ↔ `release-audit` ↔ `pack-release --check` | verify PASS（repo 86/86 字节一致）；release-audit PASS；`--check` 匹配 `11083301…`；历史 zip 逐一哈希与已知值一致 |
| `docs-consistency` ↔ 测试文件/脚本列表 | 已加入 `p11-fix-regression.test.mjs`；脚本数仍 14（未新增脚本文件，只改 `pack-release`/`test-baseline`） |
| `smoke-host` / 运行期 | 运行期 21 文件未改；52 技能、25 设置键、16 路由点未改；smoke exit 0 |

---

## 4. 最终累计回归（本轮实测）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 | `node scripts/syntax-check.mjs` | **55/55** 文件 OK |
| 全量测试 | `node --test test/*.test.mjs` | **147/147**（19 个 `.test.mjs` + helpers，0 skipped） |
| 构建验证 | `node scripts/pack-release.mjs --check` | `matches immutable release archive`，exit 0，不写 release/ |
| 发布校验 | `node scripts/verify-release.mjs` | PASS；`repo : 86/86 archive files byte-identical` |
| 负例自测 | `node scripts/verify-release.selftest.mjs` | 7/7（0/2/3/4/5/6/7） |
| 只读冒烟 | `node scripts/smoke-host.mjs` | exit 0 |
| 发布完整性/隐私 | `node scripts/release-audit.mjs` | PASS（0 开发材料进包；0 隐私/密钥命中；86/86 字节一致） |
| 仓库/历史隐私 | `node scripts/privacy-audit.mjs` | PASS（exit 0；0 命中） |
| 独立回归编排 | `node scripts/acceptance.mjs` | **9/9** 结果项通过：syntax、pack、verify、verify-negative、smoke、privacy、tests、test-baseline、release-integrity；`tests: declared 147 | executed 147 | pass 147 | fail 0 | skipped 0 | baseline 147 | match true`；`release: archives 10, unchanged=true` |
| 基线工具 | `node scripts/test-baseline.mjs --reason "…"` | 真实绿跑后 `updated · totalTests 139 → 147 · files 19 → 19`；checks `fail=0 skipped=0 cancelled=0 todo=0 tests=147 pass=147 executed=147`；无 `.tmp` 残留 |
| A/B 汇总 | `node scripts/ab-score.mjs` | `no-results` → 保持默认 0 |

### 4.1 修复前后全部历史发布包 SHA-256（逐一核对，未变）

| 归档 | 字节 | SHA-256 |
|---|---|---|
| fp.4 | 274,039 | `e63cf04e6f573a69db976bd124df9125c3a992772d5a0f55573c40a9d4699070` |
| fp.5 | 282,927 | `b00d4c5251aa4c3cb700349f01f525b6a9c8e94d7f476829837c708923b24142` |
| fp.6 | 292,457 | `ebba532eccb24cc2ea9b4357405933318fe33e0d26b8b24ecf80d9ae993427e5` |
| fp.7 | 303,091 | `0eb724ead913dcc9ca9e6b350bbb022ae1476a3de572f7e7b60f1308137ef0e5` |
| fp.8 | 304,320 | `dc9dfd720ba5bcac78c2feab1fc2db5163ed9bf58f662ff8d5f245a5a12148ae` |
| fp.9 | 305,948 | `cfdeaf971e8270ce7a0fa6cf5c0dfeffe82f18f5e83b35b51dc9af622bdb77ba` |
| fp.10 | 307,086 | `5c0785eb0de9fd3a40ba9c288dcff69c291b596e35d03e3735894ac9ae15e759` |
| fp.11 | 307,616 | `cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051` |
| fp.12 | 307,951 | `720dac03402b88b8d9addc99b6e3b1aa86cee7d731dcf922d9d45a146ec7f31f` |
| fp.13 | 308,543 | `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486` |

- `release/SHA256SUMS` 文件自身 SHA-256：`5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c`（F 批次 acceptance 时同为 `5ed4cf37de03…` 前缀；本轮前后一致）。
- 修复前后对比方式：修改前 F 批次的 acceptance/回归记录（同表哈希）与本轮修复后重新计算逐项相等；且本轮修复全程未写入 `release/`（`--official` 在真实仓库以 exit 3 拒绝，acceptance 以 `--check` 运行）。

---

## 5. 结果分类（按要求明确区分）

### 5.1 原有测试通过
F 批次结束时已有的 **139** 个用例在修复后全部通过（其中 `p10-integrity` 的 helper 用例因 F2-R 新契约更新了断言，其余不变；既有 `p9-immutability`、`p8`、E2/E3、docs-consistency 等的通过状态保持）。

### 5.2 新增负例通过（本轮新增 8 例，全部通过）
`test/p11-fix-regression.test.mjs`：
- F1-R（4）：① 16 组冲突/未知/畸形参数 exit 2 且写入前失败（release 快照不变、scratch 不存在）；② 4 并发 `--official` → `[0,3,3,3]`、zip 合法、SHA256SUMS 恰一行且哈希匹配、无临时文件；③ Windows 大小写/穿越 `--out` 全拒且 release 快照不变；④ 真实仓库的覆盖/冲突/越界/未知参数尝试全部被拒且 10 个历史 zip + SHA256SUMS 逐文件 SHA-256 不变。
- F2-R（4）：① 失败/跳过/todo/缺依赖/语法错误/零测试/无测试文件 → exit 4、基线字节不变、无临时残留；② `--total`（3 种写法）→ exit 2、基线不变；③ 无原因 exit 3、dry-run 不写、带原因正常更新 1→2（changeLog 追加、无残留）、再次运行 unchanged；④ Windows 只读目标原子写失败 exit 5、原基线字节不变、临时文件清理。

### 5.3 独立复现通过
修复前缺陷由独立复现命令实际复现（第 1 节，F1-R 5 类 + F2-R 3 类）；修复后对应行为被 p11 负例稳定拒绝/纠正。复现与修复后验证均在临时目录执行，未污染真实仓库。

### 5.4 仍未验证
1. 真实仓库的 `git init/commit`、远端/推送（按规则未执行；临时仓库验证沿用 F3 结论）。
2. 真机：fp.11 仅用户报告整体冒烟；逐项 `selftest`/`status.json`/可选开关/回退卸载细节、fp.13 真机只读复核均未做。
3. 模型侧 A/B（`skillLibraryChars` 0/4000/8000）：未执行，`ab-score` 为 `no-results`。
4. 新版本正式发布流程（`--official` 在真实仓库、新版本 zip）未执行（本轮不升 fp.14）。
5. POSIX 下 `test-baseline` 只读目录写失败分支未实测（Windows 只读目标已实测）；掉电/crash 级一致性、网络盘/NTFS junction 指向 release 的极端场景未逐一构造。
6. 独立审查者的原始复现环境未直接复用；本轮在等价独立临时仓库/临时插件树复现并修复，可能仍有未覆盖的参数/环境组合。
7. `.env` 字面量路径的 `git check-ignore` 实测（F3 时被安全钩子拦截，沿用 `.gitignore` 文本断言与其他路径实测）。

---

## 6. 遗留问题 / 后续建议

| 遗留 | 建议 |
|---|---|
| `test-baseline.json` 的更新顺序 | 新增/删除测试文件时先把文件名同步进基线清单（或临时修正旧总数），再运行 `node scripts/test-baseline.mjs --reason "…"` 让真实绿跑写入精确总数；该工具不会接受失败/跳过/取消/todo/零测试/手动总数 |
| 后续改动 | 维护批次只改不进 zip 的文件，不升 fp.N；`pack-release --official` 只在真实发布新版本时执行且每版本仅一次；任何参数错误会在写入前 exit 2 |
| 真机/A-B | 同前：回填 `release/baselines/fp.11.json` 的 `pendingBackfill`；执行 A/B 后用 `ab-score.mjs` 判定 |
| 真实 Git 仓库 | 由维护者决定是否按 `TASK-F3-GIT-VERSION.md` 第 4 节初始化；不 push、不改远程 |
| 文档一致性 | 本文件、`TASK-F1R/F2R`、`CUMULATIVE-REVIEW-F.md`、`TEST-EVIDENCE.md`、README、CHANGELOG 已同步；后续如再修脚本，请同步更新对应任务文档与累计审查 |

---

## 7. 复跑顺序（本轮实际执行）

```powershell
$node = '<NODE_EXE>'   # Node >= 22.19（本机实测 v24.22.3，不写入仓库）
cd <REPO_ROOT>\dsh-iron-purge-fish-pocket
& $node scripts/syntax-check.mjs                 # 55/55
& $node scripts/pack-release.mjs --check         # matches immutable release archive
& $node scripts/verify-release.mjs               # PASS（repo 86/86）
& $node scripts/verify-release.selftest.mjs      # 7/7
& $node scripts/smoke-host.mjs                   # exit 0
& $node scripts/release-audit.mjs                # PASS
& $node scripts/privacy-audit.mjs                # PASS（0 命中）
& $node --test test/*.test.mjs                   # 147/147、0 skipped
& $node scripts/acceptance.mjs                   # 9/9；testSummary 147/147/147/0/0/baseline 147；release unchanged
& $node scripts/ab-score.mjs                     # no-results
```

**独立复现命令（修复前用于复现、修复后已由 p11 固化为回归）**：在临时仓库副本上执行 `pack-release.mjs` 的冲突/缺值/未知/大小写/并发组合；在最小临时插件树上执行 `test-baseline.mjs` 的失败/skip/todo/缺依赖/零测试/`--total`/只读目标组合——详见 `TASK-F1R-ARCHIVE-FIX.md` 第 1、3 节与 `TASK-F2R-BASELINE-FIX.md` 第 1、3 节。

相关文档：`TASK-F1R-ARCHIVE-FIX.md`、`TASK-F2R-BASELINE-FIX.md`、`CUMULATIVE-REVIEW-F.md`、`TASK-F1-ARCHIVE-IMMUTABILITY.md`、`TASK-F2-TEST-INTEGRITY.md`、`TASK-F3-GIT-VERSION.md`、`TASK-E1/E2.md`、`DEVICE-BASELINE.md`、`TEST-EVIDENCE.md`、`CHANGELOG.md`、`README.md`、`README.en.md`。

---

## 8. 补充收尾（2026-12-31，仍未升级 fp.13）：`--out` 硬链接别名归档保护

- **独立审查复验**：原 BUG-01（组合参数冲突）已修复；原 BUG-02（失败测试污染基线）已修复；acceptance 9/9、tests 147/147、privacy-audit PASS；全量汇总 33 份来源文件内容/大小/摘要一致。同时发现新缺陷：`pack-release.mjs` 的 `--out` 仍可能通过文件系统**硬链接**影响受保护的历史归档。
- **先复现（修复前，独立临时仓库）**：`--official` 创建归档 → 修改副本 `README.md`（漂移）→ 在 release 之外建立指向 `release/…fp.13.zip` 的硬链接 `alias-to-release.zip` → `pack-release.mjs --out <alias>`：**exit 0**，消息仍称 “release/ and SHA256SUMS untouched”，但受保护归档由 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`（308,543 字节）变为 **`bfc295b6999ce5b75cccfb8c1f419a6f7498e397c22a4cee22de14080c97ec64`（308,564 字节）**。同轮复现：对已有文件（内容 `SENTINEL-DO-NOT-OVERWRITE`）执行 `--out` → exit 0，文件被 zip 字节覆盖（头 `80,75,3,4`）。根因：hard link 不被 `realpath` 解析为 release 内路径，且 `writeFileSync` 跟随目录项覆盖同一底层文件；已存在输出未拒绝。
- **修复（`pack-release.mjs` 仅 `--out` 分支）**：先检查目标路径是否位于 release（canonicalish/realpath + 小写化，不变）；随后 `fs.lstatSync(outPath)`——任何已存在目录项（普通文件/目录/硬链接/符号链接）→ **exit 3**「refusing to overwrite existing scratch output … hard link or symlink to a protected release archive / SHA256SUMS」；通过后以 `fs.openSync(outPath, "wx")` **独占创建**（竞态/悬空链接/别名同样 EEXIST → exit 3），fsync 后关闭；写入失败只清理本次创建的文件 → exit 5；父目录不能创建或路径检查异常 → exit 5。不提供覆盖选项、不新增开关；`--official`/`--check` 行为不变。
- **新增回归（`test/p12-alias-guard.test.mjs`，5 例，全部通过）**：① 已存在普通文件/目录/硬链接到归档/硬链接到 SHA256SUMS/文件符号链接 → exit 3，内容不变，release 快照不变（漂移树下候选 sha 与归档不同，若泄漏即会改哈希）；② 目录 junction/symlink 指向 release → `--out` exit 2，release 内无新文件；③ 全新 `--out` 成功（打印 sha == 文件 sha == 归档 sha）且 release 不变，同路径再次 `--out` → exit 3、首次 scratch 字节保留；④ 异常路径（父为普通文件、Windows 非法文件名）→ exit 5、无部分文件、release 不变；⑤ **真实仓库**：在仓库同盘临时目录建立指向真实 fp.13 归档与 SHA256SUMS 的硬链接，`--out` 两者均 **exit 3**，真实 `release/` 全部 10 个历史 ZIP + `SHA256SUMS` 逐文件 SHA-256 前后一致，别名目录在 finally 中清理。
- **正式基线更新流程**：将 `p12-alias-guard.test.mjs` 加入 `testFiles` 后运行 `node scripts/test-baseline.mjs --reason "F1-R supplement: add p12-alias-guard.test.mjs (5 regression cases: …); 147 -> 152"`（真实全绿运行，未用 `--total`）→ `updated · totalTests 147 → 152 · files 20 → 20`，`checks: fail=0 skipped=0 cancelled=0 todo=0 tests=152 pass=152 executed=152`，changeLog 4 条、无 `.tmp` 残留。
- **补充收尾后最终实测（取代本报告前文 147 的口径）**：
  - syntax **56/56** 文件；tests **152/152**（20 个 `.test.mjs` + helpers，0 skipped）；基线 `test/test-baseline.json` = 20 文件 / 152 用例 / changeLog 4 条；
  - `pack-release --check` 匹配不可变归档（`11083301…f486`）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS；
  - **acceptance 9/9**：`tests: declared 152 | executed 152 | pass 152 | fail 0 | skipped 0 | baseline 152 | match true`；`release: archives 10, unchanged=true`；
  - 版本仍 `0.3.0-fp.13`（未升 fp.14）；`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` 仍 308,543 字节、SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`；`release/SHA256SUMS` 自身 sha256 仍 `5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c`；10 个历史 zip 逐一哈希不变。
- **结果分类补记**：原有测试通过——既有 **147** 例全部通过（F-R 口径）；**新增负例通过**——`p12-alias-guard.test.mjs` **5 例**（累计新增负例：p11 8 + p12 5 = 13 例）；**独立复现通过**——修复前硬链接别名改写归档、已有输出被覆盖均已实际复现，修复后由 p12 稳定拒绝；**仍未验证**——其他文件系统别名/重定向（第三方过滤驱动、云盘占位、网络共享、ReFS 等）、POSIX 权限/只读目录写失败路径、掉电/crash 级一致性、`lstat` 与独占创建之间的外部竞态实测、真实仓库新版本 `--official` 发布、真机逐项回填与模型 A/B。
- 任务文档：`docs/TASK-F1R2-ALIAS-FIX.md`；全量汇总已重建（34 份来源文件，见 `_compare/IronPurge-项目全量汇总.md`）。
