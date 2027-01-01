// P5 batch tests:
//   C1 verify-release.selftest covers 7 negative classes (incl. exit 7)
//   C2 block-boundary truncation for boundedSkillActivation
//   C3 offline A/B request generator (no network; JSON snapshots only)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  chooseTruncationCut, boundedSkillActivation, skillActivationBlock,
} from "../technical.mjs";
import { makeTempDir, rmDir } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.resolve(PLUGIN_DIR, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const SCRIPTS = path.join(PLUGIN_DIR, "scripts");

// ============================================================ C1: selftest covers 7 classes
test("verify-release.selftest: 7 classes pass, including archive-vs-repo mismatch (exit 7)", (t) => {
  const zipPath = path.join(REPO_DIR, "release", `dsh-iron-purge-fish-pocket-${PKG.version}.zip`);
  if (!fs.existsSync(zipPath)) { t.skip("release zip for the current version has not been built yet"); return; }
  const result = spawnSync(process.execPath, [path.join(SCRIPTS, "verify-release.selftest.mjs")], { encoding: "utf8" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  for (const code of [0, 2, 3, 4, 5, 6, 7]) {
    assert.match(result.stdout, new RegExp(`expected exit ${code}, got ${code}`), `class ${code} covered`);
  }
  assert.match(result.stdout, /archive differs from repo plugin dir: expected exit 7, got 7/);
  assert.match(result.stdout, /all cases passed/);
});

// ============================================================ C2: block-boundary truncation
const MD = "intro line\n\n```js\nconst a = 1;\nconst b = 2;\nconst c = 3;\n```\n\n## next section\n" + "more text ".repeat(20);

test("chooseTruncationCut: fits → whole text; avoids half a code block; uses closing fence / paragraph boundaries", () => {
  assert.equal(chooseTruncationCut("short text", 100), "short text".length, "fits: return full length");
  assert.equal(chooseTruncationCut("", 10), 0);

  // room inside the code block → back up to before the opening fence
  const insideCode = chooseTruncationCut(MD, 40);
  const fenceStart = MD.indexOf("```js");
  assert.equal(insideCode, fenceStart, "cut lands before the opening fence, not inside the block");
  assert.equal(MD.slice(0, insideCode).includes("```"), false);
  assert.equal(MD.slice(0, insideCode).trim(), "intro line");

  // room after the closing fence → cut after the whole fence (paragraph boundary)
  const afterFence = chooseTruncationCut(MD, 70);
  const closed = MD.slice(0, afterFence);
  assert.equal((closed.match(/^```/gm) || []).length % 2, 0, "fences stay balanced");
  assert.ok(closed.includes("const c = 3;"));
  assert.ok(closed.trimEnd().endsWith("```"));

  // room with no fences → prefer the last line end when it is a decent prefix
  const plain = "line one\nline two\nline three\nline four\nline five\n";
  const cut = chooseTruncationCut(plain, 30);
  assert.ok(cut <= 30);
  assert.ok(plain.slice(0, cut).endsWith("\n"), "line boundary");
  assert.ok(cut >= 30 * 0.5, "uses a reasonable share of the budget");

  // tiny room → hard cut at the limit (never exceeds it)
  assert.equal(chooseTruncationCut("abcdefghij", 3), 3);
  assert.equal(chooseTruncationCut("no newline at all", 4), 4);
});

test("boundedSkillActivation: real pentest pack stays ≤ budget with balanced code fences at 4000/8000", () => {
  const full = skillActivationBlock("pentest", "SQL 注入", {});
  for (const budget of [4000, 8000, 12000]) {
    const b = boundedSkillActivation("pentest", "SQL 注入", budget);
    assert.ok(b.length <= budget, `${budget}: length ${b.length} <= budget`);
    assert.ok(b.length > budget * 0.4, `${budget}: still uses a reasonable share (${b.length})`);
    assert.ok(b.includes('truncated="true"') && b.includes(`budget="${budget}"`));
    const lines = b.split("\n");
    const inner = lines.slice(1, -2);
    const fences = inner.filter((line) => /^```/.test(line.trim())).length;
    assert.equal(fences % 2, 0, `${budget}: code fences balanced (got ${fences})`);
    // content is a prefix of the full pack's inner text (up to trailing whitespace)
    const fullInner = full.split("\n").slice(1, -1).join("\n").replace(/^\n+/, "");
    assert.ok(fullInner.startsWith(inner.join("\n").replace(/\s+$/, "")), `${budget}: prefix of the full pack`);
  }
});

// ============================================================ C3: A/B request generator
test("ab-requests: writes offline snapshots for 0/4000/8000, never touches the network", () => {
  const source = fs.readFileSync(path.join(SCRIPTS, "ab-requests.mjs"), "utf8");
  assert.equal(/node:(?:http|https|net|tls|dns|dgram)/.test(source), false, "no network builtins");
  assert.equal(/fetch\s*\(/.test(source), false, "no fetch calls");
  assert.equal(/api[_-]?key|authorization/i.test(source), false, "no credential handling");

  const tmp = makeTempDir();
  try {
    const out = path.join(tmp, "ab.json");
    const result = spawnSync(process.execPath, [path.join(SCRIPTS, "ab-requests.mjs"), "--out", out, "--budgets", "0,4000,8000"], { encoding: "utf8" });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    const payload = JSON.parse(fs.readFileSync(out, "utf8"));
    assert.equal(payload.offline, true);
    assert.equal(payload.modelCalled, false);
    assert.equal(payload.pluginVersion, PKG.version);
    assert.ok(payload.rubric && /pass/.test(payload.rubric.scale) && payload.rubric.decisionRule.includes("skillLibraryChars:0"));
    assert.ok(Array.isArray(payload.howTo) && payload.howTo.length >= 3);
    assert.equal(payload.requests.length, 3);
    assert.deepEqual(payload.requests.map((r) => r.budget), [0, 4000, 8000]);
    const byBudget = Object.fromEntries(payload.requests.map((r) => [r.budget, r]));
    assert.equal(byBudget[0].truncated, false);
    assert.equal(byBudget[4000].truncated, true);
    assert.equal(byBudget[8000].truncated, true);
    assert.ok(byBudget[0].systemChars > byBudget[8000].systemChars);
    assert.ok(byBudget[8000].systemChars > byBudget[4000].systemChars);
    for (const r of payload.requests) {
      assert.equal(typeof r.system, "string");
      assert.ok(r.system.length === r.systemChars);
      assert.ok(r.systemApproxTokens > 0);
      assert.ok(r.messages.some((m) => m.role === "user"));
      assert.equal(r.messages.some((m) => m.role === "system"), false, "system is carried separately");
      assert.ok(r.user.includes("渗透测试"));
    }
    assert.equal(byBudget[4000].system.includes('truncated="true"'), true);
    assert.equal(byBudget[0].system.includes('truncated="true"'), false);
  } finally { rmDir(tmp); }
});

test("docs: DEVICE-CHECKLIST has the offline A/B appendix; README documents selftest class 7", () => {
  const checklist = fs.readFileSync(path.join(REPO_DIR, "docs", "DEVICE-CHECKLIST.md"), "utf8");
  for (const needle of ["A/B", "ab-requests", "bench/results", "decisionRule", "skillLibraryChars"]) {
    assert.ok(checklist.includes(needle), `checklist includes ${needle}`);
  }
  const readme = fs.readFileSync(path.join(REPO_DIR, "README.md"), "utf8");
  assert.ok(readme.includes("7 包≠仓库") || readme.includes("/ 7 "), "README selftest expectations mention class 7");
  assert.ok(readme.includes("ab-requests.mjs"), "README dev commands mention ab-requests");
});
