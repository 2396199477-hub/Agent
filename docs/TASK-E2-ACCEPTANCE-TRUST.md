# 任务 E2 文档 · 回归验收可信（明确通过/失败/跳过/实际执行数，防止假通过）

- 日期：2026-12-31；对应版本：`0.3.0-fp.13`
- 相关文件：`scripts/acceptance-lib.mjs`（纯函数校验）、`scripts/acceptance.mjs`（编排与快照）、`test/p8-trust-baseline.test.mjs`（负例与一致性测试）、`bench/acceptance-0.3.0-fp.13.json`

## 1. 原问题（为什么可能“假通过”）

- 旧 `acceptance.mjs` 只看子进程 **退出码是否为 0**，并用简单正则截取最后几行做摘要；没有验证输出里是否真的出现“通过”标记与一致计数。
- `node --test` 的汇总中 `tests` 包含 skipped；只写“N/N 通过”不足以说明实际执行了多少，也不排除“0 个测试/全部跳过但退出 0”的假通过。
- `verify-release.selftest` 如果只返回 0 但缺少某类退出码的验证，旧汇总也不会识别。

## 2. 方案（E2 改动）

1. 新增 `scripts/acceptance-lib.mjs`：
   - `parseNodeTestSummary(output)`：解析 `node --test` 汇总行（`ℹ tests/pass/fail/skipped/cancelled/todo N`），返回 `{ tests, pass, fail, skipped, cancelled, todo, executed: tests - skipped }`；缺少任一关键行 → `null`（不可解析）。
   - `validateStep(id, status, output)`：每个步骤都有独立校验，**exit 0 不再是充分条件**：
     | 步骤 | 必须出现 | 一致性规则 |
     |---|---|---|
     | `syntax` | `syntax-check: n/n files OK` | 分子=分母且 >0 |
     | `pack` | `packed : …` 与 `sha256 : <64 hex>` | 两行必须存在 |
     | `verify` | `verify-release: PASS` 与 `repo : n/n archive files byte-identical` | 分子=分母且 >0 |
     | `verify-negative` | `verify-release selftest: all cases passed` | `expected exit k, got k` 必须覆盖 0/2/3/4/5/6/7 全部 7 类 |
     | `smoke` | `structure: OK` 与 `imports : OK` | 两行必须存在 |
     | `privacy` | `release-audit: PASS` | 存在时同时记录扫描文件数 |
     | `tests` | 可解析的 `node:test` 汇总 | **fail=0、skipped=0、cancelled=0、todo=0、tests>0、pass=tests、executed=pass** |
     - 任一条不满足：步骤判为 `pass:false`，写入 `reason`（例如 `3 test(s) skipped — expected 0`、`node:test summary not parseable`、`negative classes missing: 7`）。
2. `acceptance.mjs` 改用 `validateStep`：
   - 每个步骤结果包含 `pass / exit / ms / summary / reason / counts`。
   - 报告新增：
     - `testSummary: { declared, executed, pass, fail, skipped, cancelled, todo, verdict }`；
     - `totals: { stepsPlanned, stepsExecuted, stepsPassed, stepsFailed, tests: testSummary }`。
   - 人类可读输出固定打印一行：`tests: declared N | executed N | pass N | fail N | skipped N`，再打印 `steps: k/k passed`。
   - 任一步校验失败 → 最终退出码 1（不再仅凭 exit code 汇总）。

## 3. 防假通过的测试（`test/p8-trust-baseline.test.mjs`）

- `parseNodeTestSummary`：样例 `tests 10 / pass 8 / fail 1 / skipped 1` → `{tests:10, executed:9, pass:8, fail:1, skipped:1}`；缺少汇总行 → `null`。
- 正常汇总（`tests=pass=executed=121` 形式）→ `ok:true`，`summary` 同时含 `declared/executed/pass/fail/skipped`。
- 假通过样例必须 `ok:false`：exit 0 但 `fail=1`；`skipped=1`；`pass < tests`（无 fail 无 skip 但数量不一致）；`tests=0`；输出是 `"all tests passed!"` 但无汇总行；`cancelled>0`；`todo>0`。
- 其他步骤假通过：`syntax` 分子≠分母 / 缺标记；`verify` 只有 PASS 没有 repo 行；`verify-negative` 缺 7 类中的一类；`smoke` 缺 imports OK；`privacy` 缺 PASS 标记；非 0 退出码。
- `acceptance.mjs` 源码断言：必须 `import { validateStep } from "./acceptance-lib.mjs"` 且报告含 `testSummary` / `totals`。
- 真实运行后由 `CUMULATIVE-REVIEW-fp.13.md` 与 `TEST-EVIDENCE.md` 记录 `testSummary` 的最终数字（与 `node --test` 的 `ℹ tests/pass/fail/skipped` 行一致）。

## 4. 当前结果（以最新 `bench/acceptance-0.3.0-fp.13.json` 为准）

- `steps: 7/7 passed`；`tests: declared 130 | executed 126 | ...` 之类的数字以 JSON 的 `testSummary` 为准（每次新增测试后更新；本文件不写死，避免与真实输出漂移）。
- 校验原则：`executed = declared - skipped`；通过要求 `executed = pass`、`fail = 0`、`skipped = 0`、`cancelled = 0`、`todo = 0`。
- 未打包时 `p4`/`p5` 各有一个用例会自动 skip → `skipped>0` 时 `validateStep("tests")` 直接判失败，因此 `acceptance` 一定先执行 `pack` 再跑测试（顺序已固定）。

## 5. 残余局限（诚实说明）

1. 这些校验保证“本机脚本输出自洽且符合预期标记”，不能证明外部环境（真机/iOS）上的行为；真机结论仍以 `DEVICE-RUN-REPORT` / `DEVICE-BASELINE` 的待回填项为准。
2. 计数来源是 `node --test` 的汇总行；测试本身写得不对（例如断言过弱）不会被计数发现——需要靠 `test/` 中负例与代码审查。当前 `test/` 共 16 个 `.test.mjs` + helpers。
3. `run-without-assert` 之类的工具未引入（零依赖约束）；汇总计数校验与每个脚本的 `--json`/标记校验共同降低“假通过”风险。
4. 尚未有模型 A/B 结果；`ab-score` 对“无结果 → 保持默认”已明确输出，不会被当作通过。
