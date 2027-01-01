#!/usr/bin/env node
// Read-only smoke check before (or after) installing on a host.
//
// It NEVER writes files, never opens sockets, never spawns a model call or
// edits the host: (1) checks the plugin tree for required runtime files,
// (2) audits static imports of runtime modules (only node: builtins and
// relative files; no http/https/net/tls/dns/dgram/child_process), (3) optionally
// reads an existing <home>/status.json and validates version + selftest shape.
//
// Usage: node scripts/smoke-host.mjs [--home <iron-purge state dir>]
//                                    [--root <plugin dir>] [--json]
// Exit codes: 0 ok · 2 structure missing · 3 status missing/stale ·
//             4 selftest degraded/failed · 5 forbidden import / unresolvable import.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
function option(name) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : "";
}
const ROOT = path.resolve(option("--root") || path.join(HERE, ".."));
const REPORT = [];
const say = (line) => REPORT.push(line);
const out = (payload) => { if (jsonOut) process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`); else { for (const line of REPORT) console.log(line); } };
function finish(code, payload) {
  out({ ok: code === 0, code, root: ROOT.replace(/\\/g, "/"), ...payload, lines: REPORT });
  process.exit(code);
}

const REQUIRED_FILES = [
  "package.json", "cordis.patch.yml", "index.mjs", "combat.mjs", "telemetry.mjs",
  "variants.mjs", "guards.mjs", "skills-store.mjs", "knowledge.mjs", "host-platform.mjs",
  "prompt.mjs", "settings.mjs", "status.mjs", "technical.mjs", "toggle.mjs",
  "default-prompt.md", "README.md", "LICENSE",
];
const REQUIRED_DIRS = ["vendor", "skills", "variants"];
const ALLOWED_NODE_MODULES = new Set([
  "node:fs", "node:path", "node:url", "node:os", "node:zlib", "node:crypto", "node:child_process", "node:test", "node:assert", "node:assert/strict", "node:perf_hooks",
]);
const FORBIDDEN_SPECIFIERS = new Set(["http", "https", "net", "tls", "dgram", "dns", "node:http", "node:https", "node:net", "node:tls", "node:dgram", "node:dns"]);

// ---- 1. structure -----------------------------------------------------------
const missing = [];
for (const rel of REQUIRED_FILES) if (!fs.existsSync(path.join(ROOT, rel))) missing.push(rel);
for (const dir of REQUIRED_DIRS) if (!fs.existsSync(path.join(ROOT, dir)) || !fs.statSync(path.join(ROOT, dir)).isDirectory()) missing.push(`${dir}/`);
if (missing.length) finish(2, { stage: "structure", missing });
let pkg;
try { pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8").replace(/^\uFEFF/, "")); }
catch { finish(2, { stage: "structure", missing: ["package.json (unreadable)"] }); }
if (typeof pkg.version !== "string" || !pkg.version) finish(2, { stage: "structure", missing: ["package.json version"] });
if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) finish(2, { stage: "structure", missing: ["third-party dependencies not allowed"] });
const vendorJs = fs.readdirSync(path.join(ROOT, "vendor")).filter((f) => /\.(?:js|mjs)$/.test(f));
const skillDocs = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "THIRD-PARTY-LICENSES") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".md")) skillDocs.push(full);
  }
})(path.join(ROOT, "skills"));
if (vendorJs.length < 8) finish(2, { stage: "structure", missing: ["vendor/ runtime modules"] });
if (skillDocs.length < 50) finish(2, { stage: "structure", missing: [`skills/ documents (found ${skillDocs.length})`] });
say(`structure: OK (${REQUIRED_FILES.length} required files, ${vendorJs.length} vendor JS, ${skillDocs.length} skill documents, version ${pkg.version})`);

// ---- 2. static import audit (runtime modules only; test/scripts excluded) ---
const runtimeFiles = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "test" || entry.name === "scripts" || entry.name === "skills" || entry.name === "variants") continue;
      walk(full);
    } else if (/\.(?:mjs|js)$/.test(entry.name)) runtimeFiles.push(full);
  }
})(ROOT);

const importRe = /(?:import\s+(?:[^"'`;]*?\s+from\s+)?|export\s+[^"'`;]*?\s+from\s+|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/g;
const forbidden = [];
const unresolved = [];
let importCount = 0;
for (const file of runtimeFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(importRe)) {
    const spec = m[1];
    importCount += 1;
    if (spec.startsWith(".")) {
      const base = path.resolve(path.dirname(file), spec);
      const exists = fs.existsSync(base) || fs.existsSync(`${base}.js`) || fs.existsSync(`${base}.mjs`) || fs.existsSync(path.join(base, "index.js")) || fs.existsSync(path.join(base, "index.mjs"));
      if (!exists) unresolved.push(`${rel} → ${spec}`);
      continue;
    }
    if (FORBIDDEN_SPECIFIERS.has(spec) || FORBIDDEN_SPECIFIERS.has(spec.replace(/^node:/, ""))) { forbidden.push(`${rel} → ${spec}`); continue; }
    if (!spec.startsWith("node:")) forbidden.push(`${rel} → ${spec} (third-party import)`);
    else if (!ALLOWED_NODE_MODULES.has(spec)) forbidden.push(`${rel} → ${spec} (builtin outside the allow-list)`);
  }
}
if (forbidden.length) finish(5, { stage: "imports", forbidden, scanned: runtimeFiles.length });
if (unresolved.length) finish(5, { stage: "imports", unresolved, scanned: runtimeFiles.length });
say(`imports  : OK (${runtimeFiles.length} runtime files, ${importCount} static imports; only node: builtins + relative files)`);

// ---- 3. optional read-only status.json validation ---------------------------
const home = option("--home") || process.env.IRON_PURGE_HOME || (process.env.DSH_IOS_DATA ? path.join(process.env.DSH_IOS_DATA, "iron-purge") : "");
let statusChecked = false;
if (home) {
  const statusFile = path.join(home, "status.json");
  if (!fs.existsSync(statusFile)) finish(3, { stage: "status", statusFile: statusFile.replace(/\\/g, "/"), reason: "status.json not found" });
  let status;
  try { status = JSON.parse(fs.readFileSync(statusFile, "utf8")); } catch { finish(3, { stage: "status", reason: "status.json is not valid JSON" }); }
  if (status?.version !== pkg.version) finish(3, { stage: "status", reason: `status version ${status?.version || "(none)"} != package ${pkg.version}` });
  if (!status?.selftest || !Array.isArray(status.selftest.checks)) finish(3, { stage: "status", reason: "selftest section missing (older status format?)" });
  if (status.selftest.ok !== true || status.state?.degraded === true) {
    finish(4, { stage: "status", reason: "selftest failed or plugin is degraded", failed: status.selftest.failed || [], reasons: status.selftest.reasons || [] });
  }
  statusChecked = true;
  say(`status   : OK (${statusFile.replace(/\\/g, "/")}); selftest ${status.selftest.checks.length} checks passed, degraded=${status.state?.degraded === true}`);
} else {
  say("status   : skipped (no --home / IRON_PURGE_HOME / DSH_IOS_DATA provided)");
}

finish(0, { stage: "done", version: pkg.version, statusChecked, runtimeFiles: runtimeFiles.length });
