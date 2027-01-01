// P12 batch tests (F1-R supplement): scratch output (--out) must not overwrite
// existing files and must not be able to touch protected release archives
// through filesystem aliases (hard links, symlinks, directory junctions).
//   - reproduced defect: a hard link (outside release/) pointing to
//     release/<zip> was overwritten by `--out <alias>` (archive bytes changed);
//     existing output files were silently replaced as well.
//   - fix: existing paths are refused (exit 3) and creation is exclusive ("wx").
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
  const tmp = makeTempDir("iron-purge-alias-");
  const repo = path.join(tmp, "repo");
  fs.mkdirSync(path.join(repo, "release"), { recursive: true });
  fs.cpSync(PLUGIN_DIR, path.join(repo, PKG.name), { recursive: true });
  const cwd = path.join(repo, PKG.name);
  const script = path.join(cwd, "scripts", "pack-release.mjs");
  const releaseDir = path.join(repo, "release");
  const zipName = `${PKG.name}-${PKG.version}.zip`;
  return { tmp, repo, cwd, script, releaseDir, zipName, zipPath: path.join(releaseDir, zipName), sumsPath: path.join(releaseDir, "SHA256SUMS") };
}

test("F1-R2: --out refuses existing regular files, directories and hard-link aliases to the release archive / SHA256SUMS; protected bytes stay identical (temp repo, drifted tree)", () => {
  const p = makeTempRepoCopy();
  try {
    let r = runNode(p.script, p.cwd, ["--official"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const baseline = snapshotDir(p.releaseDir);

    // existing regular file → exit 3, sentinel untouched
    const existing = path.join(p.tmp, "existing-scratch.zip");
    fs.writeFileSync(existing, "SENTINEL-EXISTING-FILE", "utf8");
    r = runNode(p.script, p.cwd, ["--out", existing]);
    assert.equal(r.status, 3, `existing file: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    assert.equal(fs.readFileSync(existing, "utf8"), "SENTINEL-EXISTING-FILE");

    // existing directory → exit 3, still a directory
    const existingDir = path.join(p.tmp, "existing-dir");
    fs.mkdirSync(existingDir);
    r = runNode(p.script, p.cwd, ["--out", existingDir]);
    assert.equal(r.status, 3, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    assert.equal(fs.statSync(existingDir).isDirectory(), true);

    // drift the copied plugin so the scratch candidate differs from the archive:
    // writing it through an alias would visibly change the protected archive
    fs.appendFileSync(path.join(p.repo, PKG.name, "README.md"), "\n<!-- drift for F1-R2 alias test -->\n");

    // hard link outside release/ → release/<archive>
    const aliasZip = path.join(p.tmp, "alias-to-archive.zip");
    fs.linkSync(p.zipPath, aliasZip);
    r = runNode(p.script, p.cwd, ["--out", aliasZip]);
    assert.equal(r.status, 3, `hardlink archive: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    assert.match(r.stdout + r.stderr, /hard link or symlink to a protected release archive/);
    assert.equal(sha256(fs.readFileSync(aliasZip)), baseline[p.zipName], "archive alias content unchanged");
    assert.equal(sha256(fs.readFileSync(p.zipPath)), baseline[p.zipName], "protected archive unchanged");

    // hard link outside release/ → release/SHA256SUMS
    const aliasSums = path.join(p.tmp, "alias-to-sums.bin");
    fs.linkSync(p.sumsPath, aliasSums);
    r = runNode(p.script, p.cwd, ["--out", aliasSums]);
    assert.equal(r.status, 3, `hardlink sums: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    assert.equal(sha256(fs.readFileSync(p.sumsPath)), baseline.SHA256SUMS, "protected SHA256SUMS unchanged");

    // file symlink alias (if the OS/account permits creating symlinks)
    const symPath = path.join(p.tmp, "symlink-to-archive.zip");
    let symlinkCreated = false;
    try { fs.symlinkSync(p.zipPath, symPath, "file"); symlinkCreated = true; } catch { /* privilege not available */ }
    if (symlinkCreated) {
      r = runNode(p.script, p.cwd, ["--out", symPath]);
      assert.equal(r.status, 3, `symlink alias: ${r.status}\n${r.stdout}\n${r.stderr}`);
      assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    }

    assert.deepEqual(snapshotDir(p.releaseDir), baseline, "release/ directory unchanged after every refused attempt");
  } finally { rmDir(p.tmp); }
});

test("F1-R2: a directory junction/symlink into release/ is refused for --out and creates nothing there", (t) => {
  const p = makeTempRepoCopy();
  try {
    let r = runNode(p.script, p.cwd, ["--official"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const baseline = snapshotDir(p.releaseDir);
    const linkDir = path.join(p.tmp, "release-dir-alias");
    let created = false;
    try { fs.symlinkSync(p.releaseDir, linkDir, process.platform === "win32" ? "junction" : "dir"); created = true; } catch { /* not available */ }
    if (!created) { t.skip("directory symlink/junction creation is not available in this environment"); return; }
    r = runNode(p.script, p.cwd, ["--out", path.join(linkDir, "new-scratch.zip")]);
    assert.equal(r.status, 2, `dir alias: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to write a scratch build into release/);
    assert.equal(fs.existsSync(path.join(p.releaseDir, "new-scratch.zip")), false, "no scratch file created inside release/ through the junction");
    assert.deepEqual(snapshotDir(p.releaseDir), baseline, "release/ unchanged");
  } finally { rmDir(p.tmp); }
});

test("F1-R2: fresh --out succeeds exclusively (sha256 printed == file hash), release unchanged; repeating the same --out is refused and keeps the first scratch bytes", () => {
  const p = makeTempRepoCopy();
  try {
    let r = runNode(p.script, p.cwd, ["--official"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const baseline = snapshotDir(p.releaseDir);
    const fresh = path.join(p.tmp, "fresh", "scratch-candidate.zip");
    r = runNode(p.script, p.cwd, ["--out", fresh]);
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const printed = /^sha256\s*:\s*([0-9a-f]{64})\s*$/m.exec(r.stdout);
    assert.ok(printed, "sha256 line printed");
    assert.equal(fs.existsSync(fresh), true);
    const firstBytes = fs.readFileSync(fresh);
    assert.equal(sha256(firstBytes), printed[1]);
    assert.equal(printed[1], baseline[p.zipName], "candidate equals the release archive for an unchanged tree");
    assert.deepEqual(snapshotDir(p.releaseDir), baseline);
    r = runNode(p.script, p.cwd, ["--out", fresh]);
    assert.equal(r.status, 3, "second --out to the same path must be refused");
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    assert.deepEqual(fs.readFileSync(fresh), firstBytes, "first scratch bytes preserved");
    assert.deepEqual(snapshotDir(p.releaseDir), baseline);
  } finally { rmDir(p.tmp); }
});

test("F1-R2: abnormal output paths fail with exit 5, create no partial target and leave release/ unchanged", () => {
  const p = makeTempRepoCopy();
  try {
    let r = runNode(p.script, p.cwd, ["--official"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const baseline = snapshotDir(p.releaseDir);
    const blocker = path.join(p.tmp, "blocker-file");
    fs.writeFileSync(blocker, "BLOCK-CONTENT", "utf8");
    r = runNode(p.script, p.cwd, ["--out", path.join(blocker, "child.zip")]);
    assert.equal(r.status, 5, `parent is a file: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /cannot create scratch output/);
    assert.equal(fs.readFileSync(blocker, "utf8"), "BLOCK-CONTENT");
    assert.deepEqual(snapshotDir(p.releaseDir), baseline);
    if (process.platform === "win32") {
      const bad = path.join(p.tmp, "bad<name>.zip");
      r = runNode(p.script, p.cwd, ["--out", bad]);
      assert.equal(r.status, 5, `invalid filename: ${r.status}\n${r.stdout}\n${r.stderr}`);
      assert.match(r.stdout + r.stderr, /cannot create scratch output/);
      assert.equal(fs.existsSync(bad), false);
      assert.deepEqual(snapshotDir(p.releaseDir), baseline);
    }
  } finally { rmDir(p.tmp); }
});

test("F1-R2: real repository — same-volume hard links to the real fp.13 archive and SHA256SUMS are refused for --out; all historical ZIPs and SHA256SUMS stay byte-identical", (t) => {
  const before = snapshotDir(RELEASE_DIR);
  const zipPath = path.join(RELEASE_DIR, `${PKG.name}-${PKG.version}.zip`);
  const sumsPath = path.join(RELEASE_DIR, "SHA256SUMS");
  // Hard links require the same volume; create the alias dir next to the repo (same drive).
  const aliasRoot = fs.mkdtempSync(path.join(path.dirname(REPO_DIR), ".iron-purge-alias-"));
  try {
    const aliasZip = path.join(aliasRoot, "alias-fp13.zip");
    const aliasSums = path.join(aliasRoot, "alias-sums.bin");
    let linked = false;
    try { fs.linkSync(zipPath, aliasZip); fs.linkSync(sumsPath, aliasSums); linked = true; } catch { /* FS without hard links */ }
    if (!linked) { t.skip("hard links are not supported on this filesystem"); return; }
    let r = runNode(PACK, PLUGIN_DIR, ["--out", aliasZip]);
    assert.equal(r.status, 3, `real alias archive: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    r = runNode(PACK, PLUGIN_DIR, ["--out", aliasSums]);
    assert.equal(r.status, 3, `real alias sums: ${r.status}\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout + r.stderr, /refusing to overwrite existing scratch output/);
    assert.deepEqual(snapshotDir(RELEASE_DIR), before, "all 10 historical archives + SHA256SUMS byte-identical");
  } finally {
    try { fs.rmSync(aliasRoot, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});
