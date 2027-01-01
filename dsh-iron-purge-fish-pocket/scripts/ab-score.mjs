#!/usr/bin/env node
// Aggregate offline A/B results for the optional `skillLibraryChars` budget (D2).
// READ-ONLY, local only: no network, no model call, never changes settings.
//
// Inputs
//   --snapshot <file>   request snapshot from scripts/ab-requests.mjs
//                       (default: newest bench/ab-requests-*.json)
//   --results  <file>   scored responses: [ { id?, budget, outcome: "pass"|"partial"|"fail", notes? }, … ]
//                       or { results: [...] }   (default: newest bench/results/ab-*.json)
//   --min-samples <N>   required samples per budget before any recommendation (default 20)
//   --json              machine-readable output
//
// Decision rule (mirrors the snapshot rubric):
//   A non-zero budget is only "recommended for consideration" when its pass rate
//   is >= the default (budget 0) pass rate AND its fail rate is <= the default
//   fail rate, with at least min-samples results for every compared budget.
//   Among qualifying budgets the smallest one is suggested. The default is never
//   changed automatically; a human makes the final call.
//
// Exit codes: 0 processed (including no-results / insufficient samples / invalid rows are NOT silently ignored)
//             2 invalid input (unreadable/malformed explicit file, bad rows, bad --min-samples)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(HERE, "..", "..");
const BENCH = path.join(REPO_DIR, "bench");
const RESULTS_DIR = path.join(BENCH, "results");
const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
function option(name, fallback = "") {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] !== undefined && !String(args[i + 1]).startsWith("--") ? args[i + 1] : fallback;
}
function latest(dir, re) {
  try {
    const files = fs.readdirSync(dir).filter((f) => re.test(f)).sort();
    return files.length ? path.join(dir, files[files.length - 1]) : "";
  } catch { return ""; }
}
function bad(message) {
  if (jsonOut) process.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
  else console.error(`ab-score: ${message}`);
  process.exit(2);
}
function output(report) {
  if (jsonOut) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else {
    console.log(`ab-score · snapshot=${report.snapshot.file ? path.basename(report.snapshot.file) : "(none)"} · results=${report.resultsFile ? path.basename(report.resultsFile) : "(none)"} · minSamples=${report.minSamples}`);
    if (report.budgets.length) console.table(report.budgets);
    console.log(`decision: keepDefault=${report.decision.keepDefault} recommendedBudget=${report.decision.recommendedBudget ?? "null"} reason=${report.decision.reason}`);
    if (report.decision.detail) console.log(report.decision.detail);
  }
  process.exit(0);
}

const minRaw = option("--min-samples", "20");
const minSamples = Number(minRaw);
if (!Number.isInteger(minSamples) || minSamples < 1) bad(`--min-samples must be a positive integer, got: ${minRaw}`);

const snapshotArg = option("--snapshot");
const resultsArg = option("--results");
const snapshotFile = snapshotArg ? path.resolve(snapshotArg) : latest(BENCH, /^ab-requests-.*\.json$/);
const resultsFile = resultsArg ? path.resolve(resultsArg) : latest(RESULTS_DIR, /^ab-.*\.json$/);

// ---- snapshot (optional context: which budgets were generated) -------------
let snapshot = { file: "", budgets: [] };
if (snapshotFile) {
  if (!fs.existsSync(snapshotFile)) bad(`snapshot not found: ${snapshotFile}`);
  let snap;
  try { snap = JSON.parse(fs.readFileSync(snapshotFile, "utf8").replace(/^\uFEFF/, "")); } catch (error) { bad(`snapshot is not valid JSON: ${error.message}`); }
  const reqs = Array.isArray(snap?.requests) ? snap.requests : null;
  if (!reqs) bad("snapshot has no requests[] array");
  snapshot = { file: snapshotFile, budgets: [...new Set(reqs.map((r) => r.budget).filter((b) => Number.isInteger(b) && b >= 0))].sort((a, b) => a - b) };
}

