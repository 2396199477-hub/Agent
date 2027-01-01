// P7 batch tests (D1/D2/D3):
//   D1 real-device run record (user-reported overall smoke) is accurately reflected in docs
//   D2 scripts/ab-score.mjs — local A/B result aggregation and decision rules
//   D3 docs/TEST-EVIDENCE.md — evidence index
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeTempDir, rmDir } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const SCORE = path.join(PLUGIN_DIR, "scripts", "ab-score.mjs");
const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");

function runScore(args) {
  const r = spawnSync(process.execPath, [SCORE, ...args], { encoding: "utf8" });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not json */ }
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
}

function makeRows(byBudget) {
  const rows = [];
  for (const [budget, counts] of Object.entries(byBudget)) {
    for (const outcome of ["pass", "partial", "fail"]) {
      for (let i = 0; i < (counts[outcome] || 0); i += 1) rows.push({ id: `budget-${budget}-${outcome}-${i}`, budget: Number(budget), outcome });
    }
  }
  return rows;
}

function fixture(byBudget) {
  const tmp = makeTempDir("iron-purge-ab-score-");
  const snapshot = path.join(tmp, "snapshot.json");
  const results = path.join(tmp, "ab-test.json");
  fs.writeFileSync(snapshot, JSON.stringify({ requests: [{ budget: 0 }, { budget: 4000 }, { budget: 8000 }] }));
  fs.writeFileSync(results, JSON.stringify(makeRows(byBudget)));
  return { tmp, snapshot, results };
}

// ============================================================ D2: ab-score
test("D2 ab-score: smallest budget that meets both pass-rate and fail-rate rules is recommended (default stays manual)", () => {
  const f = fixture({
    0: { pass: 15, partial: 5 },
    4000: { pass: 16, partial: 4 },
    8000: { pass: 10, partial: 10 },
  });
  try {
    const r = runScore(["--results", f.results, "--snapshot", f.snapshot, "--min-samples", "20", "--json"]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.decision.keepDefault, false);
    assert.equal(r.json.decision.recommendedBudget, 4000);
    assert.deepEqual(r.json.decision.recommendedBudgets, [4000]);
    assert.equal(r.json.decision.reason, "qualified-budget-found");
    assert.match(r.json.decision.detail, /manual consideration only/i);
    const row = r.json.budgets.find((b) => b.budget === 4000);
    assert.deepEqual({ total: row.total, pass: row.pass, partial: row.partial, fail: row.fail, passRate: row.passRate, failRate: row.failRate }, { total: 20, pass: 16, partial: 4, fail: 0, passRate: 0.8, failRate: 0 });
    assert.deepEqual(r.json.snapshot.budgets, [0, 4000, 8000]);
    assert.equal(r.json.minSamples, 20);
  } finally { rmDir(f.tmp); }
});

test("D2 ab-score: a higher pass rate with a worse fail rate is disqualified; a safer budget wins", () => {
  const f = fixture({
    0: { pass: 18, partial: 2, fail: 0 },
    4000: { pass: 19, partial: 0, fail: 1 },   // pass 0.95 but fail 0.05 > default 0 → excluded
    8000: { pass: 18, partial: 2, fail: 0 },   // pass 0.90 >= 0.90, fail 0 <= 0 → qualifies
  });
  try {
    const r = runScore(["--results", f.results, "--snapshot", f.snapshot, "--json"]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.json.decision.recommendedBudget, 8000);
    assert.deepEqual(r.json.decision.recommendedBudgets, [8000]);
    const b4000 = r.json.budgets.find((b) => b.budget === 4000);
    assert.equal(b4000.failRate, 0.05);
  } finally { rmDir(f.tmp); }
});

test("D2 ab-score: insufficient samples or a missing default baseline keep skillLibraryChars at 0", () => {
  const small = fixture({ 0: { pass: 2, partial: 1 }, 4000: { pass: 3 }, 8000: { pass: 3 } });
  try {
    const r = runScore(["--results", small.results, "--snapshot", small.snapshot, "--json"]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.json.decision.keepDefault, true);
    assert.equal(r.json.decision.recommendedBudget, null);
    assert.equal(r.json.decision.reason, "insufficient-samples");
    assert.match(r.json.decision.detail, /20/);
  } finally { rmDir(small.tmp); }

  const noBase = fixture({ 4000: { pass: 20 }, 8000: { pass: 20 } });
  try {
    const r = runScore(["--results", noBase.results, "--snapshot", noBase.snapshot, "--json"]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.json.decision.keepDefault, true);
    assert.equal(r.json.decision.reason, "missing-baseline");
    assert.equal(r.json.decision.recommendedBudget, null);
  } finally { rmDir(noBase.tmp); }

  const worse = fixture({ 0: { pass: 18, partial: 2 }, 4000: { pass: 10, partial: 10 } });
  try {
    const r = runScore(["--results", worse.results, "--snapshot", worse.snapshot, "--json"]);
    assert.equal(r.json.decision.keepDefault, true);
    assert.equal(r.json.decision.reason, "no-budget-qualified");
  } finally { rmDir(worse.tmp); }
});

