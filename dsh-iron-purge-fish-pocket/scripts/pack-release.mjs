#!/usr/bin/env node
// Build a deterministic release archive for dsh-iron-purge-fish-pocket.
// Zero third-party dependencies (node:zlib only). Layout:
//   iron-purge-fish-pocket-<version>/
//     INSTALL.txt
//     dsh-iron-purge-fish-pocket/   (package.json, cordis.patch.yml, index.mjs, vendor/, skills/, ...)
//       MANIFEST-SHA256.txt         (per-file digests, generated here, not listed in itself)
//
// Dev-only files (test/, scripts/, docs/) are NOT packed.
//
// Modes (F1/F1-R archive immutability; strict, mutually exclusive):
//   --official        Formal release. Writes release/<name>-<version>.zip and
//                     updates release/SHA256SUMS. The archive is created with
//                     an EXCLUSIVE create ("wx"), so an existing same-version
//                     archive can never be overwritten (exit 3), even by
//                     concurrent processes. SHA256SUMS is replaced atomically.
//   (default/--check) Verification build. Never writes release/: if the official
//                     archive exists it must be byte-identical to the candidate
//                     (exit 0 match, exit 4 mismatch); missing archive → exit 2.
//   --out <file>      Scratch build to an explicit path (outside release/) for
//                     local experiments; release/ and SHA256SUMS untouched.
// Argument errors (unknown flags, missing value, duplicate flags, conflicting
// modes) fail with exit 2 BEFORE anything is written.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.resolve(PLUGIN_DIR, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8").replace(/^\uFEFF/, ""));
const version = pkg.version;
const pluginFolderName = pkg.name;
const outer = `iron-purge-fish-pocket-${version}`;
const zipName = `${pluginFolderName}-${version}.zip`;
const releaseDir = path.join(REPO_DIR, "release");
const zipPath = path.join(releaseDir, zipName);
const rawArgs = process.argv.slice(2);
function argError(message) {
  if (rawArgs.includes("--json")) process.stdout.write(`${JSON.stringify({ ok: false, mode: "invalid-args", error: message }, null, 2)}\n`);
  else console.error(`pack-release: ${message}`);
  process.exit(2);
}
const opts = { official: false, check: false, json: false, out: null };
for (let i = 0; i < rawArgs.length; i += 1) {
  const a = rawArgs[i];
  if (a === "--official" || a === "--check") {
    const key = a === "--official" ? "official" : "check";
    if (opts[key]) argError(`duplicate flag: ${a}`);
    opts[key] = true;
  } else if (a === "--json") {
    opts.json = true;
  } else if (a === "--out") {
    const value = rawArgs[i + 1];
    if (opts.out !== null) argError("duplicate flag: --out");
    if (value === undefined || value === "" || value.startsWith("-")) argError("--out requires a path value (missing or looks like another flag)");
    opts.out = value;
    i += 1;
  } else {
    argError(`unknown argument: ${a}`);
  }
}
if ((opts.official && opts.check) || (opts.official && opts.out !== null) || (opts.check && opts.out !== null)) {
  argError("conflicting modes: --official (formal release), --check (verification build) and --out <file> (scratch output) are mutually exclusive");
}
const official = opts.official;
const jsonOut = opts.json;
const outArg = opts.out === null ? "" : opts.out;

const FIXED_DATE = new Date(Date.UTC(2026, 11, 31, 0, 0, 0)); // deterministic DOS timestamp, 2026-12-31

function sha256(buf) { return crypto.createHash("sha256").update(buf).digest("hex"); }
function toPosix(p) { return p.replace(/\\/g, "/"); }

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(toPosix(path.relative(base, full)));
  }
  return out;
}

// Files come from package.json "files": file entries and directory entries.
const pluginFiles = new Set(["package.json"]);
for (const entry of pkg.files) {
  const full = path.join(PLUGIN_DIR, entry);
  const stat = fs.statSync(full);
  if (stat.isDirectory()) for (const rel of walk(full)) pluginFiles.add(`${entry}/${rel}`);
  else pluginFiles.add(entry);
}
// Nothing outside the package whitelist may be packed (tests/scripts stay dev-only).
const manifestLines = [];
const sortedFiles = [...pluginFiles].sort();
for (const rel of sortedFiles) if (rel !== "MANIFEST-SHA256.txt") manifestLines.push(`${sha256(fs.readFileSync(path.join(PLUGIN_DIR, rel)))}  ${rel}`);
const manifest = `${manifestLines.join("\n")}\n`;

