// P6 batch tests (A1/A2/A3):
//   A1 documentation & version unification (zh/en README, CHANGELOG, release docs)
//   A2 release integrity + privacy audit (bidirectional, dev-artifact exclusion, secret scan)
//   A3 acceptance orchestrator declaration + cumulative review doc presence
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DEFAULT_SETTINGS } from "../settings.mjs";
import { fakeCtx, makePlugin, makeTempDir, rmDir, makeZip } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const AUDIT = path.join(PLUGIN_DIR, "scripts", "release-audit.mjs");
const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");

function runAudit(args) {
  const r = spawnSync(process.execPath, [AUDIT, ...args, "--json"], { encoding: "utf8" });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not json */ }
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
}

// ---- synthetic release fixture for audit negative/positive cases ------------
function makeFixture({ repoIndex = "export const x = 1;\n", zipIndex = null, extraRepo = {}, extraZip = {}, dropZip = [] } = {}) {
  const tmp = makeTempDir("iron-purge-audit-");
  const repo = path.join(tmp, "repo");
  fs.mkdirSync(repo, { recursive: true });
  const pkgText = `${JSON.stringify({ name: "x", version: "1.0.0", type: "module", files: ["index.mjs", "README.md"] }, null, 2)}\n`;
  const readme = "fixture readme\n";
  fs.writeFileSync(path.join(repo, "package.json"), pkgText);
  fs.writeFileSync(path.join(repo, "index.mjs"), repoIndex);
  fs.writeFileSync(path.join(repo, "README.md"), readme);
  for (const [rel, content] of Object.entries(extraRepo)) {
    const full = path.join(repo, rel.split("/").join(path.sep));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  const zipEntries = { "x/package.json": pkgText, "x/index.mjs": zipIndex ?? repoIndex, "x/README.md": readme, ...extraZip };
  for (const rel of dropZip) delete zipEntries[`x/${rel}`];
  const zipPath = path.join(tmp, "fixture.zip");
  fs.writeFileSync(zipPath, makeZip(zipEntries));
  return { tmp, repo, zipPath };
}

// ============================================================ A1: docs & versions
test("A1: English README mirrors version, skill counts, API paths, compatibility, defaults and device status", () => {
  const en = read(REPO_DIR, "README.en.md");
  assert.ok(en.includes(`version-${PKG.version.replace(/-/g, "--")}`), "EN badge carries the current version");
  assert.ok(en.includes(`dsh-iron-purge-fish-pocket-${PKG.version}.zip`), "EN install step names the current zip");
  for (const token of ["reverse (8)", "crack (8)", "pentest (13)", "redteam (23)", "**52** skill documents"]) {
    assert.ok(en.includes(token), `EN README states ${token}`);
  }
  for (const token of ["0.2.2-rc.5", "Cordis `4.1`", "`1.2.7`", "`1.2.8`"]) assert.ok(en.includes(token), `EN compatibility mentions ${token}`);
  for (const token of ["error-free and running normally by the user on 2026-12-31", "backfill pending", "docs/DEVICE-CHECKLIST.md", "docs/PROVENANCE.md", "non-commercial"]) {
    assert.ok(en.includes(token), `EN README mentions ${token}`);
  }
  for (const key of Object.keys(DEFAULT_SETTINGS)) assert.ok(en.includes(`${key}:`), `EN defaults block lists ${key}`);

  // API path parity: EN README set == zh README set == registered routes.
  const extract = (text) => new Set([...text.matchAll(/\/api\/iron-purge\/[a-z0-9-]+(?:\/[a-z0-9-]+)*/g)].map((m) => m[0]));
  const enPaths = extract(en);
  const zhPaths = extract(read(REPO_DIR, "README.md"));
  const home = makeTempDir();
  const state = fakeCtx();
  try {
    makePlugin({ state, home });
    const reg = new Set(state.routes.map((r) => r.path));
    assert.deepEqual([...enPaths].sort(), [...reg].sort(), "EN API paths == registered routes");
    assert.deepEqual([...zhPaths].sort(), [...reg].sort(), "zh API paths == registered routes");
    assert.equal(reg.size, 13, "13 distinct API paths");
  } finally { rmDir(home); }
});

test("A1: version is identical across package, both READMEs, plugin README, CHANGELOG, release README and device checklist", () => {
  const version = PKG.version;
  const badge = `version-${version.replace(/-/g, "--")}`;
  assert.ok(read(REPO_DIR, "README.md").includes(badge), "zh README badge");
  assert.ok(read(REPO_DIR, "README.en.md").includes(badge), "en README badge");
  assert.ok(read(REPO_DIR, "README.md").includes(version), "zh README version");
  assert.ok(read(REPO_DIR, "README.en.md").includes(version), "en README version");
  assert.ok(read(REPO_DIR, "CHANGELOG.md").includes(`[${version}]`), "CHANGELOG section");
  assert.ok(read(REPO_DIR, "dsh-iron-purge-fish-pocket", "README.md").split(/\r?\n/)[0].includes(version), "plugin README first line");
  const rel = read(REPO_DIR, "release", "README.md");
  assert.ok(rel.includes(version) && rel.includes(`dsh-iron-purge-fish-pocket-${version}.zip`) && rel.includes("SHA256SUMS"), "release README");
  assert.ok(read(REPO_DIR, "docs", "DEVICE-CHECKLIST.md").includes(version), "device checklist version");
});

// ============================================================ A2: release audit
test("A2: release-audit passes on the current archive with zero privacy/dev-artifact hits", (t) => {
  const zipPath = path.join(REPO_DIR, "release", `dsh-iron-purge-fish-pocket-${PKG.version}.zip`);
  if (!fs.existsSync(zipPath)) { t.skip("release zip for the current version has not been built yet"); return; }
  const r = runAudit([zipPath]);
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.code, 0);
  assert.equal(r.json.privacyHits, 0);
  assert.equal(r.json.devArtifacts, 0);
  assert.ok(r.json.archiveFiles >= 80);
  assert.ok(r.json.declaredFiles >= 80);
});

