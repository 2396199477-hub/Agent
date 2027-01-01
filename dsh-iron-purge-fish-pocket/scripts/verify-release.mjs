#!/usr/bin/env node
// Verify a release archive of dsh-iron-purge-fish-pocket.
//
// Zero third-party dependencies: the zip central directory is parsed with
// node:zlib only. Checks, in order:
//   2  SHA-256 of the zip vs release/SHA256SUMS (or per-file manifest digest)
//   3  structure: required files, no path traversal, manifest readable
//   4  version consistency across package.json / folder name / README / CHANGELOG
//   5  unexpected files inside the plugin folder
//   6  `node --check` fails on an extracted JavaScript file
//   7  an archive file no longer matches the repository plugin dir (stale pack)
//   0  all checks passed
//
// Usage: node scripts/verify-release.mjs [zipPath] [--json]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.resolve(PLUGIN_DIR, "..");
const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
const positional = [];
let sumsOption = "";
let pluginDirOption = "";
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === "--json") continue;
  if (a === "--sums") { sumsOption = args[i + 1] || ""; i += 1; continue; }
  if (a === "--plugin-dir") { pluginDirOption = args[i + 1] || ""; i += 1; continue; }
  if (!a.startsWith("--")) positional.push(a);
}
const zipArg = positional[0] || "";
const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8").replace(/^\uFEFF/, ""));
const version = pkg.version;
const pluginFolderName = pkg.name;
const zipName = `${pkg.name}-${version}.zip`;
const zipPath = zipArg ? path.resolve(zipArg) : path.join(REPO_DIR, "release", zipName);

const BASE_FILES = [
  "package.json", "cordis.patch.yml", "index.mjs", "host-platform.mjs", "prompt.mjs",
  "settings.mjs", "status.mjs", "technical.mjs", "toggle.mjs", "combat.mjs", "telemetry.mjs",
  "variants.mjs", "guards.mjs", "skills-store.mjs", "knowledge.mjs",
  "default-prompt.md", "LICENSE", "README.md", "MANIFEST-SHA256.txt",
];
const VARIANT_FILES = ["variants/base.md", "variants/code.md", "variants/concise.md"];
const VARIANT_FILE_RE = /^variants\/(?:base|code|concise)\.md$/;
const VENDOR_FILES = [
  "audit.js", "capability-protocol.js", "continue-retry.js", "refusal-retry.js",
  "sensitive-mask.js", "skill-library.js", "stream-observation.js", "zero-refusal.js",
];
const SKILL_FILE_RE = /^skills\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:md|txt)$/;

const log = [];
const note = (line) => { log.push(line); };

function finish(code, message) {
  if (jsonOut) {
    process.stdout.write(`${JSON.stringify({ ok: code === 0, code, message: message || "", zip: zipPath.replace(/\\/g, "/"), version, lines: log }, null, 2)}\n`);
  } else {
    for (const line of log) console.log(line);
    if (code !== 0) console.error(`FAIL [${code}]: ${message}`);
    else console.log("verify-release: PASS");
  }
  process.exit(code);
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function readZip(buf) {
  let eocd = -1;
  const min = Math.max(0, buf.length - 22 - 0xffff);
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip: EOCD not found");
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error("not a zip: bad central directory entry");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`not a zip: bad local header for ${name}`);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = Buffer.from(compressed);
    else if (method === 8) data = zlib.inflateRawSync(compressed);
    else throw new Error(`unsupported zip compression method ${method} for ${name}`);
    if (data.length !== uncompSize) throw new Error(`size mismatch for ${name}`);
    entries.push({ name, data, isDir: name.endsWith("/") });
  }
  return entries;
}

function unsafeName(name) {
  if (!name || name.includes("\0")) return true;
  if (name.startsWith("/") || /^[A-Za-z]:/.test(name) || name.includes("\\")) return true;
  return name.split("/").some((part) => part === "..");
}