const installText = [
  `dsh-iron-purge-fish-pocket ${version}`,
  "",
  "1. Unzip this archive on the device.",
  `2. Open the folder ${outer}/${pluginFolderName} in the Files app.`,
  "3. Confirm package.json and cordis.patch.yml are both at its top level.",
  "4. Fish Pocket -> plugin manager -> install from local folder -> choose that folder.",
  "5. Enable the plugin and let the engine restart.",
  "",
  "This archive is a local development build. Verify its SHA-256 before installing.",
  "",
].join("\n");

const zipEntries = [];
zipEntries.push({ name: `${outer}/INSTALL.txt`, data: Buffer.from(installText, "utf8") });
for (const rel of sortedFiles) {
  zipEntries.push({ name: `${outer}/${pluginFolderName}/${rel}`, data: fs.readFileSync(path.join(PLUGIN_DIR, rel)) });
}
zipEntries.push({ name: `${outer}/${pluginFolderName}/MANIFEST-SHA256.txt`, data: Buffer.from(manifest, "utf8") });
zipEntries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

// ---- minimal deterministic zip writer (store or deflate, no zip64) ---------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosTime(date) {
  return {
    time: ((date.getUTCHours() & 0x1f) << 11) | ((date.getUTCMinutes() & 0x3f) << 5) | ((date.getUTCSeconds() >> 1) & 0x1f),
    date: (((date.getUTCFullYear() - 1980) & 0x7f) << 9) | (((date.getUTCMonth() + 1) & 0x0f) << 5) | (date.getUTCDate() & 0x1f),
  };
}
function buildZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const { time, date } = dosTime(FIXED_DATE);
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const raw = entry.data;
    const deflated = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8); local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, name, body);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(0x031e, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(method, 10); cd.writeUInt16LE(time, 12); cd.writeUInt16LE(date, 14);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(name.length, 28); cd.writeUInt16LE(0, 30); cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34); cd.writeUInt16LE(0, 36); cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12); eocd.writeUInt32LE(offset, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, centralBuf, eocd]);
}

const zipBuf = buildZip(zipEntries);
const digest = sha256(zipBuf);
const entrySummary = `${zipBuf.length} bytes, ${zipEntries.length} entries (${sortedFiles.length} plugin files + manifest + INSTALL.txt)`;

function emit(mode, lines, code) {
  if (jsonOut) process.stdout.write(`${JSON.stringify({ ok: code === 0, mode, version, sha256: digest, lines }, null, 2)}\n`);
  else for (const line of lines) console.log(line);
  process.exit(code);
}
function fail(code, message) {
  emit(official ? "official" : outArg ? "scratch-out" : "verify-build", [`sha256 : ${digest}`, `FAIL: ${message}`], code);
}