test("D2 ab-score: invalid rows / missing explicit files / bad --min-samples exit 2", () => {
  const tmp = makeTempDir("iron-purge-ab-score-bad-");
  try {
    const badRows = path.join(tmp, "bad.json");
    fs.writeFileSync(badRows, JSON.stringify([{ budget: 0, outcome: "ok" }]));
    let r = runScore(["--results", badRows, "--json"]);
    assert.equal(r.status, 2, r.stdout);
    assert.equal(r.json.ok, false);
    assert.match(r.json.error, /outcome/);

    const negativeBudget = path.join(tmp, "neg.json");
    fs.writeFileSync(negativeBudget, JSON.stringify([{ budget: -1, outcome: "pass" }]));
    assert.equal(runScore(["--results", negativeBudget, "--json"]).status, 2);

    r = runScore(["--results", path.join(tmp, "does-not-exist.json"), "--json"]);
    assert.equal(r.status, 2);
    assert.match(r.json.error, /not found/);

    const good = path.join(tmp, "good.json");
    fs.writeFileSync(good, JSON.stringify(makeRows({ 0: { pass: 20 } })));
    assert.equal(runScore(["--results", good, "--min-samples", "0", "--json"]).status, 2);

    const noRows = path.join(tmp, "empty.json");
    fs.writeFileSync(noRows, "[]");
    assert.equal(runScore(["--results", noRows, "--json"]).status, 2);
  } finally { rmDir(tmp); }
});

// ============================================================ D1 / D3 docs
test("D1: the real-device run record states the user-reported smoke pass without overclaiming per-item results", () => {
  const file = path.join(REPO_DIR, "docs", "DEVICE-RUN-REPORT-fp.11.md");
  assert.equal(fs.existsSync(file), true);
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes("真机测试了都没有报错，运行正常"), "quotes the user's report");
  assert.ok(text.includes("cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051"), "names the tested fp.11 archive hash");
  assert.ok(text.includes("待回填"), "marks per-item checklist as pending backfill");
  assert.ok(text.includes("证据等级"), "documents evidence level");
  for (const doc of ["README.md", "README.en.md"]) {
    assert.ok(read(REPO_DIR, doc).includes("DEVICE-RUN-REPORT-fp.11.md"), `${doc} links the device run report`);
  }
  assert.ok(read(REPO_DIR, "docs", "DEVICE-CHECKLIST.md").includes("2026-12-31 补记"), "checklist carries the device addendum");
});

test("D3: evidence index lists versions, hashes, reports and the device status; README links it", () => {
  const file = path.join(REPO_DIR, "docs", "TEST-EVIDENCE.md");
  assert.equal(fs.existsSync(file), true);
  const text = fs.readFileSync(file, "utf8");
  for (const version of ["0.3.0-fp.4", "0.3.0-fp.5", "0.3.0-fp.6", "0.3.0-fp.7", "0.3.0-fp.8", "0.3.0-fp.9", "0.3.0-fp.10", "0.3.0-fp.11", PKG.version]) {
    assert.ok(text.includes(version), `evidence index lists ${version}`);
  }
  for (const needle of ["cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051", "DEVICE-RUN-REPORT-fp.11.md", "CUMULATIVE-REVIEW-fp.12.md", "SELF-CHECK-REPORT-fp.7.md", "release-audit", "acceptance", "真机"]) {
    assert.ok(text.includes(needle), `evidence index includes ${needle}`);
  }
  assert.ok(read(REPO_DIR, "README.md").includes("docs/TEST-EVIDENCE.md"), "zh README links the evidence index");
  assert.ok(read(REPO_DIR, "README.en.md").includes("TEST-EVIDENCE.md"), "en README links the evidence index");
});
