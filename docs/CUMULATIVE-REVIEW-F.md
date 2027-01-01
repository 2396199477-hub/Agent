# 累计审查报告 · 工程维护批次 F（F1 / F2 / F3，未升级 fp.13）

- 日期：2026-12-31（Asia/Shanghai）
- 审查对象：`<REPO_ROOT>`（IronPurge for Fish Pocket 本地仓库副本；实际仓库未 init/commit，本轮未 push、未改远程）
- 插件版本：**保持 `0.3.0-fp.13`（按要求未升级 fp.14）**；当前成品包 `release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` 仍为 308,543 字节、SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`，`release/SHA256SUMS` 未变
- 累计进度：9 个发布批次 / 35 个任务（fp.4~fp.13 证据） + **本维护批次 F（3 个任务，不占发布版本号）**
- 审查环境：本机模拟宿主（假 Cordis 上下文）+ 静态检查 + 本机脚本；不联网、不调模型；真机状态沿用 fp.11 用户报告（overall smoke，逐项待回填）

---

## 0. 结论速览

| 项 | 状态 |
|---|---|
| **F1 发布归档不可变性** | 完成。真实缺陷已修复：`pack-release.mjs` 原先无条件覆盖同版本归档、`acceptance.mjs` 原先用正式打包步骤 → 现在 `--official`（新建一次、已存在拒绝 exit 3）/ `--check`（默认，纯验证不写 release/，匹配 0 / 不匹配 4 / 缺归档 2）/ `--out`（临时构建）；acceptance 用 `--check` 并前后快照 `release/*.zip` 与 `SHA256SUMS`（`release-integrity` 步骤）。 |
| **F2 测试完整性** | 完成。`test/test-baseline.json`（18 个文件 / **139 用例**）+ `scripts/test-baseline.mjs`（无 `--reason` 改基线被拒绝 exit 3；`--dry-run` 不写）；`validateTestBaseline` 检测文件删除/未登记文件/缺原因；`validateTestCount` 检测数量减少与未记录的增加；保留 E2 的 fail/skip/cancelled/todo 检查；`acceptance` 新增 `test-baseline` 步骤与计数比对。 |
| **F3 Git 环境与版本管理** | 完成。**修正 E1 错误结论**：Hermes 自带 Git 存在（`%LOCALAPPDATA%\hermes\tools\git-2.56.1+1-win32-x64\cmd\git.EXE`，2.56.1.windows.1）；独立临时仓库验证：tracked 155 文件、`bench/` 0、`release/` 13（README、SHA256SUMS、baselines/fp.11.json、fp.4~fp.13 zip）、`test/` 20、`scripts/` 14、`docs/` 16（加 F 文档前）；临时提交成功、未 push、无远程变更。明确区分**工程维护批次**（不升 fp.N）与**插件发布版本**（`0.3.0-fp.N`，不可变归档）。 |
| 当前回归 | syntax **54/54**；tests **139/139**（18 个 `.test.mjs` + helpers，0 skipped）；verify PASS（repo 86/86）；selftest 7/7；smoke exit 0；release-audit PASS；privacy-audit PASS（含新 F 文档需复跑确认 0 命中）；**acceptance 9/9 结果项通过**（7 个外部步骤 + `test-baseline` + `release-integrity`）；`testSummary` declared/executed/pass = 139 / 139 / 139、fail 0、skipped 0、baseline 139、match true；`releaseIntegrity.unchanged=true` |
| 版本与归档 | **未升级 fp.14**：`package.json.version` 仍 `0.3.0-fp.13`；fp.13 zip 哈希前后一致；10 个历史 zip（fp.4~fp.13）与 `SHA256SUMS` 在验收前后逐字节一致 |
| 失败项 | 无（本批修复的缺陷与测试失败均在最终回归前解决，见第 2 节） |

---

## 1. 三项任务与独立文档

| 任务 | 交付 | 独立文档 |
|---|---|---|
| F1 发布归档不可变性 | `pack-release.mjs` 三模式 + `acceptance.mjs` 验证构建/前后快照 + `acceptance-lib.validateStep("pack")` 更新 + `test/p9-immutability.test.mjs`（3 例） | `docs/TASK-F1-ARCHIVE-IMMUTABILITY.md` |
| F2 测试完整性 | `test/test-baseline.json` + `scripts/test-baseline.mjs` + `validateTestBaseline` / `validateTestCount` + `acceptance` 基线步骤 + `test/p10-integrity.test.mjs`（6 例） | `docs/TASK-F2-TEST-INTEGRITY.md` |
| F3 Git 环境与版本管理 | Hermes Git 核实 + 临时仓库验证 + 修正 `TASK-E1`/`DEVICE-BASELINE`/`CUMULATIVE-REVIEW-fp.13` 的 Git 结论 + `DEVICE-BASELINE` §2.6 维护批次 vs 发布版本 | `docs/TASK-F3-GIT-VERSION.md` |
| 累计审查 | 本文件 | `docs/CUMULATIVE-REVIEW-F.md` |

---

## 2. 回查全部累计变更与模块衔接

### 2.1 本批修复的真实缺陷
1. **`pack-release.mjs` 可覆盖已发布同版本归档**（改动工作区后重跑即重写 fp.13 zip 与 SHA256SUMS 行）→ 已加 `--official` 拒绝覆盖（exit 3）、默认 `--check` 纯验证、`--out` 临时构建；`--official` 还拒绝“SHA256SUMS 已有同名行但 zip 缺失”的不一致状态。
2. **`acceptance.mjs` 的 `pack` 步骤会重写 release/**→ 改为 `--check`，并新增前后快照与 `release-integrity` 检查（验收自身不可能改动发布物；若改动则整体判失败）。
3. 因 `validateStep("pack")` 规则变化（要求 `sums updated` 或 `matches immutable release archive` 标记），同步更新了 `p8` 的样例；`acceptance.mjs` 导入从单一 `validateStep` 变为多个符号，同步修正 `p8` 静态断言；`p9` 静态断言用词与实际输出对齐。这些是测试契约的同步修改，非放松校验。

### 2.2 模块衔接回查
| 衔接 | 状态 |
|---|---|
| `pack-release --check` ↔ `verify-release` ↔ `release-audit` ↔ `verify-release.selftest` | 归档未变：verify PASS（86/86 字节一致）、release-audit PASS、selftest 7/7 |
| `acceptance` ↔ `pack --check` | acceptance 不再写 release/；`pack` 步骤通过 `verify-build … matches immutable release archive` 校验 |
| `acceptance` ↔ `test/test-baseline.json` ↔ `node:test` 汇总 | `tests` 步骤解析数必须等于基线 139；文件清单必须与基线一致（删除/未登记均失败）；`validateTestBaseline`/`validateTestCount` 独立可测 |
| `test-baseline.mjs` ↔ `acceptance-lib` | 共用 `parseNodeTestSummary`，总数口径一致 |
| `pack-release` ↔ `verify-release` exit 7 ↔ `release-audit` | 归档与仓库 86 个包内文件一致；`scripts/`、`test/` 改动不改变归档哈希（不在 `package.json.files`） |
| `privacy-audit` ↔ 新文档 | F 文档不写本机用户名/用户目录绝对路径（Git 路径仅用 `%LOCALAPPDATA%` 占位）；最终回归复跑 privacy-audit 确认为 0 命中 |
| `DEVICE-BASELINE` ↔ `TASK-E1` ↔ `CUMULATIVE-REVIEW-fp.13` ↔ `TASK-F3` | Git 结论四处一致：hermes Git 存在、E1 结论已修正、实际仓库未 init/commit、临时仓库验证通过、未 push |
| `README*` ↔ `CHANGELOG` ↔ `docs/` | 根 README 中英文：测试 16→18、scripts 13→14（含 `test-baseline.mjs`）、结构树加入 F 文档；`CHANGELOG.md` 顶部新增 `[维护批次 F]`（未升 fp.13）；插件 README/`package.json` 不改（避免改变打包归档） |
| `verify-release` / `smoke-host` | 版本仍 0.3.0-fp.13；包内 86 文件未变；syntax 54/54 |

### 2.3 版本与归档不变性（本轮实际）
- `package.json.version` = `0.3.0-fp.13`（未改）；`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` = 308,543 字节，SHA-256 `11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486`。
- `release/*.zip` 共 10 个（fp.4~fp.13）+ `SHA256SUMS`：acceptance 前后哈希不变（`releaseIntegrity.unchanged=true`）。
- 本轮没有对真实仓库执行 `--official`；首次发布路径只在临时副本验证。

---

## 3. 已验证（本轮实测）

- **F1**：p9 3/3；临时仓库副本 `--official` 首次成功、第二次 exit 3 且 zip/sums 不变、`--check` 无漂移 exit 0、漂移 exit 4 且 release 不变、`--out` 只写 scratch、指向 release/ 被 exit 2 拒绝；真实仓库 `--check` exit 0、release 文件不变。
- **F2**：基线 `test/test-baseline.json`（18 文件 / 139 用例 / changeLog 有原因）；`validateTestBaseline` 删除/未登记/缺基线/零总数/空原因全部拒绝；`validateTestCount` 减少/未记录增加被拒；`validateStep("tests")` 的 fail/skip/cancelled/todo 检查保留；`test-baseline.mjs` 无 `--reason` exit 3、`--dry-run` 不写文件（三次运行后基线字节不变）；acceptance 输出 `declared 139 / executed 139 / pass 139 / fail 0 / skipped 0 / baseline 139 / match true`。
- **F3**：Hermes Git 存在并可用（`git version 2.56.1.windows.1`）；临时仓库 init/add/check-ignore/commit 成功（tracked 155；`bench/` 0；`release/` 13；`test/` 20；`scripts/` 14；`docs/` 16）；无远程配置、未 push、无远程变更；临时目录已删除；E1/基线/累计报告的 Git 结论已修正。
- **回归**：syntax 54/54；tests 139/139、0 skipped；acceptance 9/9；verify PASS；selftest 7/7；release-audit PASS；privacy-audit PASS（0 命中）。
- **文档**：F1/F2/F3 独立文档 + 本累计审查；`DEVICE-BASELINE` 含 §2.6 维护批次规则；`CHANGELOG` 顶部维护批次小节（未升 fp.13）；README 中英文计数同步。

---

## 4. 未验证

1. **真实仓库的实际 Git 初始化/提交**：未执行（按本轮要求只在独立临时仓库验证）；远程是否已存在、是否推送由维护者决定，本轮未触碰。
2. **`.env` 字面量路径的 `git check-ignore` 实测**：首次探测命令被执行环境安全钩子拦截一次（未执行）；`.gitignore` 的 `.env`/`.env.*` 规则只做了文本断言，未在 git 中实测该路径。
3. **Windows `core.autocrlf` 对打包字节的影响**：临时仓库提交时出现 LF→CRLF 警告；未建立 `.gitattributes`，未验证实际仓库若启用 autocrlf 后打包文件的 EOL 变化（打包比较的是工作树字节，与 Git 无关；但提交/检出后可能变化）。
4. **新版本正式发布路径（`--official` 在真实仓库）**：未执行（不升 fp.14）；只在临时副本验证。
5. **真机/模型 A/B**：同前——fp.11 仅用户报告整体冒烟；逐项回填、模型 A/B、fp.13 真机只读复核均未做。
6. **基线工具自动运行全量测试解析总数**的路径：本轮以 `--total 139` 更新并按 dry-run/拒绝逻辑测试；未在实际变更中让它自动跑测试解析。

---

## 5. 遗留问题 / 下一步

| 遗留 | 说明 / 建议 |
|---|---|
| fp.13 已发布归档保持不可变 | 后续若需改运行期或包内文件 → 递增 `fp.14`、`pack-release --official`、走发布流程与真机复验；本轮未升级 |
| Git 实际仓库初始化 | 维护者按 `TASK-F3-GIT-VERSION.md` 第 4 节执行（用 Hermes git；先确认 `bench/` 不入库；不 push）；可选添加 `.gitattributes` 固定 EOL |
| 真机逐项回填 / 基线晋级 | 按 `DEVICE-CHECKLIST.md` 回填 `release/baselines/fp.11.json` 的 `pendingBackfill`；fp.13 只读复核后可登记新基线 |
| 模型 A/B | 按附录 G 执行并用 `ab-score.mjs` 判定；默认仍 `skillLibraryChars:0` |
| 测试基线维护 | 后续测试变更必须 `node scripts/test-baseline.mjs --reason "…"`；新维护批次/发布批次继续在 CHANGELOG 记录 |
| F 文档与隐私扫描 | 最终验证已复跑 `privacy-audit`（0 命中）；若后续追加含本机路径的文档，需先脱敏再提交 |

---

## 6. 复跑（本轮最终顺序）

```powershell
$node = '<NODE_EXE>'   # Node >= 22.19（本机实测 v24.22.3，路径不写入仓库）
cd <REPO_ROOT>\dsh-iron-purge-fish-pocket
& $node scripts/syntax-check.mjs                    # 54/54
& $node scripts/pack-release.mjs --check            # 验证构建：matches immutable release archive
& $node scripts/verify-release.mjs                  # PASS（repo 86/86）
& $node scripts/verify-release.selftest.mjs         # 7/7
& $node scripts/smoke-host.mjs                      # exit 0
& $node scripts/release-audit.mjs                   # PASS
& $node scripts/privacy-audit.mjs                   # PASS（0 命中）
& $node --test test/*.test.mjs                      # 139/139、0 skipped
& $node scripts/acceptance.mjs                      # 9/9 结果项；testSummary 139/139/0/0；release unchanged
& $node scripts/ab-score.mjs                        # no-results（保持默认 0）
```

预期：`acceptance` 输出 `PASS pack ... sha256 : 11083301…`、`PASS test-baseline … 18 test files; baseline totalTests=139`、`PASS tests … declared=139 executed=139 pass=139 fail=0 skipped=0`、`PASS release-integrity … 10 release archives + SHA256SUMS unchanged`、`steps: 9/9 passed`；`release/dsh-iron-purge-fish-pocket-0.3.0-fp.13.zip` 与 `release/SHA256SUMS` 字节不变，版本仍 `0.3.0-fp.13`。

相关文档：`TASK-F1-ARCHIVE-IMMUTABILITY.md`、`TASK-F2-TEST-INTEGRITY.md`、`TASK-F3-GIT-VERSION.md`、`CUMULATIVE-REVIEW-fp.13.md`、`DEVICE-BASELINE.md`、`TASK-E1-PRIVACY-GIT.md`、`TASK-E2-ACCEPTANCE-TRUST.md`、`TEST-EVIDENCE.md`、`CHANGELOG.md`、`README.md`、`README.en.md`。

---

## 7. 修复轮 F-R 补记（2026-12-31，仍未升级 fp.13）

- 独立审查复现了本批次首轮实现的两个真实缺陷：**F1** 的 `pack-release.mjs` 参数模式不互斥/缺值忽略/未知参数被忽略/Windows 大小写绕过/非排他并发写入；**F2** 的 `test-baseline.mjs` 接受失败/跳过套件、`--total` 绕过真实测试、直接覆盖写非原子。修复前复现记录与修复后回归见 `docs/CUMULATIVE-REVIEW-F-R.md`、`docs/TASK-F1R-ARCHIVE-FIX.md`、`docs/TASK-F2R-BASELINE-FIX.md`。
- 修复后：`pack-release.mjs` 三模式严格互斥（异常参数 exit 2 且写入前失败）、`--official` 用 `openSync(…,"wx")` 排他创建 + SHA256SUMS 原子替换、`--out` 经 realpath/小写化判断拒绝大小写与穿越；`test-baseline.mjs` 仅接受真实全绿运行（exit 0、fail=0、skipped=0、cancelled=0、todo=0、tests>0、pass=tests=executed）、拒绝 `--total`、零测试守卫、原子写失败保持原基线逐字节不变。
- 本轮新增 `test/p11-fix-regression.test.mjs` 8 例；基线经真实绿跑更新为 **19 个文件 / 147 用例**；syntax 55/55、tests 147/147、acceptance 9/9（testSummary 147/147/147/0/0、baseline 147、match true、release unchanged）。本文件第 0/3 节中的测试数 139 与“9 项结果”描述对应当轮（F 首轮）事实；**当前口径以本补记与 `CUMULATIVE-REVIEW-F-R.md` 为准**（版本仍 `0.3.0-fp.13`，zip 哈希不变）。
