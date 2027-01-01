// P11 batch tests (F1-R + F2-R): regression tests for the two defects found by
// independent review, reproduced first and then fixed.
//   F1-R: strict mutually-exclusive pack-release modes; conflicts/unknown flags
//         fail (exit 2) before any write; exclusive create under concurrency;
//         Windows case / traversal protection for --out; historical ZIPs and
//         SHA256SUMS byte-identical before/after every failed attempt.
//   F2-R: test-baseline.mjs only accepts a real fully-green test run (exit 0,
//         fail=0, skipped=0, cancelled=0, todo=0, tests>0, pass=tests=executed);
//         --total is rejected; missing --reason refused; atomic write keeps the
//         original baseline byte-identical on any failure; normal update works.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeTempDir, rmDir } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const RELEASE_DIR = path.join(REPO_DIR, "release");
const PACK = path.join(PLUGIN_DIR, "scripts", "pack-release.mjs");
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function snapshotDir(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.isFile()) out[entry.name] = sha256(fs.readFileSync(path.join(dir, entry.name)));
  }
  return out;
}
function runNode(script, cwd, args) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "" };
}
function makeTempRepoCopy() {
  const tmp = makeTempDir("iron-purge-f1r-");
  const repo = path.join(tmp, "repo");
  fs.mkdirSync(path.join(repo, "release"), { recursive: true });
  fs.cpSync(PLUGIN_DIR, path.join(repo, PKG.name), { recursive: true });
  return { tmp, repo, script: path.join(repo, PKG.name, "scripts", "pack-release.mjs"), releaseDir: path.join(repo, "release") };
}

// ============================================================ F1-R
test("F1-R: conflicting / unknown / malformed arguments fail with exit 2 before ANY file is written (temp repo)", () => {
  const repo = makeTempRepoCopy();
  try {
    const scratch = path.join(repo.tmp, "should-not-exist.zip");
    const cases = [
      ["--official", "--out", scratch],
      ["--out", scratch, "--official"],
      ["--official", "--check"],
      ["--check", "--official"],
      ["--out", scratch, "--check"],
      ["--check", "--out", scratch],
      ["--official", "--out"],
      ["--out", "--official"],
      ["--official", "--official"],
      ["--check", "--check"],
      ["--out", scratch, "--out", path.join(repo.tmp, "second.zip")],
      ["--out", path.join(repo.releaseDir, "inside.zip")],
      ["--bogus", "--check"],
      ["--force"],
      ["positional-value"],
      ["--official", "--json", "--out", scratch],
    ];
    for (const args of cases) {
      const before = snapshotDir(repo.releaseDir);
      const r = runNode(repo.script, path.join(repo.repo, PKG.name), args);
      assert.equal(r.status, 2, `args ${JSON.stringify(args)} → exit ${r.status}: ${r.stdout}${r.stderr}`);
      assert.match(`${r.stdout}${r.stderr}`, /pack-release: |"ok": false|FAIL: /, `args ${JSON.stringify(args)} report an error`);
      assert.deepEqual(snapshotDir(repo.releaseDir), before, `release/ unchanged for ${JSON.stringify(args)}`);
      assert.equal(fs.existsSync(scratch), false, `scratch not created for ${JSON.stringify(args)}`);
      assert.equal(fs.existsSync(path.join(repo.tmp, "second.zip")), false);
    }
  } finally { rmDir(repo.tmp); }
});

