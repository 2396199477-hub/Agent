#!/usr/bin/env node
// Maintain test/test-baseline.json after an INTENTIONAL test change (F2/F2-R).
//
// The new total is ALWAYS derived from a real run of the whole test suite and
// only accepted when that run is fully green:
//   exit code 0 · summary parseable · tests > 0 · fail = 0 · skipped = 0 ·
//   cancelled = 0 · todo = 0 · pass = tests = executed.
// Anything else refuses the update and leaves the existing baseline file
// byte-for-byte untouched. Manual totals (--total) are NOT accepted.
// The new baseline is written to a same-directory temp file (exclusive create),
// fsync'ed, read back and validated, then moved into place with an atomic rename.
//
// Usage: node scripts/test-baseline.mjs [--reason "why"] [--dry-run] [--json]
// Exit: 0 success or unchanged · 2 usage / unreadable baseline ·
//       3 change without --reason · 4 test run not fully green / unparseable ·
//       5 atomic write failed (original file untouched)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateStep } from "./acceptance-lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const TEST_DIR = path.join(PLUGIN_DIR, "test");
const FILE = path.join(TEST_DIR, "test-baseline.json");
const args = process.argv.slice(2);
const opts = { reason: "", dryRun: false, json: false };
function usage(message, code = 2) {
  if (opts.json) process.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
  else console.error(`test-baseline: ${message}`);
  process.exit(code);
}
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === "--dry-run") opts.dryRun = true;
  else if (a === "--json") opts.json = true;
  else if (a === "--reason") {
    const v = args[i + 1];
    if (opts.reason || v === undefined || v === "" || v.startsWith("--")) usage("--reason requires a non-empty explanation value");
    opts.reason = v.trim();
    i += 1;
  } else if (a === "--total") {
    usage("--total is not supported: the baseline total must come from a real, fully passing test run");
  } else {
    usage(`unknown argument: ${a}`);
  }
}
const emit = (obj, lines, code) => {
  if (opts.json) process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
  else if (code !== 0) for (const line of lines) console.error(line);
  else for (const line of lines) console.log(line);
  process.exit(code);
};

