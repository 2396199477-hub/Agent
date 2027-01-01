// P10 batch tests (F2 + F3 docs):
//   F2 — test-file/quantity baseline, deletion & unexpected-change detection,
//        existing fail/skip/cancelled/todo checks, baseline updater requires a reason.
//   F3 — maintenance-batch documentation & fp.13 version freeze.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  validateTestBaseline, validateTestCount, validateStep, parseNodeTestSummary,
} from "../scripts/acceptance-lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const TEST_DIR = path.join(PLUGIN_DIR, "test");
const BASELINE_PATH = path.join(TEST_DIR, "test-baseline.json");
const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");
const actualTestFiles = fs.readdirSync(TEST_DIR).filter((f) => f.endsWith(".test.mjs")).sort();

test("F2: test/test-baseline.json is consistent with the files on disk and records change reasons", () => {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  const verdict = validateTestBaseline(baseline, actualTestFiles);
  assert.equal(verdict.ok, true, verdict.reason);
  assert.ok(Number.isInteger(baseline.totalTests) && baseline.totalTests >= 1);
  assert.deepEqual([...baseline.testFiles].sort(), actualTestFiles, "baseline lists exactly the *.test.mjs files on disk");
  assert.ok(Array.isArray(baseline.changeLog) && baseline.changeLog.length >= 1);
  for (const entry of baseline.changeLog) {
    assert.equal(typeof entry.reason, "string");
    assert.ok(entry.reason.trim().length > 0, "every changeLog entry has a reason");
  }
});

test("F2: validateTestBaseline rejects removed or unregistered files, missing baseline, zero total, missing reasons", () => {
  const base = { totalTests: 100, testFiles: ["a.test.mjs", "b.test.mjs"], changeLog: [{ reason: "initial" }] };
  assert.equal(validateTestBaseline(base, ["a.test.mjs", "b.test.mjs"]).ok, true);

  const deleted = validateTestBaseline(base, ["a.test.mjs"]);
  assert.equal(deleted.ok, false);
  assert.deepEqual(deleted.missing, ["b.test.mjs"]);
  assert.match(deleted.reason, /missing vs baseline/);

  const added = validateTestBaseline(base, ["a.test.mjs", "b.test.mjs", "c.test.mjs"]);
  assert.equal(added.ok, false);
  assert.deepEqual(added.unexpected, ["c.test.mjs"]);
  assert.match(added.reason, /unregistered test file/);

  assert.equal(validateTestBaseline(null, ["a.test.mjs"]).ok, false, "missing baseline");
  assert.equal(validateTestBaseline({ ...base, totalTests: 0 }, ["a.test.mjs", "b.test.mjs"]).ok, false, "zero total");
  assert.equal(validateTestBaseline({ ...base, totalTests: 1.5 }, ["a.test.mjs", "b.test.mjs"]).ok, false, "non-integer total");
  assert.equal(validateTestBaseline({ ...base, testFiles: [] }, []).ok, false, "empty file list");
  assert.equal(validateTestBaseline({ ...base, changeLog: [] }, ["a.test.mjs", "b.test.mjs"]).ok, false, "empty changeLog");
  assert.equal(validateTestBaseline({ ...base, changeLog: [{ reason: "   " }] }, ["a.test.mjs", "b.test.mjs"]).ok, false, "blank reason");
});

test("F2: validateTestCount flags decreases and unrecorded increases; equal counts pass", () => {
  const baseline = { totalTests: 100 };
  assert.equal(validateTestCount({ tests: 100, pass: 100, fail: 0, skipped: 0 }, baseline).ok, true);
  const down = validateTestCount({ tests: 99, pass: 99, fail: 0, skipped: 0 }, baseline);
  assert.equal(down.ok, false);
  assert.match(down.reason, /decreased/);
  const up = validateTestCount({ tests: 101, pass: 101, fail: 0, skipped: 0 }, baseline);
  assert.equal(up.ok, false);
  assert.match(up.reason, /update test\/test-baseline\.json with a changeLog reason/);
  assert.equal(validateTestCount(null, baseline).ok, false);
  assert.equal(validateTestCount({ tests: 100 }, null).ok, false);
});

test("F2: fail/skip/cancelled/todo checks remain enforced on the node:test summary", () => {
  const mk = ({ tests = 10, pass = 10, fail = 0, skipped = 0, cancelled = 0, todo = 0 } = {}) =>
    `ℹ tests ${tests}\nℹ pass ${pass}\nℹ fail ${fail}\nℹ skipped ${skipped}\nℹ cancelled ${cancelled}\nℹ todo ${todo}\n`;
  assert.equal(validateStep("tests", 0, mk()).ok, true);
  assert.equal(parseNodeTestSummary(mk())?.executed, 10);
  assert.equal(validateStep("tests", 0, mk({ fail: 1, pass: 9 })).ok, false);
  assert.equal(validateStep("tests", 0, mk({ skipped: 1, pass: 9 })).ok, false);
  assert.equal(validateStep("tests", 0, mk({ cancelled: 1, pass: 9 })).ok, false);
  assert.equal(validateStep("tests", 0, mk({ todo: 1, pass: 9 })).ok, false);
  assert.equal(validateStep("tests", 0, mk({ tests: 10, skipped: 2, pass: 8 })).ok, false, "skipped tests never count as pass");
});

