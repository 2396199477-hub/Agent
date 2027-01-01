// Documentation consistency: version strings, skill counts, routes, provenance.
// Reads repository files only; never writes outside the repo.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTE } from "../index.mjs";
import { DEFAULT_SETTINGS } from "../settings.mjs";
import { fakeCtx, makePlugin, makeTempDir, rmDir } from "./helpers.mjs";

const PLUGIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_DIR = path.resolve(PLUGIN_DIR, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));

const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");

function skillDocs() {
  const root = path.join(PLUGIN_DIR, "skills");
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "THIRD-PARTY-LICENSES") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) out.push(path.relative(root, full).replace(/\\/g, "/"));
    }
  };
  walk(root);
  return out;
}

test("version: package.json, plugin README, root README badge and CHANGELOG agree", () => {
  const version = PKG.version;
  const pluginReadme = read(PLUGIN_DIR, "README.md");
  assert.ok(pluginReadme.split(/\r?\n/)[0].includes(version), "plugin README first line carries the version");
  const rootReadme = read(REPO_DIR, "README.md");
  assert.ok(rootReadme.includes(`version-${version.replace(/-/g, "--")}`), "root README badge shows the package version");
  const changelog = read(REPO_DIR, "CHANGELOG.md");
  assert.ok(changelog.includes(`[${version}]`), "CHANGELOG has a section for this version");
  assert.equal(pluginReadme.includes(version), true);
});

test("skill counts in READMEs match the files on disk", () => {
  const docs = skillDocs();
  assert.ok(docs.length >= 52, `expected at least 52 skill documents, found ${docs.length}`);
  const rootReadme = read(REPO_DIR, "README.md");
  const m = /共\s*(\d+)\s*篇技能文档/.exec(rootReadme);
  assert.ok(m, "root README states the total skill-document count");
  assert.equal(Number(m[1]), docs.length, "README total matches actual skill files");
  const byDir = {};
  for (const rel of docs) {
    const dir = rel.split("/")[0];
    byDir[dir] = (byDir[dir] || 0) + 1;
  }
  for (const dir of ["reverse", "crack", "pentest", "redteam"]) {
    const re = new RegExp(`${dir}\\s*(\\d+)`);
    const hit = re.exec(rootReadme);
    if (hit) assert.equal(Number(hit[1]), byDir[dir] || 0, `${dir} count in README matches disk`);
  }
});

test("routes documented in README match the registered API", () => {
  const rootReadme = read(REPO_DIR, "README.md");
  for (const suffix of ["status", "toggle", "settings", "prompt", "skills", "selftest", "variant", "knowledge", "custom-skills", "custom-skills/remove", "custom-skills/clear"]) {
    assert.ok(rootReadme.includes(`/api/iron-purge/${suffix}`), `README documents /api/iron-purge/${suffix}`);
  }
});

test("every registered API path is documented in the root README and vice versa", () => {
  const rootReadme = read(REPO_DIR, "README.md");
  const documented = new Set([...rootReadme.matchAll(/\/api\/iron-purge\/[a-z0-9-]+(?:\/[a-z0-9-]+)*/g)].map((m) => m[0]));
  const home = makeTempDir();
  const state = fakeCtx();
  makePlugin({ state, home });
  try {
    const registered = new Set(state.routes.map((r) => r.path));
    assert.equal(registered.size > 0, true);
    assert.deepEqual([...documented].sort(), [...registered].sort());
    assert.equal([...registered].every((p) => p.startsWith(`${ROUTE}/`)), true);
  } finally { rmDir(home); }
});

test("every DEFAULT_SETTINGS key is documented in the root README settings table, and nothing extra", () => {
  const rootReadme = read(REPO_DIR, "README.md");
  const section = (rootReadme.split("### 默认设置")[1] || "").split("\n## ")[0];
  const documented = [...new Set([...section.matchAll(/^\|\s*`([A-Za-z]+)`\s*\|/gm)].map((m) => m[1]))];
  assert.deepEqual(documented.sort(), Object.keys(DEFAULT_SETTINGS).sort());
});

test("docs/PROVENANCE.md exists, records the borrowed-ideas boundary and does not claim copied code", () => {
  const file = path.join(REPO_DIR, "docs", "PROVENANCE.md");
  assert.equal(fs.existsSync(file), true);
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes("无限N代"), "names the project whose ideas were studied");
  assert.ok(text.includes("未复制"), "explicit no-copy statement");
  assert.ok(text.includes("非商业"), "records the license risk");
  assert.ok(text.includes("MIT"), "records this repository's license");
});

test("package manifest: test/verify scripts and dev files declared, runtime files listed", () => {
  assert.ok(PKG.scripts && typeof PKG.scripts.test === "string");
  assert.ok(PKG.scripts["verify:release"].includes("verify-release.mjs"));
  assert.ok(PKG.scripts.check.includes("syntax-check.mjs"));
  for (const file of ["combat.mjs", "telemetry.mjs", "variants.mjs", "guards.mjs", "variants", "skills-store.mjs", "knowledge.mjs", "index.mjs"]) assert.ok(PKG.files.includes(file), `${file} in package files`);
  for (const rel of ["scripts/verify-release.mjs", "scripts/verify-release.selftest.mjs", "scripts/pack-release.mjs", "scripts/syntax-check.mjs", "scripts/bench-local.mjs", "scripts/smoke-host.mjs", "scripts/context-budget.mjs", "scripts/ab-requests.mjs", "scripts/ab-score.mjs", "scripts/release-audit.mjs", "scripts/acceptance.mjs", "scripts/acceptance-lib.mjs", "scripts/privacy-audit.mjs", "scripts/test-baseline.mjs", "scripts/soak.mjs", "scripts/install-audit.mjs"]) {
    assert.equal(fs.existsSync(path.join(PLUGIN_DIR, rel)), true, `${rel} exists`);
  }
  for (const rel of ["test/helpers.mjs", "test/sensitive-mask.test.mjs", "test/refusal-detect.test.mjs", "test/settings-toggle.test.mjs", "test/routes.test.mjs", "test/lifecycle.test.mjs", "test/compat-selftest.test.mjs", "test/telemetry.test.mjs", "test/p1-features.test.mjs", "test/p2-features.test.mjs", "test/p3-features.test.mjs", "test/p4-features.test.mjs", "test/p5-features.test.mjs", "test/p6-audit-acceptance.test.mjs", "test/p7-features.test.mjs", "test/p8-trust-baseline.test.mjs", "test/p9-immutability.test.mjs", "test/p10-integrity.test.mjs", "test/p11-fix-regression.test.mjs", "test/p12-alias-guard.test.mjs", "test/p13-g1-skill-catalog.test.mjs", "test/p14-g2-persistence.test.mjs", "test/p15-g3-stability.test.mjs", "test/p16-g4-compat.test.mjs", "test/p17-g5-diagnostics.test.mjs", "test/p18-g6-install-audit.test.mjs", "test/docs-consistency.test.mjs"]) {
    assert.equal(fs.existsSync(path.join(PLUGIN_DIR, rel)), true, `${rel} exists`);
  }
  assert.equal(PKG.dependencies, undefined, "no third-party runtime dependencies");
});
