// P8 batch tests (E1/E2/E3):
//   E1 repository privacy + git hygiene: privacy-audit script, .gitignore coverage,
//      redaction of local paths/user names in docs; synthetic history/repo negative cases.
//   E2 acceptance trust: node:test summary parsing and fake-pass rejection.
//   E3 device baseline: release/baselines/fp.11.json + docs/DEVICE-BASELINE.md rules.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseNodeTestSummary, validateStep } from "../scripts/acceptance-lib.mjs";
import { makeTempDir, rmDir, makeZip } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const PRIVACY = path.join(PLUGIN_DIR, "scripts", "privacy-audit.mjs");
const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");

function runPrivacy(args) {
  const r = spawnSync(process.execPath, [PRIVACY, ...args, "--json"], { encoding: "utf8" });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not json */ }
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
}

// ============================================================ E2: acceptance trust
test("E2: parseNodeTestSummary extracts declared/pass/fail/skipped and actual executed count", () => {
  const sample = "ℹ tests 10\nℹ suites 0\nℹ pass 8\nℹ fail 1\nℹ cancelled 0\nℹ skipped 1\nℹ todo 0\nℹ duration_ms 12.3\n";
  assert.deepEqual(parseNodeTestSummary(sample), { tests: 10, pass: 8, fail: 1, skipped: 1, cancelled: 0, todo: 0, executed: 9 });
  assert.equal(parseNodeTestSummary("all tests passed!\n"), null);
  assert.equal(parseNodeTestSummary("ℹ tests 5\nℹ pass 5\n"), null, "missing fail/skipped lines is not parseable");
  assert.deepEqual(parseNodeTestSummary("# tests 4\n# pass 4\n# fail 0\n# skipped 0\n"), { tests: 4, pass: 4, fail: 0, skipped: 0, cancelled: 0, todo: 0, executed: 4 });
});

test("E2: validateStep rejects fake passes for the tests step (exit 0 is not enough)", () => {
  const good = "ℹ tests 121\nℹ pass 121\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n";
  const ok = validateStep("tests", 0, good);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.counts, { tests: 121, pass: 121, fail: 0, skipped: 0, cancelled: 0, todo: 0, executed: 121 });
  assert.match(ok.summary, /declared=121 executed=121 pass=121 fail=0 skipped=0/);

  const cases = {
    "one failure": "ℹ tests 10\nℹ pass 9\nℹ fail 1\nℹ skipped 0\nℹ cancelled 0\nℹ todo 0\n",
    "one skipped": "ℹ tests 10\nℹ pass 9\nℹ fail 0\nℹ skipped 1\nℹ cancelled 0\nℹ todo 0\n",
    "pass count lower than tests": "ℹ tests 10\nℹ pass 9\nℹ fail 0\nℹ skipped 0\nℹ cancelled 0\nℹ todo 0\n",
    "zero tests": "ℹ tests 0\nℹ pass 0\nℹ fail 0\nℹ skipped 0\nℹ cancelled 0\nℹ todo 0\n",
    "cancelled": "ℹ tests 10\nℹ pass 9\nℹ fail 0\nℹ skipped 0\nℹ cancelled 1\nℹ todo 0\n",
    "todo": "ℹ tests 10\nℹ pass 10\nℹ fail 0\nℹ skipped 0\nℹ cancelled 0\nℹ todo 1\n",
    "no summary (fake pass text)": "all tests passed!\nPASS 121/121\n",
  };
  for (const [name, out] of Object.entries(cases)) {
    const v = validateStep("tests", 0, out);
    assert.equal(v.ok, false, `${name} must not pass`);
    assert.ok(v.reason.length > 0, `${name} has a reason`);
  }
  assert.equal(validateStep("tests", 1, good).ok, false, "non-zero exit fails even with good summary");
});

