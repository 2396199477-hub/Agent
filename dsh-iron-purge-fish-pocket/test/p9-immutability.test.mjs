// P9 batch tests (F1): release archive immutability.
//   - default/--check is a verification build: never writes release/, must match
//     the immutable archive byte-for-byte;
//   - --official writes a NEW version once and refuses to overwrite an existing
//     same-version archive (exit 3);
//   - --out writes a scratch candidate outside release/ (exit 2 if pointed into release/);
//   - acceptance/--check leave every historical ZIP and SHA256SUMS unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeTempDir, rmDir } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const RELEASE_DIR = path.join(REPO_DIR, "release");
const PACK = path.join(PLUGIN_DIR, "scripts", "pack-release.mjs");
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function snapshotRelease(dir = RELEASE_DIR) {
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".zip")).sort() : [];
  const zips = {};
  for (const name of names) zips[name] = sha256(fs.readFileSync(path.join(dir, name)));
  const sumsPath = path.join(dir, "SHA256SUMS");
  return { zips, sumsSha256: fs.existsSync(sumsPath) ? sha256(fs.readFileSync(sumsPath)) : null, names };
}
function runPack(scriptPath, cwd, args) {
  const r = spawnSync(process.execPath, [scriptPath, ...args], { cwd, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "" };
}

test("F1: pack-release --check on the real repository is a read-only verification build (ZIPs + SHA256SUMS unchanged)", () => {
  const zipPath = path.join(RELEASE_DIR, `${PKG.name}-${PKG.version}.zip`);
  assert.equal(fs.existsSync(zipPath), true, "current release archive exists");
  const before = snapshotRelease();
  const r = runPack(PACK, PLUGIN_DIR, ["--check"]);
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, new RegExp(`verify-build : release/${PKG.name.replace(/[.]/g, "\\.")}-${PKG.version.replace(/[.]/g, "\\.")}\\.zip`));
  assert.match(r.stdout, /matches immutable release archive/);
  assert.match(r.stdout, /SHA256SUMS untouched/);
  assert.deepEqual(snapshotRelease(), before, "no ZIP or SHA256SUMS changed");
});

test("F1: temp repo copy — --official creates once and refuses overwrite; --check detects drift; --out is scratch only", () => {
  const tmp = makeTempDir("iron-purge-f1-");
  const repo = path.join(tmp, "repo");
  const copy = path.join(repo, PKG.name);
  fs.mkdirSync(path.join(repo, "release"), { recursive: true });
  fs.cpSync(PLUGIN_DIR, copy, { recursive: true });
  const script = path.join(copy, "scripts", "pack-release.mjs");
  const zipName = `${PKG.name}-${PKG.version}.zip`;
  const zipPath = path.join(repo, "release", zipName);
  const sumsPath = path.join(repo, "release", "SHA256SUMS");
  try {
    // 1) formal first release
    let r = runPack(script, copy, ["--official"]);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /^packed : release\//m);
    assert.match(r.stdout, /sums   : release\/SHA256SUMS updated/);
    assert.equal(fs.existsSync(zipPath), true);
    const zip1 = fs.readFileSync(zipPath);
    const sums1 = fs.readFileSync(sumsPath, "utf8");
    assert.ok(sums1.includes(`${sha256(zip1)}  ${zipName}`));

    // 2) a second --official for the same version must be refused and change nothing
    r = runPack(script, copy, ["--official"]);
    assert.equal(r.status, 3, r.stdout);
    assert.match(r.stdout, /refusing to overwrite existing release archive/);
    assert.equal(sha256(fs.readFileSync(zipPath)), sha256(zip1), "archive bytes unchanged after refused overwrite");
    assert.equal(fs.readFileSync(sumsPath, "utf8"), sums1, "SHA256SUMS unchanged after refused overwrite");

    // 3) --check with an unchanged tree matches the immutable archive and writes nothing
    r = runPack(script, copy, ["--check"]);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /matches immutable release archive/);
    assert.equal(sha256(fs.readFileSync(zipPath)), sha256(zip1));
    assert.equal(fs.readFileSync(sumsPath, "utf8"), sums1);

    // 4) drift in a packed file → --check exits 4 and release/ stays untouched
    fs.appendFileSync(path.join(copy, "README.md"), "\n<!-- drift for immutability test -->\n");
    r = runPack(script, copy, ["--check"]);
    assert.equal(r.status, 4, r.stdout);
    assert.match(r.stdout, /differs from immutable release archive/);
    assert.equal(sha256(fs.readFileSync(zipPath)), sha256(zip1), "published archive not overwritten on drift");
    assert.equal(fs.readFileSync(sumsPath, "utf8"), sums1);

    // 5) --official still refuses for the same (existing) version even though the tree drifted
    r = runPack(script, copy, ["--official"]);
    assert.equal(r.status, 3, r.stdout);
    assert.equal(sha256(fs.readFileSync(zipPath)), sha256(zip1));
    assert.equal(fs.readFileSync(sumsPath, "utf8"), sums1);

    // 6) --out builds a scratch candidate with the drifted content; release/ untouched
    const scratch = path.join(tmp, "scratch-candidate.zip");
    r = runPack(script, copy, ["--out", scratch]);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /scratch build written outside the release archive/);
    assert.equal(fs.existsSync(scratch), true);
    assert.notEqual(sha256(fs.readFileSync(scratch)), sha256(zip1), "scratch reflects the drifted tree");
    assert.equal(sha256(fs.readFileSync(zipPath)), sha256(zip1));
    assert.equal(fs.readFileSync(sumsPath, "utf8"), sums1);

    // 7) --out pointing into release/ without --official is refused
    const intoRelease = path.join(repo, "release", "scratch-inside.zip");
    r = runPack(script, copy, ["--out", intoRelease]);
    assert.equal(r.status, 2, r.stdout);
    assert.equal(fs.existsSync(intoRelease), false);
  } finally { rmDir(tmp); }
});

test("F1: acceptance.mjs uses the verification build and guards release/ before/after (static contract)", () => {
  const src = fs.readFileSync(path.join(PLUGIN_DIR, "scripts", "acceptance.mjs"), "utf8");
  for (const needle of ['"scripts/pack-release.mjs", "--check"', "releaseBefore", "releaseAfter", "releaseUnchanged", "release-integrity", "changed during acceptance", "validateTestBaseline", "validateTestCount", "test-baseline.json"]) {
    assert.ok(src.includes(needle), `acceptance.mjs includes ${needle}`);
  }
  assert.equal(/writeFileSync\([^)]*releaseDir|pack-release\.mjs",\s*"(--official)?"/.test(src), false, "acceptance never invokes official packing or writes release/");
  const packSrc = fs.readFileSync(PACK, "utf8");
  assert.ok(packSrc.includes("refusing to overwrite existing release archive"));
  assert.ok(packSrc.includes("matches immutable release archive"));
  assert.ok(packSrc.includes("scratch build written outside the release archive"));
});
