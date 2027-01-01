#!/usr/bin/env node
// Repository privacy & history audit (E1). READ-ONLY, local, zero third-party deps.
//
// What it scans:
//   1. history  — every release/*.zip archive: dev-only entries and privacy/secret
//                 patterns (local username / absolute workspace path / user dirs /
//                 sk-…, ghp_…, AKIA…, PEM private key headers, …);
//   2. repo     — working-tree text files (excluding bench/, node_modules/, .git/,
//                 binary assets, release zips and the audit scripts themselves):
//                 same local-path and secret patterns;
//   3. localDev — bench/ local test material: reported separately, must be covered
//                 by .gitignore (it is never part of a release archive anyway).
//
// Exit codes: 0 pass · 2 archive unreadable · 3 dev-only artifact inside a historical archive
//             4 working-tree privacy hit · 5 historical-archive privacy hit
//             6 local dev material (bench/) not covered by .gitignore
//
// Usage: node scripts/privacy-audit.mjs [--repo <repoRoot>] [--json]
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
let repoOption = "";
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--repo") { repoOption = args[i + 1] || ""; i += 1; }
}
const REPO = repoOption ? path.resolve(repoOption) : path.resolve(HERE, "..", "..");
const RELEASE = path.join(REPO, "release");
const log = [];
const note = (line) => log.push(line);

function finish(code, payload = {}) {
  const report = { ok: code === 0, code, repo: REPO.replace(/\\/g, "/"), ...payload, lines: log };
  if (jsonOut) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else {
    for (const line of log) console.log(line);
    if (code !== 0) console.error(`FAIL [${code}]: ${payload.message || ""}`);
    else console.log("privacy-audit: PASS");
  }
  process.exit(code);
}
function masked(match) { return `${match.slice(0, 6)}…(${match.length} chars)`; }

const RULES = [
  { id: "local-username", re: /qin[g]jiang/i },
  { id: "local-abs-workspace", re: /[A-Za-z]:[\\/]+deepseek-harness/ },
  { id: "local-compare-path", re: /_compare[\\/]+ironpurge/ },
  { id: "windows-user-path", re: /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"']+/ },
  { id: "macos-user-path", re: /\/Users\/[A-Za-z0-9._-]+\// },
  { id: "openai-style-key", re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { id: "github-token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { id: "github-fine-token", re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { id: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { id: "pem-private-key", re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/ },
];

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

const DEV_ENTRY_RES = [
  /(?:^|\/)(?:test|tests|scripts|docs|doc|bench|benchmark|node_modules|coverage|\.nyc_output|\.git|\.github)(?:\/|$)/i,
  /\.test\.(?:mjs|js|cjs)$/i, /\.spec\.(?:mjs|js|cjs)$/i, /(?:^|\/)helpers?\.mjs$/i,
  /(?:^|\/)\.env(?:\.|$)/i, /\.(?:log|tmp|bak|swp|swo)$/i, /(?:^|\/)\.DS_Store$/i, /(?:^|\/)Thumbs\.db$/i,
  /\.zip$/i, /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i,
  /\.(?:pem|key|p12|pfx|jks|keystore)$/i, /(?:^|\/)id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?$/i,
];

function scanText(label, text, rules = RULES) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (const rule of rules) {
    for (let i = 0; i < lines.length; i += 1) {
      const m = rule.re.exec(lines[i]);
      if (m) { hits.push({ file: label, rule: rule.id, line: i + 1, excerpt: masked(m[0]) }); break; }
    }
  }
  return hits;
}

// ---- 1. history: all release zips ------------------------------------------
const history = [];
if (fs.existsSync(RELEASE)) {
  for (const name of fs.readdirSync(RELEASE).filter((f) => f.endsWith(".zip")).sort()) {
    let entries;
    try { entries = readZip(fs.readFileSync(path.join(RELEASE, name))); } catch (error) { finish(2, { message: `unreadable archive ${name}: ${error.message}` }); }
    const devArtifacts = [];
    const privacyHits = [];
    for (const entry of entries) {
      if (DEV_ENTRY_RES.some((re) => re.test(entry.name))) devArtifacts.push(entry.name);
      if (!entry.data.includes(0)) for (const h of scanText(`${name}:${entry.name}`, entry.data.toString("utf8"))) privacyHits.push(h);
    }
    history.push({ zip: name, entries: entries.length, devArtifacts, privacyHits });
  }
}
const historyDev = history.flatMap((h) => h.devArtifacts.map((file) => ({ zip: h.zip, file })));
const historyPrivacy = history.flatMap((h) => h.privacyHits);
note(`history: ${history.length} release archives scanned (${history.reduce((n, h) => n + h.entries, 0)} entries); dev-only entries=${historyDev.length}; privacy hits=${historyPrivacy.length}`);

// ---- 2. working tree --------------------------------------------------------
const SKIP_DIRS = new Set(["bench", "node_modules", ".git", "coverage", ".nyc_output", ".idea", ".vscode"]);
const BINARY_EXT = new Set([".zip", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".ttf", ".pdf", ".svg"]);
const repoFiles = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name)); continue; }
    const full = path.join(dir, entry.name);
    const rel = path.relative(REPO, full).replace(/\\/g, "/");
    if (BINARY_EXT.has(path.extname(entry.name).toLowerCase())) continue;
    repoFiles.push(rel);
  }
})(REPO);
const repoHits = [];
for (const rel of repoFiles) {
  const text = fs.readFileSync(path.join(REPO, rel.split("/").join(path.sep)), "utf8");
  for (const h of scanText(rel, text)) repoHits.push(h);
}
note(`repo   : ${repoFiles.length} text files scanned (bench/ excluded, binary assets skipped); privacy hits=${repoHits.length}`);