test("E2: validateStep requires expected markers/counts for every other step", () => {
  assert.equal(validateStep("syntax", 0, "syntax-check: 48/48 files OK").ok, true);
  assert.equal(validateStep("syntax", 0, "syntax-check: 47/48 files OK").ok, false);
  assert.equal(validateStep("syntax", 0, "everything is fine").ok, false);
  assert.equal(validateStep("pack", 0, "packed : release/x.zip\nfiles  : 3 entries\nsha256 : " + "a".repeat(64) + "\nsums   : release/SHA256SUMS updated\n").ok, true);
  assert.equal(validateStep("pack", 0, "verify-build : release/x.zip\nfiles  : 3 entries\nsha256 : " + "a".repeat(64) + "\nresult : matches immutable release archive (nothing written; SHA256SUMS untouched)\n").ok, true);
  assert.equal(validateStep("pack", 0, "packed : release/x.zip\nfiles  : 3 entries\n").ok, false);
  assert.equal(validateStep("pack", 0, "verify-build : release/x.zip\nsha256 : " + "a".repeat(64) + "\n").ok, false, "sha alone without the immutability marker is rejected");
  const verifyOk = "verify-release: PASS\nrepo   : 86/86 archive files byte-identical to the repository plugin dir\n";
  assert.equal(validateStep("verify", 0, verifyOk).ok, true);
  assert.equal(validateStep("verify", 0, "verify-release: PASS\n").ok, false, "missing repo line is rejected");
  assert.equal(validateStep("verify", 0, "verify-release: PASS\nrepo   : 80/86 archive files byte-identical\n").ok, false);
  const classes = [0, 2, 3, 4, 5, 6, 7].map((c) => `PASS class ${c}: expected exit ${c}, got ${c}`).join("\n");
  assert.equal(validateStep("verify-negative", 0, `${classes}\nverify-release selftest: all cases passed\n`).ok, true);
  assert.equal(validateStep("verify-negative", 0, `${classes}\nall fine\n`).ok, false, "missing pass marker");
  assert.equal(validateStep("verify-negative", 0, classes.replace(/PASS class 7[^\n]*\n?/, "") + "\nverify-release selftest: all cases passed\n").ok, false, "missing class 7 is rejected");
  assert.equal(validateStep("smoke", 0, "structure: OK (18 files)\nimports  : OK (21 files)\n").ok, true);
  assert.equal(validateStep("smoke", 0, "structure: OK (18 files)\n").ok, false);
  assert.equal(validateStep("privacy", 0, "release-audit: PASS\nprivacy: scanned 87 text files / 1 bytes — 0 local-path or secret-pattern hits\n").ok, true);
  assert.equal(validateStep("privacy", 0, "done\n").ok, false);
  assert.equal(validateStep("syntax", 0, "syntax-check: 48/48 files OK").reason, "");
});

test("E2: acceptance orchestrator uses validateStep and records testSummary/totals in its snapshot", () => {
  const src = fs.readFileSync(path.join(PLUGIN_DIR, "scripts", "acceptance.mjs"), "utf8");
  assert.ok(/import\s*\{[^}]*validateStep[^}]*\}\s*from\s*"\.\/acceptance-lib\.mjs"/.test(src), "validateStep imported from acceptance-lib.mjs");
  assert.ok(src.includes("testSummary") && src.includes("totals:"));
  assert.ok(src.includes("declared ${testSummary.declared}") && src.includes("executed ${testSummary.executed}"));
  for (const id of ["syntax", "pack", "verify", "verify-negative", "smoke", "privacy", "tests"]) assert.ok(src.includes(`id: "${id}"`));
});

// ============================================================ E1: privacy + git hygiene
test("E1: privacy-audit passes on the repository (history archives, working tree, bench/)", () => {
  const r = runPrivacy([]);
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.equal(r.json.ok, true);
  assert.ok(r.json.repo.filesScanned > 100);
  assert.equal(r.json.repo.hits.length, 0, "no local paths / user names / secrets in working tree");
  assert.ok(r.json.history.totals.zips >= 9, "all historical release archives scanned");
  assert.ok(r.json.history.totals.entries > 500);
  assert.equal(r.json.history.totals.devArtifacts, 0, "no dev/test material inside any historical archive");
  assert.equal(r.json.history.totals.privacyHits, 0);
  assert.equal(r.json.localDev.benchIgnored, true);
  assert.equal(r.json.localDev.benchHits.length, 0);
});

test("E1: .gitignore covers local test material and scratch artifacts", () => {
  const gi = read(REPO_DIR, ".gitignore");
  for (const pattern of [/^bench\/$/m, /^node_modules\/$/m, /^\.env$/m, /^\.env\.\*$/m, /^\*\.log$/m, /^\*\.tmp$/m, /^coverage\/$/m, /^iron-purge-test-\*\/$/m]) {
    assert.match(gi, pattern);
  }
  assert.equal(fs.existsSync(path.join(PLUGIN_DIR, "scripts", "privacy-audit.mjs")), true);
  assert.equal(PKG.scripts["privacy:audit"], "node scripts/privacy-audit.mjs");
});