test("A2: audit clean fixture passes; dev artifacts → 3; inventory gaps → 4", () => {
  const clean = makeFixture();
  try {
    let r = runAudit([clean.zipPath, "--plugin-dir", clean.repo]);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.archiveFiles, 3);
    assert.equal(r.json.declaredFiles, 3);
  } finally { rmDir(clean.tmp); }

  const dev = makeFixture({ extraZip: { "x/test/a.test.mjs": "// test\n", "x/README.log": "log\n" } });
  try {
    const r = runAudit([dev.zipPath, "--plugin-dir", dev.repo]);
    assert.equal(r.status, 3, r.stdout);
    assert.ok(r.json.forbidden.includes("test/a.test.mjs"));
    assert.ok(r.json.forbidden.some((f) => f.endsWith("README.log")));
  } finally { rmDir(dev.tmp); }

  const repoExtra = makeFixture({ extraRepo: { "notes.txt": "private notes that would be omitted\n" } });
  try {
    const r = runAudit([repoExtra.zipPath, "--plugin-dir", repoExtra.repo]);
    assert.equal(r.status, 4, r.stdout);
    assert.deepEqual(r.json.omittedFromArchive, ["notes.txt"]);
  } finally { rmDir(repoExtra.tmp); }

  const missing = makeFixture({ dropZip: ["README.md"] });
  try {
    const r = runAudit([missing.zipPath, "--plugin-dir", missing.repo]);
    assert.equal(r.status, 4, r.stdout);
    assert.deepEqual(r.json.missingInArchive, ["README.md"]);
  } finally { rmDir(missing.tmp); }
});

test("A2: audit secret pattern → 5 (masked excerpt), content drift → 6", () => {
  const fakeKey = "sk-" + "abcdefghijklmnopqrstuvwx";
  const secret = makeFixture({ zipIndex: `export const k = "${fakeKey}";\n` });
  try {
    const r = runAudit([secret.zipPath, "--plugin-dir", secret.repo]);
    assert.equal(r.status, 5, r.stdout);
    assert.equal(r.json.hits[0].rule, "openai-style-key");
    assert.equal(r.json.hits[0].file, "index.mjs");
    assert.equal(JSON.stringify(r.json).includes(fakeKey), false, "secret is never echoed in full");
  } finally { rmDir(secret.tmp); }

  const drift = makeFixture({ zipIndex: "export const x = 2;\n", repoIndex: "export const x = 1;\n" });
  try {
    const r = runAudit([drift.zipPath, "--plugin-dir", drift.repo]);
    assert.equal(r.status, 6, r.stdout);
    assert.deepEqual(r.json.differences, ["index.mjs"]);
  } finally { rmDir(drift.tmp); }

  const wsName = "deepseek" + "-harness";
  const pathLeak = makeFixture({ zipIndex: `export const p = 'E:\\\\${wsName}\\\\x';\n` });
  try {
    const r = runAudit([pathLeak.zipPath, "--plugin-dir", pathLeak.repo]);
    assert.equal(r.status, 5, r.stdout);
    assert.ok(r.json.hits.some((h) => h.rule === "workspace-path" || h.rule === "absolute-app-path"));
  } finally { rmDir(pathLeak.tmp); }
});

// ============================================================ A3: acceptance orchestrator + cumulative doc
test("A3: acceptance orchestrator declares all steps and docs mention the audit/acceptance commands", () => {
  const src = fs.readFileSync(path.join(PLUGIN_DIR, "scripts", "acceptance.mjs"), "utf8");
  for (const id of ["syntax", "pack", "verify", "verify-negative", "smoke", "privacy", "tests"]) {
    assert.ok(src.includes(`id: "${id}"`), `acceptance step ${id} declared`);
  }
  assert.ok(src.includes("PENDING_ON_DEVICE") && src.includes("realDeviceVerdict"));
  for (const doc of ["README.md", "README.en.md"]) {
    const text = read(REPO_DIR, doc);
    for (const cmd of ["scripts/release-audit.mjs", "scripts/acceptance.mjs"]) assert.ok(text.includes(cmd), `${doc} mentions ${cmd}`);
  }
  assert.ok(PKG.scripts["audit:release"] && PKG.scripts.acceptance);
});

test("A3: cumulative review report exists and separates simulated passes, pending device items and failures", () => {
  const file = path.join(REPO_DIR, "docs", `CUMULATIVE-REVIEW-${PKG.version.replace(/^0\.3\.0-/, "")}.md`);
  assert.equal(fs.existsSync(file), true, `missing ${file}`);
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes(PKG.version));
  for (const needle of ["模拟环境", "真机待验证", "失败项", "release-audit", "acceptance", "DEVICE-CHECKLIST"]) {
    assert.ok(text.includes(needle), `cumulative review includes ${needle}`);
  }
});