// ---- 0. locate the archive -------------------------------------------------
if (!fs.existsSync(zipPath)) finish(3, `release archive not found: ${zipPath}`);
const zipBuf = fs.readFileSync(zipPath);
const zipHash = sha256(zipBuf);
note(`archive: ${path.basename(zipPath)} (${zipBuf.length} bytes)`);
note(`sha256 : ${zipHash}`);

// ---- 2. zip-level SHA-256 vs release/SHA256SUMS ----------------------------
const sumsFile = sumsOption ? path.resolve(sumsOption) : path.join(REPO_DIR, "release", "SHA256SUMS");
if (!fs.existsSync(sumsFile)) finish(2, `missing release/SHA256SUMS (${sumsFile})`);
const sums = new Map();
for (const line of fs.readFileSync(sumsFile, "utf8").split(/\r?\n/)) {
  const m = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line);
  if (m) sums.set(m[2].replace(/^\.\//, ""), m[1].toLowerCase());
}
const expected = sums.get(path.basename(zipPath));
if (!expected) finish(2, `no SHA256SUMS entry for ${path.basename(zipPath)}`);
if (expected !== zipHash) finish(2, `zip SHA-256 mismatch: expected ${expected}, got ${zipHash}`);
note("sha256 : matches release/SHA256SUMS");

// ---- parse archive ---------------------------------------------------------
let entries;
try { entries = readZip(zipBuf); } catch (error) { finish(3, `cannot read zip: ${error.message}`); }
const files = entries.filter((entry) => !entry.isDir);
for (const entry of entries) {
  if (unsafeName(entry.name)) finish(5, `unsafe path in archive: ${entry.name}`);
}

// ---- 3. structure ----------------------------------------------------------
const outer = `iron-purge-fish-pocket-${version}`;
const pluginPrefix = `${outer}/${pluginFolderName}/`;
const prefixEntries = files.filter((entry) => entry.name.startsWith(pluginPrefix));
if (prefixEntries.length === 0) finish(4, `archive has no ${pluginPrefix} tree; version or layout mismatch`);
const badTop = files.filter((entry) => !entry.name.startsWith(`${outer}/`));
if (badTop.length) finish(5, `files outside ${outer}/: ${badTop.map((e) => e.name).join(", ")}`);
const allowedOuter = new Set([`${outer}/INSTALL.txt`]);
const outsidePlugin = files.filter((entry) => !entry.name.startsWith(pluginPrefix) && !allowedOuter.has(entry.name));
if (outsidePlugin.length) finish(5, `unexpected files in archive root: ${outsidePlugin.map((e) => e.name).slice(0, 8).join(", ")}`);

const fileMap = new Map();
for (const entry of prefixEntries) fileMap.set(entry.name.slice(pluginPrefix.length), entry.data);
const required = [...BASE_FILES, ...VARIANT_FILES, ...VENDOR_FILES.map((file) => `vendor/${file}`)];
const missing = required.filter((rel) => !fileMap.has(rel));
if (missing.length) finish(3, `missing required files: ${missing.join(", ")}`);
const skillFiles = [...fileMap.keys()].filter((rel) => SKILL_FILE_RE.test(rel) && !rel.startsWith("skills/THIRD-PARTY-LICENSES/"));
if (skillFiles.length < 50) finish(3, `expected at least 50 skill documents, found ${skillFiles.length}`);
const unexpected = [...fileMap.keys()].filter((rel) => !required.includes(rel) && !SKILL_FILE_RE.test(rel) && !VARIANT_FILE_RE.test(rel));
if (unexpected.length) finish(5, `unexpected files in plugin folder: ${unexpected.slice(0, 10).join(", ")}`);
note(`files  : ${prefixEntries.length} in plugin folder, ${skillFiles.length} skill documents, ${files.length} archive files total`);

// ---- per-file manifest digest (exit 2 on mismatch) -------------------------
const manifestEntry = fileMap.get("MANIFEST-SHA256.txt");
const manifest = new Map();
for (const line of manifestEntry.toString("utf8").split(/\r?\n/)) {
  const m = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line);
  if (m) manifest.set(m[2], m[1].toLowerCase());
}
if (manifest.size === 0) finish(3, "MANIFEST-SHA256.txt is empty or unreadable");
for (const rel of manifest.keys()) {
  if (!fileMap.has(rel)) finish(3, `manifest lists a missing file: ${rel}`);
  if (sha256(fileMap.get(rel)) !== manifest.get(rel)) finish(2, `file digest mismatch: ${rel}`);
}
for (const rel of fileMap.keys()) {
  if (rel !== "MANIFEST-SHA256.txt" && !manifest.has(rel)) finish(3, `file missing from MANIFEST-SHA256.txt: ${rel}`);
}
note("manifest: all per-file digests match");

