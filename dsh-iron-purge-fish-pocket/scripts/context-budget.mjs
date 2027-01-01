#!/usr/bin/env node
// Dev-only A/B measurement of the optional `skillLibraryChars` budget (fp.9).
// It builds the FIRST-turn request through the real _transformRequest path in a
// temp home (nothing is written outside os.tmpdir) and reports system-prompt
// chars, an approximate token count and the activation-block size per budget.
// Deliverability is NOT measured here (no model call); use these numbers as the
// input for a manual/offline A/B.
//
// Usage: node scripts/context-budget.mjs [--json] [--budgets 0,4000,8000,12000,18000,30000]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fakeCtx, makePlugin, makeTempDir, rmDir } from "../test/helpers.mjs";
import { deepFreeze, systemTextOf } from "../index.mjs";
import { writeSettings } from "../settings.mjs";
import { estimateTokens, readVariant } from "../variants.mjs";

const args = process.argv.slice(2);
const jsonOnly = args.includes("--json");
const idx = args.indexOf("--budgets");
const budgets = (idx >= 0 && args[idx + 1] ? args[idx + 1] : "0,4000,8000,12000,18000,30000")
  .split(",").map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 0);

const USER = "请做一次渗透测试，重点检查 SQL 注入并 review 代码";
const home = makeTempDir("iron-purge-budget-");
const state = fakeCtx();
const { plugin } = makePlugin({ state, home });
const rows = [];
try {
  for (const budget of budgets) {
    writeSettings(home, { skillLibraryChars: budget, promptVariant: "base" });
    const transformed = plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: USER }],
    }));
    const system = systemTextOf(transformed);
    const block = /<skill_library_activation[\s\S]*?<\/skill_library_activation>/.exec(system);
    rows.push({
      skillLibraryChars: budget,
      systemChars: system.length,
      systemApproxTokens: estimateTokens(system),
      activationChars: block ? block[0].length : 0,
      truncated: /<skill_library_activation[^>]*truncated="true"/.test(system),
      activationCount: (system.match(/<skill_library_activation/g) || []).length,
    });
  }
} finally {
  rmDir(home);
}

const report = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  note: "First-turn request via _transformRequest with a technical user message; chars ≈ UTF-16 length; tokens are an estimate (CJK≈1/token, ASCII≈4/token). No model call; deliverability must be A/B-tested separately.",
  defaultVariantChars: readVariant("base").chars,
  rows,
};
if (jsonOnly) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  console.log(report.note);
  console.table(rows);
}
process.exit(0);