test("F2: test-baseline helper rejects manual --total (F2-R) and uses green-run validation + atomic replace", () => {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  const before = fs.readFileSync(BASELINE_PATH, "utf8");
  const helper = path.join(PLUGIN_DIR, "scripts", "test-baseline.mjs");
  let r = spawnSync(process.execPath, [helper, "--total", String(baseline.totalTests - 1), "--dry-run"], { cwd: PLUGIN_DIR, encoding: "utf8" });
  assert.equal(r.status, 2, `${r.stdout}\n${r.stderr}`, "manual totals are never accepted");
  assert.match(r.stdout + r.stderr, /--total is not supported/);
  r = spawnSync(process.execPath, [helper, "--not-a-flag"], { cwd: PLUGIN_DIR, encoding: "utf8" });
  assert.equal(r.status, 2, "unknown arguments are rejected");
  assert.match(r.stdout + r.stderr, /unknown argument/);
  // Never invoke the full suite from inside the suite itself (would recurse);
  // the real green update / dry-run paths are exercised against an isolated
  // mini plugin in p11, and the helper's mechanism is asserted statically here.
  const helperSrc = fs.readFileSync(helper, "utf8");
  assert.ok(helperSrc.includes('validateStep("tests"'), "baseline tool reuses the strict tests-step validation");
  assert.ok(helperSrc.includes("delete childEnv.NODE_TEST_CONTEXT"), "nested node --test runs as a top-level test process");
  assert.ok(helperSrc.includes('fs.openSync(tmp, "wx")') && helperSrc.includes("fs.renameSync(tmp, FILE)"), "atomic temp-file + rename update");
  assert.equal(fs.readFileSync(BASELINE_PATH, "utf8"), before, "no invocation above modified the baseline");
});

test("F3/F docs: maintenance batch F documents exist; fp.13 version is frozen; git conclusion corrected in docs", () => {
  assert.match(PKG.version, /^0\.3\.0-fp\.\d+$/, "plugin version is a valid fp.N release (F/F-R were maintenance-only; later G batch bumps to fp.14)");
  for (const doc of ["TASK-F1-ARCHIVE-IMMUTABILITY.md", "TASK-F2-TEST-INTEGRITY.md", "TASK-F3-GIT-VERSION.md", "CUMULATIVE-REVIEW-F.md"]) {
    assert.equal(fs.existsSync(path.join(REPO_DIR, "docs", doc)), true, `${doc} exists`);
  }
  const baselineDoc = read(REPO_DIR, "docs", "DEVICE-BASELINE.md");
  assert.ok(baselineDoc.includes("工程维护批次"), "DEVICE-BASELINE distinguishes maintenance batches from release versions");
  assert.ok(baselineDoc.includes("hermes"), "DEVICE-BASELINE records the Hermes bundled Git path");
  const e1 = read(REPO_DIR, "docs", "TASK-E1-PRIVACY-GIT.md");
  assert.ok(e1.includes("hermes") && e1.includes("修正"), "E1 doc carries the corrected Git conclusion");
  const f = read(REPO_DIR, "docs", "CUMULATIVE-REVIEW-F.md");
  for (const needle of ["F1", "F2", "F3", "已验证", "未验证", "遗留"]) assert.ok(f.includes(needle), `CUMULATIVE-REVIEW-F includes ${needle}`);
  for (const doc of ["TASK-F1R-ARCHIVE-FIX.md", "TASK-F2R-BASELINE-FIX.md", "CUMULATIVE-REVIEW-F-R.md"]) {
    assert.equal(fs.existsSync(path.join(REPO_DIR, "docs", doc)), true, `${doc} exists`);
  }
  const f1r = read(REPO_DIR, "docs", "TASK-F1R-ARCHIVE-FIX.md");
  for (const needle of ["复现", "排他创建", "canonicalish", "exit 2", "跨"]) assert.ok(f1r.includes(needle), `TASK-F1R includes ${needle}`);
  const f2r = read(REPO_DIR, "docs", "TASK-F2R-BASELINE-FIX.md");
  for (const needle of ["复现", "--total", "exit 4", "exit 5", "原子", "renameSync"]) assert.ok(f2r.includes(needle), `TASK-F2R includes ${needle}`);
  const fr = read(REPO_DIR, "docs", "CUMULATIVE-REVIEW-F-R.md");
  for (const needle of ["F1-R", "F2-R", "独立复现", "仍未验证", "原有测试", "147", "11083301f96c7a80764dcef5a2a83df7a01adea08ee13c2ff3f8d8a412b9f486", "5ed4cf37de0341616b45b43ab589b395e1c106e14ec6250dc2dd43e62a33fb8c"]) {
    assert.ok(fr.includes(needle), `CUMULATIVE-REVIEW-F-R includes ${needle}`);
  }
  for (const needle of ["硬链接", "补充收尾", "bfc295b6999ce5b75cccfb8c1f419a6f7498e397c22a4cee22de14080c97ec64", "152", "p12-alias-guard"]) {
    assert.ok(fr.includes(needle), `CUMULATIVE-REVIEW-F-R supplement includes ${needle}`);
  }
  assert.equal(fs.existsSync(path.join(REPO_DIR, "docs", "TASK-F1R2-ALIAS-FIX.md")), true, "TASK-F1R2-ALIAS-FIX.md exists");
  const f1r2 = read(REPO_DIR, "docs", "TASK-F1R2-ALIAS-FIX.md");
  for (const needle of ["硬链接", "lstatSync", "openSync(outPath, \"wx\")", "exit 3", "147 → 152", "复现"]) assert.ok(f1r2.includes(needle), `TASK-F1R2 includes ${needle}`);
});
