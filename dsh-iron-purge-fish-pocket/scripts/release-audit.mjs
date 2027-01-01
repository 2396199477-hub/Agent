#!/usr/bin/env node
// Release audit (A2): bidirectional release-integrity and privacy check.
//
// Reads the archive and the repository plugin directory, then checks:
//   1. the archive contains no dev-only artifacts (test/, scripts/, docs/, bench/,
//      coverage, lockfiles, env/key files, logs, nested zip, …);
//   2. archive -> repo and repo -> archive: every file declared in package.json
//      "files" (plus package.json) is in the archive and byte-equal; every
//      archive file is declared; no undeclared packable file sits in the repo;
//   3. the archive text contains no local absolute/test paths or secret-looking
//      tokens (sk-…, ghp_…, AKIA…, PEM private key headers, …).
//
// Zero third-party dependencies; reads only. Exit codes:
//   0 pass · 2 archive missing/unreadable · 3 dev-only/forbidden file in archive
//   4 bidirectional set mismatch · 5 privacy/secret pattern hit · 6 content differs
//
// Usage: node scripts/release-audit.mjs [zipPath] [--plugin-dir <dir>] [--json]
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PLUGIN_DIR = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
let pluginDirOption = "";
const positional = [];
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === "--json") continue;
  if (a === "--plugin-dir") { pluginDirOption = args[i + 1] || ""; i += 1; continue; }
  if (!a.startsWith("--")) positional.push(a);
}
const PLUGIN_DIR = pluginDirOption ? path.resolve(pluginDirOption) : DEFAULT_PLUGIN_DIR;
const REPO_DIR = path.dirname(PLUGIN_DIR);
let PKG;
try { PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8").replace(/^\uFEFF/, "")); }
catch (error) { console.error(`release-audit: cannot read plugin package.json: ${error.message}`); process.exit(2); }
const zipPath = positional[0] ? path.resolve(positional[0]) : path.join(REPO_DIR, "release", `${PKG.name}-${PKG.version}.zip`);

const log = [];
const note = (line) => log.push(line);
function finish(code, payload = {}) {
  if (jsonOut) process.stdout.write(`${JSON.stringify({ ok: code === 0, code, zip: zipPath.replace(/\\/g, "/"), plugin: PKG.name, version: PKG.version, ...payload, lines: log }, null, 2)}\n`);
  else {
    for (const line of log) console.log(line);
    if (code !== 0) console.error(`FAIL [${code}]: ${payload.message || ""}`);
    else console.log("release-audit: PASS");
  }
  process.exit(code);
}

// ---- zip reader (central directory; stored + deflate) -----------------------
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a zip: EOCD not found");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad central directory");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const comp = buf.subarray(start, start + compSize);
    let data;
    if (method === 0) data = Buffer.from(comp);
    else if (method === 8) data = zlib.inflateRawSync(comp);
    else throw new Error(`unsupported compression ${method} for ${name}`);
    out.push({ name, data });
  }
  return out;
}

if (!fs.existsSync(zipPath)) finish(2, { message: `archive not found: ${zipPath}` });
let entries;
try { entries = readZip(fs.readFileSync(zipPath)); } catch (error) { finish(2, { message: `cannot read archive: ${error.message}` }); }

// Map archive entries to plugin-relative names (segment after `<pkg.name>/`).
const archive = new Map();
const outerFiles = [];
for (const entry of entries) {
  const segs = entry.name.replace(/\\/g, "/").split("/");
  const idx = segs.indexOf(PKG.name);
  if (idx < 0) { outerFiles.push(entry.name); continue; }
  archive.set(segs.slice(idx + 1).join("/"), entry.data);
}
if (archive.size === 0) finish(4, { message: `archive has no ${PKG.name}/ tree` });
note(`archive: ${path.basename(zipPath)} → ${archive.size} plugin files${outerFiles.length ? `, ${outerFiles.length} outer files` : ""}`);

// ---- 1. dev-only / forbidden artifacts inside the archive -------------------
const DEV_DIRS = ["test/", "tests/", "scripts/", "docs/", "doc/", "bench/", "benchmark/", "node_modules/", ".git/", ".github/", "coverage/", ".nyc_output/", ".vscode/", ".idea/"];
const DEV_FILE_RES = [
  /\.test\.(?:mjs|js|cjs)$/i, /\.spec\.(?:mjs|js|cjs)$/i, /(?:^|\/)helpers?\.mjs$/i,
  /(?:^|\/)\.env(?:\.|$)/i, /\.(?:log|tmp|bak|swp|swo)$/i, /(?:^|\/)\.DS_Store$/i, /(?:^|\/)Thumbs\.db$/i,
  /\.zip$/i, /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i,
  /\.(?:pem|key|p12|pfx|jks|keystore)$/i, /(?:^|\/)id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?$/i,
  /(?:^|\/)(?:ab-requests-|results-|acceptance-)[^/]*\.json$/i,
];
const forbidden = [];
for (const rel of archive.keys()) {
  if (DEV_DIRS.some((dir) => rel.startsWith(dir)) || DEV_FILE_RES.some((re) => re.test(rel))) forbidden.push(rel);
}
for (const name of outerFiles) {
  const base = name.split("/").pop();
  if (base !== "INSTALL.txt") forbidden.push(name);
}
if (forbidden.length) finish(3, { message: `dev-only/forbidden files inside archive: ${forbidden.slice(0, 10).join(", ")}`, forbidden });
note("dev-only: 0 dev/test/lock/env/key/log artifacts in the archive");