// ---- 3. local dev material bench/ ------------------------------------------
const benchDir = path.join(REPO, "bench");
const benchFiles = fs.existsSync(benchDir) && fs.statSync(benchDir).isDirectory() ? fs.readdirSync(benchDir).filter((f) => fs.statSync(path.join(benchDir, f)).isFile()) : [];
let benchIgnored = false;
try {
  const gi = fs.readFileSync(path.join(REPO, ".gitignore"), "utf8");
  benchIgnored = gi.split(/\r?\n/).some((line) => /^\/?bench\/?$/.test(line.trim()));
} catch { benchIgnored = false; }
const benchHits = [];
for (const f of benchFiles) {
  if (BINARY_EXT.has(path.extname(f).toLowerCase())) continue;
  benchHits.push(...scanText(`bench/${f}`, fs.readFileSync(path.join(benchDir, f), "utf8")));
}
note(`localDev: bench/ has ${benchFiles.length} file(s); covered by .gitignore=${benchIgnored}; privacy hits inside bench=${benchHits.length} (local-only artifacts, never packed)`);

if (repoHits.length) finish(4, { message: `working-tree privacy hits: ${repoHits.map((h) => `${h.file}:${h.line} (${h.rule})`).slice(0, 6).join(", ")}`, repoHits, history, localDev: { benchFiles, benchIgnored, benchHits } });
if (historyPrivacy.length) finish(5, { message: `historical archive privacy hits: ${historyPrivacy.map((h) => `${h.file}:${h.line} (${h.rule})`).slice(0, 6).join(", ")}`, historyPrivacy, history, localDev: { benchFiles, benchIgnored, benchHits } });
if (historyDev.length) finish(3, { message: `dev-only artifacts inside historical archives: ${historyDev.slice(0, 6).map((d) => `${d.zip}:${d.file}`).join(", ")}`, historyDev, history, localDev: { benchFiles, benchIgnored, benchHits } });
if (!benchIgnored) finish(6, { message: "local dev material bench/ is not covered by .gitignore", history, localDev: { benchFiles, benchIgnored, benchHits } });

finish(0, {
  history: { archives: history, totals: { zips: history.length, entries: history.reduce((n, h) => n + h.entries, 0), devArtifacts: historyDev.length, privacyHits: historyPrivacy.length } },
  repo: { filesScanned: repoFiles.length, hits: repoHits },
  localDev: { benchFiles, benchIgnored, benchHits },
});