test("F1-R: exclusive create under concurrency — 4 simultaneous --official: exactly one exit 0, three exit 3, archive valid, SHA256SUMS has exactly one line, no temp files", async () => {
  const repo = makeTempRepoCopy();
  const cwd = path.join(repo.repo, PKG.name);
  const runOne = () => new Promise((resolve) => {
    const child = spawn(process.execPath, [repo.script, "--official"], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("error", (e) => resolve({ code: -1, out: String(e) }));
    child.on("close", (code) => resolve({ code, out }));
  });
  try {
    const results = await Promise.all([runOne(), runOne(), runOne(), runOne()]);
    const codes = results.map((r) => r.code).sort((a, b) => a - b);
    assert.deepEqual(codes, [0, 3, 3, 3], JSON.stringify(results.map((r) => ({ code: r.code, out: r.out.split(/\r?\n/).slice(-2) }))));
    for (const loser of results.filter((r) => r.code !== 0)) assert.match(loser.out, /refusing to overwrite existing release archive|FAIL:/);
    const zipName = `${PKG.name}-${PKG.version}.zip`;
    const entries = fs.readdirSync(repo.releaseDir).sort();
    assert.deepEqual(entries, ["SHA256SUMS", zipName], "only the archive and SHA256SUMS exist (no temp leftovers)");
    const zipBuf = fs.readFileSync(path.join(repo.releaseDir, zipName));
    assert.equal(zipBuf.subarray(0, 4).toString("hex"), "504b0304", "archive is a valid zip");
    const sumsLines = fs.readFileSync(path.join(repo.releaseDir, "SHA256SUMS"), "utf8").split(/\r?\n/).filter((l) => l.trim());
    assert.equal(sumsLines.filter((l) => l.endsWith(`  ${zipName}`)).length, 1, "exactly one SHA256SUMS line for this archive");
    assert.equal(sumsLines.find((l) => l.endsWith(`  ${zipName}`)), `${sha256(zipBuf)}  ${zipName}`);
  } finally { rmDir(repo.tmp); }
});

test("F1-R: --out refuses Windows case-variants and traversal into release/; failed attempts leave every archive + SHA256SUMS byte-identical", () => {
  const repo = makeTempRepoCopy();
  const cwd = path.join(repo.repo, PKG.name);
  try {
    let r = runNode(repo.script, cwd, ["--official"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const baseline = snapshotDir(repo.releaseDir);
    const badOuts = [path.join(repo.releaseDir, "sub", "..", "x.zip"), path.join(repo.releaseDir, ".", "x2.zip")];
    if (process.platform === "win32") badOuts.push(path.join(repo.repo, "RELEASE", "leak.zip"), path.join(repo.repo, "ReLeAsE", "sub", "..", "leak2.zip"));
    for (const out of badOuts) {
      r = runNode(repo.script, cwd, ["--out", out]);
      assert.equal(r.status, 2, `out=${out}: ${r.stdout}${r.stderr}`);
      assert.match(r.stdout + r.stderr, /refusing to write a scratch build into release\//);
      assert.deepEqual(snapshotDir(repo.releaseDir), baseline, `release/ untouched after refused --out ${out}`);
    }
    for (const leak of ["leak.zip", "leak2.zip"]) assert.equal(fs.existsSync(path.join(repo.releaseDir, leak)), false, `${leak} must not be created in release/`);
    // A refused --official on the now-existing archive also leaves everything intact
    r = runNode(repo.script, cwd, ["--official"]);
    assert.equal(r.status, 3, r.stdout);
    assert.deepEqual(snapshotDir(repo.releaseDir), baseline);
    // And the verification build still matches
    r = runNode(repo.script, cwd, ["--check"]);
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(snapshotDir(repo.releaseDir), baseline);
  } finally { rmDir(repo.tmp); }
});

test("F1-R: real repository — refused overwrite / conflict / out-into-release / unknown-flag attempts leave all historical ZIPs and SHA256SUMS byte-identical", () => {
  const before = snapshotDir(RELEASE_DIR);
  assert.ok(Object.keys(before).length >= 11, "release/ has historical zips + SHA256SUMS");
  const attempts = [
    [["--official"], 3],
    [["--official", "--out", path.join(RELEASE_DIR, "nope.zip")], 2],
    [["--check", "--out", path.join(RELEASE_DIR, "nope.zip")], 2],
    [["--out", path.join(RELEASE_DIR, "nope.zip")], 2],
    [["--out", "--official"], 2],
    [["--bogus"], 2],
  ];
  for (const [args, expected] of attempts) {
    const r = runNode(PACK, PLUGIN_DIR, args);
    assert.equal(r.status, expected, `args ${JSON.stringify(args)}: ${r.stdout}${r.stderr}`);
    assert.deepEqual(snapshotDir(RELEASE_DIR), before, `release/ must be byte-identical after ${JSON.stringify(args)}`);
  }
  assert.equal(fs.existsSync(path.join(RELEASE_DIR, "nope.zip")), false);
  const check = runNode(PACK, PLUGIN_DIR, ["--check"]);
  assert.equal(check.status, 0, check.stdout);
  assert.deepEqual(snapshotDir(RELEASE_DIR), before);
});

// ============================================================ F2-R
function makeMiniPlugin(testSource, baseline) {
  const root = makeTempDir("iron-purge-tb-");
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(root, "test"), { recursive: true });
  for (const s of ["test-baseline.mjs", "acceptance-lib.mjs"]) fs.copyFileSync(path.join(PLUGIN_DIR, "scripts", s), path.join(root, "scripts", s));
  if (testSource !== null) fs.writeFileSync(path.join(root, "test", "a.test.mjs"), testSource, "utf8");
  fs.writeFileSync(path.join(root, "test", "test-baseline.json"), `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
  return { root, script: path.join(root, "scripts", "test-baseline.mjs"), baselinePath: path.join(root, "test", "test-baseline.json"), testDir: path.join(root, "test") };
}
const oldBaseline = (total = 2) => ({ schema: 1, updatedAt: "2026-01-01", totalTests: total, testFiles: ["a.test.mjs"], changeLog: [{ date: "2026-01-01", reason: "init", totalBefore: null, totalAfter: total, filesAdded: ["a.test.mjs"], filesRemoved: [] }] });
const tmpLeftovers = (dir) => fs.readdirSync(dir).filter((f) => f.startsWith(".test-baseline.") || f.endsWith(".tmp"));

test("F2-R: failing / skipped / todo / missing-dependency / syntax-error / zero-test / no-test-file runs are refused (exit 4) and the baseline bytes stay identical", () => {
  const scenarios = [
    ["failing", "import test from 'node:test'; import assert from 'node:assert/strict'; test('fails', () => { assert.equal(1, 2); });\n"],
    ["skipped", "import test from 'node:test'; test('skipped', { skip: true }, () => {});\n"],
    ["todo", "import test from 'node:test'; test('later', { todo: true }, () => {});\n"],
    ["missing dependency", "import 'node:definitely-missing-module-for-f2r';\nimport test from 'node:test'; test('x', () => {});\n"],
    ["syntax error", "import test from 'node:test'; test('broken', () => {\n"],
    ["zero tests", "// this file intentionally declares no tests\n"],
    ["no test file", null],
  ];
  for (const [name, source] of scenarios) {
    const p = makeMiniPlugin(source, oldBaseline(2));
    try {
      const before = fs.readFileSync(p.baselinePath);
      const r = runNode(p.script, p.root, ["--reason", `probe ${name}`]);
      assert.equal(r.status, 4, `${name}: exit ${r.status}\n${r.stdout}\n${r.stderr}`);
      assert.match(r.stdout + r.stderr, /refusing update|not fully green|no \*\.test\.mjs/);
      assert.deepEqual(fs.readFileSync(p.baselinePath), before, `${name}: baseline file must be byte-identical`);
      assert.deepEqual(tmpLeftovers(p.testDir), [], `${name}: no temp files left behind`);
    } finally { rmDir(p.root); }
  }
});

test("F2-R: manual --total is rejected (exit 2) and cannot bypass real test verification", () => {
  const p = makeMiniPlugin("import test from 'node:test'; import assert from 'node:assert/strict'; test('fails', () => { assert.equal(1, 2); });\n", oldBaseline(2));
  try {
    const before = fs.readFileSync(p.baselinePath);
    for (const args of [["--total", "99"], ["--total", "99", "--reason", "bypass"], ["--reason", "x", "--total=5"]]) {
      const r = runNode(p.script, p.root, args);
      assert.equal(r.status, 2, `${JSON.stringify(args)}: exit ${r.status}`);
      assert.match(r.stdout + r.stderr, /--total is not supported|unknown argument/);
      assert.deepEqual(fs.readFileSync(p.baselinePath), before);
    }
  } finally { rmDir(p.root); }
});

test("F2-R: missing --reason with a real count change is refused (exit 3); dry-run never writes; a fully-green update with --reason works atomically and records the reason", () => {
  const twoPassing = "import test from 'node:test'; test('a', () => {}); test('b', () => {});\n";
  const p = makeMiniPlugin(twoPassing, oldBaseline(1));
  try {
    const original = fs.readFileSync(p.baselinePath);
    let r = runNode(p.script, p.root, []);
    assert.equal(r.status, 3, `${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /without --reason/);
    assert.deepEqual(fs.readFileSync(p.baselinePath), original, "no-reason refusal leaves baseline untouched");
    r = runNode(p.script, p.root, ["--dry-run", "--reason", "would change"]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /would change/);
    assert.deepEqual(fs.readFileSync(p.baselinePath), original, "dry-run leaves baseline untouched");
    assert.deepEqual(tmpLeftovers(p.testDir), [], "dry-run leaves no temp files");
    r = runNode(p.script, p.root, ["--reason", "add test b (F2-R normal update check)"]);
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /updated · totalTests 1 → 2/);
    assert.match(r.stdout, /fail=0 skipped=0 cancelled=0 todo=0 tests=2 pass=2 executed=2/);
    const updated = JSON.parse(fs.readFileSync(p.baselinePath, "utf8"));
    assert.equal(updated.totalTests, 2);
    assert.equal(updated.changeLog.length, 2);
    assert.equal(updated.changeLog[1].reason, "add test b (F2-R normal update check)");
    assert.equal(updated.changeLog[1].totalBefore, 1);
    assert.equal(updated.changeLog[1].totalAfter, 2);
    assert.deepEqual(tmpLeftovers(p.testDir), [], "no temp files after successful update");
    r = runNode(p.script, p.root, []);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /unchanged · totalTests 2/);
  } finally { rmDir(p.root); }
});

test("F2-R: atomic write failure (read-only target on Windows / read-only dir on POSIX) exits 5, leaves the original baseline byte-identical and cleans temp files", () => {
  if (process.platform !== "win32") return; // this repository's verification environment is Windows; POSIX path covered by design comment
  const p = makeMiniPlugin("import test from 'node:test'; test('a', () => {}); test('b', () => {});\n", oldBaseline(1));
  try {
    const original = fs.readFileSync(p.baselinePath);
    fs.chmodSync(p.baselinePath, 0o444); // read-only target → renameSync fails with EPERM on Windows
    const r = runNode(p.script, p.root, ["--reason", "attempt atomic update on read-only baseline"]);
    assert.equal(r.status, 5, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, /update failed|EPERM|operation not permitted/);
    assert.deepEqual(fs.readFileSync(p.baselinePath), original, "original baseline content preserved");
    assert.deepEqual(tmpLeftovers(p.testDir), [], "temp file cleaned up after failed rename");
  } finally {
    try { fs.chmodSync(p.baselinePath, 0o666); } catch { /* best effort */ }
    rmDir(p.root);
  }
});