// ---- 4. version consistency ------------------------------------------------
const archivePkg = JSON.parse(fileMap.get("package.json").toString("utf8").replace(/^\uFEFF/, ""));
const problems = [];
if (archivePkg.version !== version) problems.push(`package.json version ${archivePkg.version} != ${version}`);
if (archivePkg.name !== pluginFolderName) problems.push(`package.json name ${archivePkg.name} != ${pluginFolderName}`);
for (const entry of Array.isArray(archivePkg.files) ? archivePkg.files : []) {
  const asFile = fileMap.has(entry);
  const asDir = [...fileMap.keys()].some((rel) => rel.startsWith(`${entry}/`));
  if (!asFile && !asDir) problems.push(`package.json files entry missing from archive: ${entry}`);
}
if (!fileMap.has("README.md") || !fileMap.get("README.md").toString("utf8").includes(version)) problems.push("plugin README does not mention the current version");
const rootReadmePath = path.join(REPO_DIR, "README.md");
if (fs.existsSync(rootReadmePath)) {
  const readme = fs.readFileSync(rootReadmePath, "utf8");
  const badge = `version-${version.replace(/-/g, "--")}`;
  if (!readme.includes(badge)) problems.push(`root README badge does not contain ${badge}`);
}
const changelogPath = path.join(REPO_DIR, "CHANGELOG.md");
if (fs.existsSync(changelogPath)) {
  const changelog = fs.readFileSync(changelogPath, "utf8");
  if (!changelog.includes(`[${version}]`)) problems.push(`CHANGELOG.md has no [${version}] section`);
}
if (problems.length) finish(4, problems.join("; "));
note(`version: ${version} consistent across package.json, folder name, README and CHANGELOG`);

// ---- 6. syntax check extracted JS ------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iron-purge-verify-"));
try {
  for (const [rel, data] of fileMap) {
    const out = path.join(tmp, rel.split("/").join(path.sep));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
  const jsFiles = [...fileMap.keys()].filter((rel) => /\.(?:mjs|js)$/.test(rel));
  for (const rel of jsFiles) {
    const result = spawnSync(process.execPath, ["--check", path.join(tmp, rel.split("/").join(path.sep))], { encoding: "utf8" });
    if (result.status !== 0) finish(6, `syntax error in ${rel}: ${String(result.stderr || result.stdout || "").trim().split(/\r?\n/)[0]}`);
  }
  note(`syntax : ${jsFiles.length}/${jsFiles.length} JavaScript files pass node --check`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---- 7. archive bytes vs repository plugin dir ------------------------------
const compareDir = pluginDirOption ? path.resolve(pluginDirOption) : PLUGIN_DIR;
const mismatches = [];
let compared = 0;
for (const [rel, data] of fileMap) {
  if (rel === "MANIFEST-SHA256.txt") continue;
  const repoFile = path.join(compareDir, rel.split("/").join(path.sep));
  if (!fs.existsSync(repoFile)) { mismatches.push(`${rel} (missing in repo dir)`); continue; }
  if (!fs.readFileSync(repoFile).equals(data)) mismatches.push(rel);
  compared += 1;
}
if (mismatches.length) finish(7, `archive differs from repo plugin dir (${mismatches.length}/${compared}): ${mismatches.slice(0, 8).join(", ")}`);
note(`repo   : ${compared}/${compared} archive files byte-identical to ${compareDir === PLUGIN_DIR ? "the repository plugin dir" : "the given --plugin-dir"}`);

finish(0);
