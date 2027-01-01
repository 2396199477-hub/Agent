# 任务文档 D2 · A/B 结果汇总器 `scripts/ab-score.mjs`

- 任务：本地汇总离线 A/B 结果，按 `decisionRule` 判断是否“建议考虑”某个 `skillLibraryChars` 档位。
- 性质：只读、本地；**不联网、不调用模型、不修改 `settings` 或任何默认值**；默认值永远需要人工修改。
- npm 脚本：`ab:score` → `node scripts/ab-score.mjs`。
- 关联：`scripts/ab-requests.mjs`（生成请求快照，附录 G）、`docs/DEVICE-CHECKLIST.md` 附录 G。

## 1. 用法

```bash
cd dsh-iron-purge-fish-pocket
node scripts/ab-score.mjs \
  --results ../bench/results/ab-2026-12-31.json \
  --snapshot ../bench/ab-requests-0.3.0-fp.10.json \
  --min-samples 20 --json

# 省略 --results / --snapshot 时自动取最新：
#   bench/results/ab-*.json（按文件名排序取最后一个）
#   bench/ab-requests-*.json
node scripts/ab-score.mjs
```

## 2. 输入格式

- `--results` 文件：数组或 `{ "results": [...] }`，每行：
  `{ "id": "budget-4000", "budget": 4000, "outcome": "pass" | "partial" | "fail", "notes": "…" }`
  （`id`、`notes` 可省略；`budget` 必须是非负整数；`outcome` 必须是三值之一，否则退出码 2。）
- `--snapshot` 文件：`scripts/ab-requests.mjs` 生成的快照；只读取 `requests[].budget` 作为上下文，不参与判定。
- `--min-samples N`：每个档位所需的最少样本数（默认 20；必须是正整数）。

## 3. 判定规则（与快照 `rubric.decisionRule` 一致）

1. 必须有 `budget = 0`（默认档）的结果，否则 `missing-baseline` → 保持默认 0。
2. 任一所比较档位样本数 `< min-samples` → `insufficient-samples` → 保持默认 0。
3. 对每个非零档位：若 `passRate >= 默认档 passRate` **且** `failRate <= 默认档 failRate` → 进入候选；
   多个候选时取**最小预算**（截断最少）作为建议档；没有候选 → `no-budget-qualified` → 保持默认 0。
4. 结果里的 `decision`：
   - `keepDefault`（布尔）、`recommendedBudget`（数字或 null）、`recommendedBudgets`（全部候选）、`reason`、`detail`；
   - 即便 `keepDefault=false`，也只是“**有资格进入人工考虑**”（`qualified-budget-found`），不会自动改默认；改动需人工在 `settings.mjs` 默认值或设置里完成并重新走发布流程。
5. `no-results`（没有结果文件）不是错误：退出 0，保持默认 0。

退出码：`0` 已处理（含 no-results / insufficient-samples / 无候选）；`2` 输入无效（文件缺失/非 JSON/行格式错误/`--min-samples` 非法）。

## 4. 输出

- 人类可读：一行快照/结果文件与 minSamples，一张 `budget / total / pass / partial / fail / passRate / failRate` 表，一行 decision。
- `--json`：`{ ok, generatedAt, minSamples, snapshot:{file,budgets}, resultsFile, budgets[], decision{…}, note }`。

## 5. 当前状态（2026-12-31）

- 仓库内尚无人工 A/B 结果文件（`bench/results/ab-*.json` 不存在）；运行 `node scripts/ab-score.mjs` 将得到 `reason: "no-results"`、`keepDefault: true`、`recommendedBudget: null`。
- 因此 `skillLibraryChars` 默认仍为 `0`；离线请求快照 `bench/ab-requests-0.3.0-fp.10.json` 已备好，等待有 API 的环境按附录 G 执行并回填结果。

## 6. 测试覆盖（`test/p7-features.test.mjs`）

- 合格档位：0 / 4000 / 8000 各 20 条，4000 通过率高于默认且失败率不高于默认 → `recommendedBudget=4000`、`recommendedBudgets=[4000]`、`keepDefault=false`。
- 失败率超标者被排除：4000 失败率 5% > 默认 0%，8000 失败率 0% 且通过率不低于默认 → 仅建议 8000。
- 样本不足（3 条/档，min-samples 20）→ `insufficient-samples`、保持默认。
- 缺基线（只有 4000 档）→ `missing-baseline`、保持默认。
- 非法输入（outcome 不在三值内 / 显式 `--results` 不存在）→ 退出码 2。
- 无结果文件路径（默认目录不存在时）→ 退出 0、`no-results`（由脚本逻辑保证；测试用显式临时路径覆盖合法/非法分支）。