// ---- 2. bidirectional inventory --------------------------------------------
function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).replace(/\\/g, "/"));
  }
  return out;
}
const expected = new Set(["package.json"]);
const declaredProblems = [];
for (const entry of Array.isArray(PKG.files) ? PKG.files : []) {
  const full = path.join(PLUGIN_DIR, entry);
  if (!fs.existsSync(full)) { declaredProblems.push(`package.json files entry missing in repo: ${entry}`); continue; }
  if (fs.statSync(full).isDirectory()) for (const rel of walk(full)) expected.add(`${entry}/${rel}`);
  else expected.add(entry);
}
const archiveSet = new Set(archive.keys());
const AUX = new Set(["MANIFEST-SHA256.txt"]);
const missingInArchive = [...expected].filter((rel) => !archiveSet.has(rel));
const extraInArchive = [...archiveSet].filter((rel) => !expected.has(rel) && !AUX.has(rel));

const ALLOWED_REPO_DEV_DIRS = ["test/", "tests/", "scripts/", "docs/", "doc/", "bench/", "benchmark/", "node_modules/", ".git/", ".github/", "coverage/", ".nyc_output/", ".vscode/", ".idea/"];
const ALLOWED_REPO_DEV_FILE_RES = [/(?:^|\/)\.DS_Store$/i, /(?:^|\/)Thumbs\.db$/i, /\.(?:log|tmp|bak)$/i, /(?:^|\/)\.env(?:\..*)?$/i, /\.zip$/i];
const allRepoFiles = walk(PLUGIN_DIR);
const omittedFromArchive = allRepoFiles.filter((rel) => {
  if (expected.has(rel)) return false;
  if (ALLOWED_REPO_DEV_DIRS.some((dir) => rel.startsWith(dir))) return false;
  return !ALLOWED_REPO_DEV_FILE_RES.some((re) => re.test(rel));
});
const devOnlyExcluded = allRepoFiles.filter((rel) => !expected.has(rel) && !omittedFromArchive.includes(rel));

const inventoryProblems = [...declaredProblems];
if (missingInArchive.length) inventoryProblems.push(`declared files missing from archive (${missingInArchive.length}): ${missingInArchive.slice(0, 8).join(", ")}`);
if (extraInArchive.length) inventoryProblems.push(`archive files not declared in package.json/files (${extraInArchive.length}): ${extraInArchive.slice(0, 8).join(", ")}`);
if (omittedFromArchive.length) inventoryProblems.push(`repo files neither declared nor in a dev-only directory (${omittedFromArchive.length}): ${omittedFromArchive.slice(0, 8).join(", ")}`);
if (inventoryProblems.length) finish(4, { message: inventoryProblems.join(" | "), missingInArchive, extraInArchive, omittedFromArchive, declaredProblems });
note(`inventory: ${expected.size} declared repo files ⇄ ${archive.size} archive files, both directions complete; ${devOnlyExcluded.length} repo files are dev-only and excluded by design (test/ scripts/ docs/ bench/ …)`);

// ---- 3. privacy / secret pattern scan over archive text --------------------
const PRIVACY_RULES = [
  { id: "local-username", re: /qin[g]jiang/i },
  { id: "workspace-path", re: /deepseek-harness/i },
  { id: "windows-user-path", re: /[A-Za-z]:\\Users\\[^\\\s"']+/ },
  { id: "macos-user-path", re: /\/Users\/[A-Za-z0-9._-]+\// },
  { id: "test-temp-dir", re: /iron-purge-(?:test|verify|verify-selftest|ab|budget|profile)-[A-Za-z0-9-]+/ },
  { id: "appdata-temp", re: /AppData[\\/]+Local[\\/]+Temp/i },
  { id: "openai-style-key", re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { id: "github-token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { id: "github-fine-token", re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { id: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { id: "pem-private-key", re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/ },
  { id: "absolute-app-path", re: /[A-Za-z]:\\(?:deepseek-harness|Users)[\\/]/ },
];
const hits = [];
let scannedFiles = 0;
let scannedBytes = 0;
for (const [rel, data] of archive) {
  if (data.includes(0)) continue; // binary payloads are not expected in this archive
  const text = data.toString("utf8");
  scannedFiles += 1;
  scannedBytes += data.length;
  const lines = text.split(/\r?\n/);
  for (const rule of PRIVACY_RULES) {
    for (let i = 0; i < lines.length; i += 1) {
      const m = rule.re.exec(lines[i]);
      if (m) {
        hits.push({ file: rel, rule: rule.id, line: i + 1, excerpt: `${m[0].slice(0, 6)}…(${m[0].length} chars)` });
        break; // one hit per rule per file is enough for triage
      }
    }
  }
}
if (hits.length) finish(5, { message: `privacy/secret patterns found in ${hits.length} place(s): ${hits.map((h) => `${h.file}:${h.line} (${h.rule})`).slice(0, 8).join(", ")}`, hits });
note(`privacy: scanned ${scannedFiles} text files / ${scannedBytes} bytes — 0 local-path or secret-pattern hits`);

// ---- 4. byte comparison -----------------------------------------------------
const differences = [];
for (const rel of expected) {
  if (!archive.has(rel)) continue;
  if (!fs.readFileSync(path.join(PLUGIN_DIR, rel.split("/").join(path.sep))).equals(archive.get(rel))) differences.push(rel);
}
if (differences.length) finish(6, { message: `archive differs from repo for ${differences.length} file(s): ${differences.slice(0, 8).join(", ")}`, differences });
note(`bytes   : ${[...expected].filter((rel) => archive.has(rel)).length} declared files are byte-identical between archive and repository`);

finish(0, { archiveFiles: archive.size, declaredFiles: expected.size, privacyHits: 0, devArtifacts: 0 });