// Resolve a path to its nearest existing ancestor's real path + remaining tail
// (so Windows case-insensitivity, "..", junctions and symlinks are all handled).
function canonicalish(p) {
  const abs = path.resolve(p);
  const tail = [];
  let cur = abs;
  while (!fs.existsSync(cur)) {
    const parent = path.dirname(cur);
    if (parent === cur) break;
    tail.unshift(path.basename(cur));
    cur = parent;
  }
  try { cur = fs.realpathSync.native(cur); } catch { /* keep lexical */ }
  return path.join(cur, ...tail);
}
function isInsideDir(child, dir) {
  let c = canonicalish(child);
  let d = canonicalish(dir);
  if (process.platform === "win32") { c = c.toLowerCase(); d = d.toLowerCase(); }
  const rel = path.relative(d, c);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

if (outArg) {
  // Scratch / experiment build: NEVER writes inside release/ (any spelling/case)
  // and NEVER overwrites an existing output path. Refusing existing targets
  // also blocks hard-link / symlink aliases whose real file is release/*.zip
  // or release/SHA256SUMS (realpath cannot detect hard links; an exclusive
  // create "wx" can: it fails with EEXIST on any existing directory entry).
  const outPath = path.resolve(outArg);
  const relOut = toPosix(path.relative(REPO_DIR, outPath));
  if (isInsideDir(outPath, releaseDir)) {
    fail(2, `refusing to write a scratch build into release/ (including case-variant or traversal spellings): ${relOut || outPath}`);
  }
  const existsMessage = `refusing to overwrite existing scratch output: ${relOut || outPath} — choose a new path (an existing file may be a hard link or symlink to a protected release archive / SHA256SUMS)`;
  let present = false;
  try { fs.lstatSync(outPath); present = true; } catch (error) { if (error.code !== "ENOENT") fail(5, `cannot inspect scratch output path: ${error.message}`); }
  if (present) fail(3, existsMessage);
  try {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
  } catch (error) {
    fail(5, `cannot create scratch output directory: ${error.message}`);
  }
  let scratchCreated = false;
  try {
    const sfd = fs.openSync(outPath, "wx"); // exclusive create: atomic no-overwrite (covers races + dangling links)
    scratchCreated = true;
    try {
      fs.writeFileSync(sfd, zipBuf);
      fs.fsyncSync(sfd);
    } finally {
      fs.closeSync(sfd);
    }
  } catch (error) {
    if (scratchCreated) { try { fs.rmSync(outPath, { force: true }); } catch { /* best effort */ } }
    if (error.code === "EEXIST") fail(3, existsMessage);
    fail(5, `cannot create scratch output: ${error.message}`);
  }
  emit("scratch-out", [`built  : ${relOut || outPath}`, `files  : ${entrySummary}`, `sha256 : ${digest}`, "result : scratch build written outside the release archive (release/ and SHA256SUMS untouched)"], 0);
}

if (official) {
  const refuseMsg = `refusing to overwrite existing release archive: release/${zipName} — published archives are immutable; bump the version (0.3.0-fp.N) for a new release, or run without --official for a verification build`;
  if (fs.existsSync(zipPath)) fail(3, refuseMsg);
  const sumsPath = path.join(releaseDir, "SHA256SUMS");
  const lines = fs.existsSync(sumsPath) ? fs.readFileSync(sumsPath, "utf8").split(/\r?\n/).filter((line) => line.trim()) : [];
  if (lines.some((line) => /^\s*[0-9a-fA-F]{64}\s/.test(line) && (line.trimEnd().endsWith(`  ${zipName}`) || line.trimEnd().endsWith(` *${zipName}`)))) {
    fail(3, `SHA256SUMS already contains an entry for ${zipName} but the archive is missing — refusing to continue from an inconsistent release state`);
  }
  fs.mkdirSync(releaseDir, { recursive: true });
  // 1) Exclusive create of the archive: the OS refuses a second creator.
  let created = false;
  try {
    const fd = fs.openSync(zipPath, "wx");
    created = true;
    try {
      fs.writeFileSync(fd, zipBuf);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    if (created) { try { fs.rmSync(zipPath, { force: true }); } catch { /* best effort */ } }
    if (error.code === "EEXIST") fail(3, refuseMsg);
    fail(5, `cannot create release archive: ${error.message}`);
  }
  // 2) Atomic SHA256SUMS replacement (temp file in the same dir + rename).
  const nextLines = [...lines, `${digest}  ${zipName}`].sort();
  const tmpSums = path.join(releaseDir, `.SHA256SUMS.${process.pid}.${Date.now()}.tmp`);
  try {
    const sfd = fs.openSync(tmpSums, "wx");
    try {
      fs.writeFileSync(sfd, `${nextLines.join("\n")}\n`, "utf8");
      fs.fsyncSync(sfd);
    } finally {
      fs.closeSync(sfd);
    }
    fs.renameSync(tmpSums, sumsPath);
  } catch (error) {
    try { fs.rmSync(tmpSums, { force: true }); } catch { /* best effort */ }
    try { fs.rmSync(zipPath, { force: true }); } catch { /* best effort */ } // roll back the archive created above
    fail(5, `cannot update release/SHA256SUMS atomically: ${error.message}; the newly created archive was rolled back`);
  }
  emit("official", [`packed : ${toPosix(path.relative(REPO_DIR, zipPath))}`, `files  : ${entrySummary}`, `sha256 : ${digest}`, "sums   : release/SHA256SUMS updated"], 0);
}

// Default / --check: verification build. Never writes release/ or SHA256SUMS.
if (!fs.existsSync(zipPath)) {
  fail(2, `no official archive for ${version} at release/${zipName}; run "pack-release.mjs --official" once for a formal release, or use --out <file> for a scratch build`);
}
const existing = fs.readFileSync(zipPath);
const existingDigest = sha256(existing);
if (!existing.equals(zipBuf)) {
  fail(4, `candidate build ${digest} differs from immutable release archive ${existingDigest} (release/${zipName}); published archives are never overwritten — bump the version for a new release (or use --out for a scratch build)`);
}
emit("verify-build", [
  `verify-build : release/${zipName}`,
  `files  : ${entrySummary}`,
  `sha256 : ${digest}`,
  "result : matches immutable release archive (nothing written; SHA256SUMS untouched)",
], 0);