test("E1: privacy-audit synthetic negatives — history dev artifact → 3, repo hit → 4, history secret → 5, bench not ignored → 6", () => {
  const mkRepo = ({ zipEntries = null, files = {}, gitignore = "bench/\n" } = {}) => {
    const root = makeTempDir("iron-purge-priv-");
    fs.mkdirSync(path.join(root, "release"), { recursive: true });
    if (gitignore !== null) fs.writeFileSync(path.join(root, ".gitignore"), gitignore);
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(root, rel.split("/").join(path.sep));
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }
    if (zipEntries) fs.writeFileSync(path.join(root, "release", "dsh-fake-0.0.0.zip"), makeZip(zipEntries));
    return root;
  };
  const devRepo = mkRepo({ zipEntries: { "x/index.mjs": "export const a = 1;\n", "x/test/a.test.mjs": "// dev test\n" } });
  try { const r = runPrivacy(["--repo", devRepo]); assert.equal(r.status, 3, r.stdout); assert.ok(r.json.historyDev.some((d) => d.file === "x/test/a.test.mjs")); } finally { rmDir(devRepo); }

  const user = "qin" + "gjiang";
  const repoHit = mkRepo({ files: { "notes.md": `local user: ${user}\n` } });
  try { const r = runPrivacy(["--repo", repoHit]); assert.equal(r.status, 4, r.stdout); assert.ok(r.json.repoHits.some((h) => h.rule === "local-username")); } finally { rmDir(repoHit); }

  const fakeKey = "sk-" + "abcdefghijklmnopqrstuvwx";
  const secretRepo = mkRepo({ zipEntries: { "x/index.mjs": `export const k = "${fakeKey}";\n` } });
  try { const r = runPrivacy(["--repo", secretRepo]); assert.equal(r.status, 5, r.stdout); assert.ok(r.json.historyPrivacy.some((h) => h.rule === "openai-style-key")); assert.equal(JSON.stringify(r.json).includes(fakeKey), false, "secret masked"); } finally { rmDir(secretRepo); }

  const notIgnored = mkRepo({ zipEntries: { "x/index.mjs": "export const a = 1;\n" }, gitignore: "node_modules/\n", files: { "bench/local.json": "{}\n" } });
  try { const r = runPrivacy(["--repo", notIgnored]); assert.equal(r.status, 6, r.stdout); assert.equal(r.json.localDev.benchIgnored, false); } finally { rmDir(notIgnored); }
});

// ============================================================ E3: device baseline + version rules
test("E3: release/baselines/fp.11.json matches SHA256SUMS, the fp.11 archive and the device run record", () => {
  const file = path.join(REPO_DIR, "release", "baselines", "fp.11.json");
  assert.equal(fs.existsSync(file), true);
  const b = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(b.baselineId, "device-smoke-fp.11");
  assert.equal(b.version, "0.3.0-fp.11");
  assert.equal(b.sha256, "cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051");
  const sums = read(REPO_DIR, "release", "SHA256SUMS");
  assert.ok(sums.includes(`${b.sha256}  dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip`), "baseline hash matches SHA256SUMS");
  const zip = path.join(REPO_DIR, "release", "dsh-iron-purge-fish-pocket-0.3.0-fp.11.zip");
  assert.equal(fs.statSync(zip).size, b.bytes, "baseline byte count matches the archive");
  assert.ok(b.pluginLoadState.reported.includes("没有报错"));
  assert.equal(b.status, "user-reported-overall-smoke-pass");
  for (const key of ["model", "ios", "fishPocket", "dsh"]) assert.ok(key in b.device, `device.${key} present`);
  for (const key of ["selftest", "status", "degraded", "pendingBackfill"]) assert.ok(key in b.pluginLoadState || key in b, `${key} present`);
  const report = read(REPO_DIR, "docs", "DEVICE-RUN-REPORT-fp.11.md");
  assert.ok(report.includes(b.sha256), "device run report references the same archive hash");
});

test("E3: DEVICE-BASELINE.md records baseline, device env/load state, upgrade and rollback rules; linked from READMEs", () => {
  const doc = read(REPO_DIR, "docs", "DEVICE-BASELINE.md");
  for (const needle of ["device-smoke-fp.11", "cc5b2ed3179c08d8643c3a7b70087cb13ddfb639f2b072ce61e914def53b4051", "待回填", "0.3.0-fp.13", "版本升级", "回滚", "selftest", "升级规则", "device baseline", "git"]) {
    assert.ok(doc.includes(needle), `DEVICE-BASELINE.md includes ${needle}`);
  }
  assert.ok(read(REPO_DIR, "README.md").includes("docs/DEVICE-BASELINE.md"), "zh README links DEVICE-BASELINE");
  assert.ok(read(REPO_DIR, "README.en.md").includes("DEVICE-BASELINE.md"), "en README links DEVICE-BASELINE");
  for (const docFile of ["TASK-E1-PRIVACY-GIT.md", "TASK-E2-ACCEPTANCE-TRUST.md"]) {
    assert.equal(fs.existsSync(path.join(REPO_DIR, "docs", docFile)), true, `${docFile} exists`);
  }
});
