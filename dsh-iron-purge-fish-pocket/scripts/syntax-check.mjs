#!/usr/bin/env node
// Syntax-check every JavaScript file that ships with (or tests) this plugin.
// Uses only Node built-ins; spawns `node --check` per file so ESM syntax and
// top-level await are validated without importing any module.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(?:mjs|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(ROOT).sort();
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failed += 1;
    console.error(`syntax FAIL ${path.relative(ROOT, file).replace(/\\/g, "/")}`);
    console.error(String(result.stderr || result.stdout || "").trim());
  }
}
console.log(`syntax-check: ${files.length - failed}/${files.length} files OK`);
process.exit(failed ? 1 : 0);