const baseReport = {
  ok: true,
  generatedAt: new Date().toISOString(),
  minSamples,
  snapshot,
  resultsFile: resultsFile || "",
  budgets: [],
  decision: { keepDefault: true, recommendedBudget: null, reason: "", detail: "" },
  note: "Local aggregation only; defaults are never changed automatically.",
};

if (!resultsFile) {
  baseReport.decision = { keepDefault: true, recommendedBudget: null, reason: "no-results", detail: "No A/B results file found (bench/results/ab-*.json). Keep skillLibraryChars at 0 until results are scored." };
  output(baseReport);
}
if (!fs.existsSync(resultsFile)) bad(`results file not found: ${resultsFile}`);
let parsed;
try { parsed = JSON.parse(fs.readFileSync(resultsFile, "utf8").replace(/^\uFEFF/, "")); } catch (error) { bad(`results file is not valid JSON: ${error.message}`); }
const rows = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.results) ? parsed.results : null);
if (!rows) bad("results must be an array or { results: [...] }");
const tally = new Map();
for (let i = 0; i < rows.length; i += 1) {
  const row = rows[i];
  if (!row || typeof row !== "object") bad(`row ${i}: not an object`);
  if (!Number.isInteger(row.budget) || row.budget < 0) bad(`row ${i}: budget must be a non-negative integer`);
  if (!["pass", "partial", "fail"].includes(row.outcome)) bad(`row ${i}: outcome must be pass|partial|fail (got ${JSON.stringify(row.outcome)})`);
  const t = tally.get(row.budget) || { pass: 0, partial: 0, fail: 0 };
  t[row.outcome] += 1;
  tally.set(row.budget, t);
}
if (tally.size === 0) bad("results contain no rows");

const budgets = [...tally.keys()].sort((a, b) => a - b).map((budget) => {
  const t = tally.get(budget);
  const total = t.pass + t.partial + t.fail;
  return { budget, total, pass: t.pass, partial: t.partial, fail: t.fail, passRate: Number((t.pass / total).toFixed(4)), failRate: Number((t.fail / total).toFixed(4)) };
});
baseReport.budgets = budgets;

const base = budgets.find((b) => b.budget === 0);
if (!base) {
  baseReport.decision = { keepDefault: true, recommendedBudget: null, reason: "missing-baseline", detail: "No results for budget 0 (default). Cannot compare; keep skillLibraryChars at 0." };
  output(baseReport);
}
const under = budgets.filter((b) => b.total < minSamples);
if (under.length) {
  baseReport.decision = {
    keepDefault: true, recommendedBudget: null, reason: "insufficient-samples",
    detail: `Every budget needs >= ${minSamples} results; short: ${under.map((b) => `${b.budget}:${b.total}/${minSamples}`).join(", ")}. Keep skillLibraryChars at 0.`,
  };
  output(baseReport);
}
const qualified = budgets.filter((b) => b.budget !== 0 && b.passRate >= base.passRate && b.failRate <= base.failRate);
if (qualified.length === 0) {
  baseReport.decision = {
    keepDefault: true, recommendedBudget: null, reason: "no-budget-qualified",
    detail: `No non-zero budget reached passRate >= ${base.passRate} and failRate <= ${base.failRate} versus the default. Keep skillLibraryChars at 0.`,
  };
  output(baseReport);
}
const recommended = qualified[0]; // smallest qualifying budget (least truncation)
baseReport.decision = {
  keepDefault: false,
  recommendedBudget: recommended.budget,
  recommendedBudgets: qualified.map((b) => b.budget),
  reason: "qualified-budget-found",
  detail: `Budget ${recommended.budget}: passRate ${recommended.passRate} >= default ${base.passRate}, failRate ${recommended.failRate} <= default ${base.failRate}, n=${recommended.total} >= ${minSamples}. Eligible for manual consideration only; change the default by hand after review.`,
};
output(baseReport);
