# 任务 F2 文档 · 测试完整性（文件与数量基线、异常减少检测、变更留痕）

- 日期：2026-12-31；性质：**工程维护批次 F**（不升级插件版本，仍为 `0.3.0-fp.13`）
- 涉及：`test/test-baseline.json`（新增）、`scripts/test-baseline.mjs`（新增）、`scripts/acceptance-lib.mjs`（新增 `validateTestBaseline` / `validateTestCount`）、`scripts/acceptance.mjs`（`test-baseline` 步骤 + 计数比对）、`test/p10-integrity.test.mjs`

## 1. 基线文件 `test/test-baseline.json`

```json
{
  "schema": 1,
  "updatedAt": "…",
  "totalTests": 139,
  "testFiles": ["compat-selftest.test.mjs", "…", "telemetry.test.mjs"],
  "changeLog": [
    { "date": "2026-12-31", "reason": "…", "totalBefore": 130, "totalAfter": 139,
      "filesAdded": ["p9-immutability.test.mjs", "p10-integrity.test.mjs"], "filesRemoved": [] }
  ]
}
```

- 记录：当前测试文件清单（18 个 `*.test.mjs`，不含 `helpers.mjs`）、**精确测试总数**（139）、以及每次增删的 `changeLog`（必须含非空 `reason`、前后总数、增删文件）。
- 位置：与测试同目录（`test/test-baseline.json`），作为测试资产进入版本库；任何测试增删/数量变化都必须更新它并写明原因。

## 2. 检测机制

1. **测试文件基线**（`acceptance-lib.validateTestBaseline(baseline, actualFiles)`）：
   - 基线文件缺失/格式非法、`totalTests` 非正整数、`testFiles` 为空、`changeLog` 为空或存在空白 `reason` → 失败；
   - **基线列出的文件在磁盘上消失** → 失败并列出 `missing`（检测意外删除/重命名）；
   - **磁盘上出现未登记的新 `.test.mjs`** → 失败并列出 `unexpected`（必须显式加入基线并写原因，防止“悄悄加/删”）；
   - 全部一致 → 通过，并返回摘要（文件数、基线总数、changeLog 条数）。
2. **测试数量基线**（`validateTestCount(testCounts, baseline)`）：
   - `testCounts.tests < baseline.totalTests` → 失败，原因 `test count decreased: X < baseline Y`；
   - `testCounts.tests > baseline.totalTests` → 失败，原因提示“若为有意增加，请更新 `test/test-baseline.json` 并写明 changeLog 原因”；
   - 相等 → 通过。
   - `acceptance.mjs` 在 `tests` 步骤解析出汇总后调用它；不通过则把 `tests` 步骤改为 `pass:false` 并写入 `reason`，整体退出 1。
3. **保留 E2 的 fail / skip / cancelled / todo 检查**（`validateStep("tests", …)`，未删减）：
   - 必须可解析 `node:test` 汇总；`fail=0`、`skipped=0`、`cancelled=0`、`todo=0`、`tests>0`、`pass=tests=executed`；任一不满足即失败（p10 有逐项回归断言）。
4. **变更留痕工具** `scripts/test-baseline.mjs`：
   - `node scripts/test-baseline.mjs --reason "为什么改"`：运行测试解析新的总数（或 `--total N` 直接指定），对比旧基线；有变化时必须提供非空 `--reason`，否则 **exit 3 拒绝**；变更时追加 `changeLog` 条目并写回；
   - `--dry-run`：只打印将要发生的变化，**不写文件**；`--json` 机器可读；
   - 无变化时输出 `unchanged` 且不追加 changeLog。
   - 推荐的测试变更流程：改测试 → `node scripts/test-baseline.mjs --reason "…"`（或手动同步 JSON 并填写原因）→ 复跑 `node --test test/*.test.mjs` 与 `acceptance.mjs`。
5. **`acceptance.mjs` 新增 `test-baseline` 结果项**：调用 `validateTestBaseline`；不通过即计入失败步骤。`testSummary` 增加 `baselineTotalTests` / `baselineMatch`；快照增加 `testBaseline{file,totalTests,testFiles,ok,missing,unexpected,changeLogEntries}`。

## 3. 负例测试（`test/p10-integrity.test.mjs`，6 例）

1. 基线一致性：`test/test-baseline.json` 存在、`validateTestBaseline` 通过、清单 = 磁盘 18 个文件、`changeLog` 每条 reason 非空。
2. `validateTestBaseline` 负例：删除文件（`missing`）、未登记文件（`unexpected`）、缺基线、`totalTests=0/1.5`、空文件清单、空 changeLog、空白 reason → 全部 `ok:false` 且有原因。
3. `validateTestCount`：相等通过；减少 → `decreased`；增加 → 提示更新基线并写原因；无汇总/无基线失败。
4. E2 检查保留：`fail=1 / skipped=1 / cancelled=1 / todo=1 / skipped=2+pass=8` 均被 `validateStep("tests")` 拒绝；正常汇总通过且 `executed=tests-skipped`。
5. 基线工具：`--total (N-1) --dry-run` 无 `--reason` → exit 3；`--total N --dry-run` → exit 0 `unchanged`；`--total (N-1) --reason "dry-run probe" --dry-run` → exit 0 `would change`；三次运行后基线文件字节不变（dry-run 不写）。
6. F 文档与版本冻结：F1/F2/F3/累计审查文档存在、`package.json` 版本仍为 `0.3.0-fp.13`、DEVICE-BASELINE 含“工程维护批次”与 hermes、E1 文档含修正后的 Git 结论、累计审查含 已验证/未验证/遗留。

## 4. 当前基线值与本轮变更原因

- 变更前（fp.13 初版）：16 个测试文件 / 130 用例。
- 本轮 F 批次新增 `test/p9-immutability.test.mjs`（3 例：真实仓库 `--check`、临时仓库覆盖保护/偏移检测/scratch、acceptance 静态契约）与 `test/p10-integrity.test.mjs`（6 例：F2 基线/数量/假通过/工具 + F 文档），**合计 18 个文件 / 139 用例**；`changeLog` 已记录原因（F1/F2 回归用例）。
- `acceptance` 的 `testSummary` 应显示 `declared 139 / executed 139 / pass 139 / fail 0 / skipped 0 / baseline 139 / match true`。

## 5. 已验证 / 未验证 / 遗留

- **已验证**：上述 6 例 + 既有 p8 的 E2 测试通过；`node --test` 总数 139、0 skipped；`acceptance` 的 `tests` 步骤与基线比对逻辑可用（见 `CUMULATIVE-REVIEW-F.md` 实际输出）。
- **未验证**：基线工具“运行测试自动解析总数”的路径在真实变更时使用（本轮用 `--total` 与 dry-run 验证，未实际自动运行全量测试解析）；未测试并发修改 baseline 的竞争情况。
- **遗留/注意**：基线是“精确值”策略——任何测试增删或矩阵参数变化（如 p3 场景数变化）都会改变总数，必须通过 `--reason` 更新基线，属于有意设计；`helpers.mjs` 不在基线文件清单中（其变化通过测试行为体现）。