const files = fs.readdirSync(TEST_DIR).filter((f) => f.endsWith(".test.mjs")).sort();
if (files.length === 0) emit({ ok: false, error: "no *.test.mjs files found" }, ["test-baseline: refusing update — no *.test.mjs files found; existing baseline file left untouched"], 4);
// Zero-test guard: an empty/comment-only test file is counted by node:test as
// one trivially passing entry, so reject files that declare no test()/it().
const emptyFiles = files.filter((f) => !/\b(?:test|it)\s*\(/.test(fs.readFileSync(path.join(TEST_DIR, f), "utf8")));
if (emptyFiles.length > 0) {
  emit({ ok: false, error: `test file(s) declare no tests: ${emptyFiles.join(", ")}` },
    [`test-baseline: refusing update — test file(s) declare no tests (zero-test guard): ${emptyFiles.join(", ")}`, "test-baseline: existing baseline file left untouched"], 4);
}

let rawOld = null;
let old = null;
if (fs.existsSync(FILE)) {
  try { rawOld = fs.readFileSync(FILE); old = JSON.parse(rawOld.toString("utf8").replace(/^\uFEFF/, "")); } catch {
    usage("existing test/test-baseline.json is unreadable; refusing to overwrite it", 2);
  }
}

// Run the whole suite; the result is authoritative.
const childEnv = { ...process.env, IRON_PURGE_ACCEPTANCE_CHILD: "1" };
delete childEnv.NODE_TEST_CONTEXT; // a nested node --test must run as a normal top-level test process
const run = spawnSync(process.execPath, ["--test", ...files.map((f) => path.join("test", f))], {
  cwd: PLUGIN_DIR,
  encoding: "utf8",
  env: childEnv,
  maxBuffer: 32 * 1024 * 1024,
  timeout: 180000,
});
if (run.error) emit({ ok: false, error: `failed to execute the test runner: ${run.error.message}` }, [`test-baseline: refusing update — test runner error: ${run.error.message}`], 4);
const output = `${run.stdout || ""}\n${run.stderr || ""}`;
const verdict = validateStep("tests", run.status === null ? -1 : run.status, output);
if (!verdict.ok || !verdict.counts) {
  emit({ ok: false, error: verdict.reason || `exit ${run.status}`, counts: verdict.counts || null },
    [`test-baseline: refusing update — the test run is not fully green: ${verdict.reason || `exit ${run.status}`}`, "test-baseline: existing baseline file left untouched"], 4);
}
const counts = verdict.counts;
if (run.status !== 0 || counts.tests <= 0 || counts.fail !== 0 || counts.skipped !== 0 || counts.cancelled !== 0 || counts.todo !== 0 || counts.pass !== counts.tests || counts.executed !== counts.pass) {
  emit({ ok: false, error: "test summary failed the strict green-run check", counts }, ["test-baseline: refusing update — strict green-run check failed", "test-baseline: existing baseline file left untouched"], 4);
}
const total = counts.tests;

const oldFiles = Array.isArray(old?.testFiles) ? old.testFiles : [];
const added = files.filter((f) => !oldFiles.includes(f));
const removed = oldFiles.filter((f) => !files.includes(f));
const changed = !old || old.totalTests !== total || added.length > 0 || removed.length > 0;
if (changed && !opts.reason) {
  emit({ ok: false, error: "change without --reason is refused", totalBefore: old?.totalTests ?? null, totalAfter: total, added, removed },
    [`test-baseline: refusing to change the baseline without --reason "..." (document why tests were added/removed)`], 3);
}
const entry = {
  date: new Date().toISOString().slice(0, 10),
  reason: opts.reason || "baseline initialisation",
  totalBefore: old?.totalTests ?? null,
  totalAfter: total,
  filesAdded: added,
  filesRemoved: removed,
};
const next = {
  schema: 1,
  updatedAt: new Date().toISOString(),
  totalTests: total,
  testFiles: files,
  changeLog: [...(Array.isArray(old?.changeLog) ? old.changeLog : []), ...(changed ? [entry] : [])],
};
const summaryObj = { ok: true, changed, dryRun: opts.dryRun, totalTests: total, files: files.length, added, removed, changeLog: next.changeLog.length, counts };

if (!changed) {
  emit({ ...summaryObj, unchanged: true }, [`test-baseline: unchanged · totalTests ${total} · files ${files.length} · fail=0 skipped=0 cancelled=0 todo=0`], 0);
}
if (opts.dryRun) {
  emit({ ...summaryObj, wouldChange: true },
    [`test-baseline: would change · totalTests ${old?.totalTests ?? "(none)"} → ${total} · files ${oldFiles.length} → ${files.length}`, ...(added.length ? [`  added: ${added.join(", ")}`] : []), ...(removed.length ? [`  removed: ${removed.join(", ")}`] : []), `  reason: ${entry.reason}`], 0);
}

// Atomic update: exclusive temp file in the same directory → fsync → read-back
// validation → rename over the original. Any failure removes the temp file and
// leaves the original bytes untouched.
const data = `${JSON.stringify(next, null, 2)}\n`;
const tmp = path.join(TEST_DIR, `.test-baseline.${process.pid}.${Date.now()}.tmp`);
let fd = null;
try {
  fd = fs.openSync(tmp, "wx");
  fs.writeFileSync(fd, data, "utf8");
  fs.fsyncSync(fd);
  fs.closeSync(fd);
  fd = null;
  const readBack = JSON.parse(fs.readFileSync(tmp, "utf8"));
  if (readBack.totalTests !== total || !Array.isArray(readBack.testFiles) || readBack.testFiles.length !== files.length) throw new Error("read-back verification failed");
  fs.renameSync(tmp, FILE);
} catch (error) {
  if (fd !== null) { try { fs.closeSync(fd); } catch { /* best effort */ } }
  try { fs.rmSync(tmp, { force: true }); } catch { /* best effort */ }
  emit({ ok: false, error: `atomic update failed: ${error.message}` }, [`test-baseline: update failed: ${error.message}; original baseline left untouched`], 5);
}

emit({ ...summaryObj, updated: true },
  [`test-baseline: updated · totalTests ${old?.totalTests ?? "(none)"} → ${total} · files ${oldFiles.length} → ${files.length}`,
   ...(added.length ? [`  added: ${added.join(", ")}`] : []), ...(removed.length ? [`  removed: ${removed.join(", ")}`] : []), `  reason: ${entry.reason}`, `  checks: fail=0 skipped=0 cancelled=0 todo=0 tests=${counts.tests} pass=${counts.pass} executed=${counts.executed}`], 0);
