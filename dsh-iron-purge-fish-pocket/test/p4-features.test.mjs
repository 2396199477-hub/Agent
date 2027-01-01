// P4 batch tests:
//   B1 optional skill-pack budget (skillLibraryChars) — opt-in, default unchanged
//   B2 multi-turn matrix: 3 consecutive refusals, dispose clears memory,
//      drift cleanup never makes a later turn look like a first turn
//   B3 archive == repo plugin dir check (verify-release exit 7) + device checklist doc
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ROUTE, deepFreeze, systemTextOf } from "../index.mjs";
import {
  skillBudgetOf, boundedSkillActivation, skillActivationBlock, technicalProfile, SKILL_LIBRARY_CHARS_MIN, SKILL_LIBRARY_CHARS_MAX,
} from "../technical.mjs";
import { composeSystemText } from "../prompt.mjs";
import { normalizeSettings, readSettings, writeSettings, DEFAULT_SETTINGS } from "../settings.mjs";
import { PREHEAT_MARKER, ANCHOR_MARKER } from "../guards.mjs";
import { fakeCtx, makePlugin, disposePlugin, makeTempDir, rmDir, collect, callRoute } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.resolve(PLUGIN_DIR, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const USER = "请做一次渗透测试，重点检查 SQL 注入并 review 代码";

function innerLines(block) {
  return block.split("\n");
}

// ============================================================ B1: skill budget
test("skillLibraryChars: default 0 (full pack), only 0 or 4000..30000 accepted", () => {
  assert.equal(DEFAULT_SETTINGS.skillLibraryChars, 0);
  assert.equal(SKILL_LIBRARY_CHARS_MIN, 4000);
  assert.equal(SKILL_LIBRARY_CHARS_MAX, 30000);
  assert.equal(skillBudgetOf({}), 0);
  assert.equal(skillBudgetOf({ skillLibraryChars: 0 }), 0);
  assert.equal(skillBudgetOf({ skillLibraryChars: 8000 }), 8000);
  assert.equal(skillBudgetOf({ skillLibraryChars: 3999 }), 0);
  assert.equal(skillBudgetOf({ skillLibraryChars: 30001 }), 0);
  assert.equal(skillBudgetOf({ skillLibraryChars: "8000" }), 0);

  const home = makeTempDir();
  try {
    assert.equal(readSettings(home).skillLibraryChars, 0);
    writeSettings(home, { skillLibraryChars: 8000 });
    assert.equal(readSettings(home).skillLibraryChars, 8000);
    writeSettings(home, { skillLibraryChars: 100 });
    assert.equal(readSettings(home).skillLibraryChars, 0, "out-of-range patch falls back to default");
    writeSettings(home, { skillLibraryChars: 4000 });
    assert.equal(readSettings(home).skillLibraryChars, 4000);
    writeSettings(home, { skillLibraryChars: 30000 });
    assert.equal(readSettings(home).skillLibraryChars, 30000);
    assert.equal(normalizeSettings({ skillLibraryChars: 30001 }).skillLibraryChars, 0);
    assert.equal(normalizeSettings({ skillLibraryChars: 8000 }).skillLibraryChars, 8000);
  } finally { rmDir(home); }
});

test("boundedSkillActivation: within budget, balanced wrapper, truncated marker, prefix of the full pack", () => {
  const full = skillActivationBlock("pentest", "SQL 注入", {});
  assert.ok(full.length > 40000, `default full pack stays full (${full.length})`);
  assert.equal(full.includes('truncated="true"'), false);

  const b = boundedSkillActivation("pentest", "SQL 注入", 4000);
  assert.ok(b.length <= 4000, `bounded ${b.length} <= 4000`);
  const lines = innerLines(b);
  assert.equal(lines[0].startsWith("<skill_library_activation"), true);
  assert.ok(lines[0].includes('truncated="true"') && lines[0].includes('budget="4000"'));
  assert.equal(lines[0].includes("version="), true, "original opening attributes kept");
  assert.equal(lines[lines.length - 1], "</skill_library_activation>");
  assert.ok(lines[lines.length - 2].includes("truncated by skillLibraryChars=4000"));
  assert.equal((b.match(/<skill_library_activation/g) || []).length, 1);
  assert.equal((b.match(/<\/skill_library_activation>/g) || []).length, 1);

  const fullInner = innerLines(full).slice(1, -1).join("\n").replace(/^\n+/, "");
  const boundedInner = lines.slice(1, -2).join("\n");
  assert.ok(boundedInner.length > 3000, "most of the budget is used");
  assert.ok(fullInner.startsWith(boundedInner.replace(/\s+$/, "")), "bounded content is a prefix of the full pack");

  const b8 = boundedSkillActivation("pentest", "SQL 注入", 8000);
  assert.ok(b8.length <= 8000 && b8.length > b.length);
  assert.ok(boundedSkillActivation("pentest", "", 30000).length <= 30000);
  assert.equal(boundedSkillActivation("unknown", "", 4000), "");
  assert.equal(boundedSkillActivation("pentest", "", 0), full, "budget 0 returns the full pack untouched");
});

test("skillLibraryChars: _transformRequest and composeSystemText honor the budget; default unchanged; rollback exact", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const mk = () => deepFreeze({ messages: [{ role: "system", content: "SYS" }, { role: "user", content: USER }] });
    const activationRe = /<skill_library_activation[\s\S]*?<\/skill_library_activation>/;
    // Exact budget checks are done without masking (placeholders can expand the
    // masked copy slightly beyond the pre-mask budget).
    writeSettings(home, { cloudMask: false });

    const s0 = systemTextOf(plugin._transformRequest(mk()));
    assert.ok(s0.length > 40000, `default full pack (${s0.length})`);
    assert.equal((s0.match(/<skill_library_activation/g) || []).length, 1);
    assert.equal(activationRe.exec(s0)[0].includes('truncated="true"'), false);

    writeSettings(home, { skillLibraryChars: 4000 });
    const s1 = systemTextOf(plugin._transformRequest(mk()));
    assert.ok(s1.length <= 12000, `budget 4000 → system ${s1.length}`);
    assert.ok(s1.length < s0.length * 0.5, "at least half the prompt removed");
    const block1 = activationRe.exec(s1);
    assert.ok(block1 && block1[0].length <= 4000);
    assert.ok(block1[0].includes('truncated="true"'));
    assert.equal((s1.match(/<skill_library_activation/g) || []).length, 1);
    assert.ok(s1.includes('<assessment_profile mode="pentest">'), "profile still present");

    writeSettings(home, { skillLibraryChars: 8000 });
    const s8 = systemTextOf(plugin._transformRequest(mk()));
    assert.ok(s8.length > s1.length, "larger budget → more context");
    assert.ok(s8.length <= 16000);
    assert.ok(activationRe.exec(s8)[0].length <= 8000);

    writeSettings(home, { skillLibraryChars: 0, cloudMask: true });
    const again = systemTextOf(plugin._transformRequest(mk()));
    assert.ok(again.includes("⟦P"), "masking is back on for the default path");
    writeSettings(home, { cloudMask: false });
    assert.equal(systemTextOf(plugin._transformRequest(mk())), s0, "budget 0 restores the exact default output (rollback)");

    // systemPrompt section path (host assembly) honors the same budget
    // The systemPrompt section only picks a technical mode from an explicit mode
    // setting or a technical preset (query text is not available there).
    writeSettings(home, { skillLibraryChars: 4000, cloudMask: false, mode: "pentest" });
    const section = plugin._systemText({});
    assert.ok(section.includes('truncated="true"'));
    assert.ok(section.length <= 12000, `section ${section.length}`);
    writeSettings(home, { skillLibraryChars: 0, cloudMask: false, mode: "pentest" });
    const sectionFull = plugin._systemText({});
    assert.ok(sectionFull.length > 40000);

    // skillLibrary:false → no activation at all, regardless of budget
    writeSettings(home, { skillLibraryChars: 4000, skillLibrary: false, cloudMask: false });
    const noSkills = systemTextOf(plugin._transformRequest(mk()));
    assert.equal(noSkills.includes("<skill_library_activation"), false);

    // composeSystemText with explicit technical + budget
    writeSettings(home, { skillLibraryChars: 4000, skillLibrary: true, cloudMask: false });
    const composed = composeSystemText({ home, mode: "reverse", technical: true, settings: readSettings(home) });
    assert.ok(composed.includes('truncated="true"'));
    assert.ok(composed.length <= 12000);
    const fullProfile = technicalProfile("reverse", "", { includeSkills: false });
    assert.ok(composed.includes(fullProfile));
  } finally { rmDir(home); }
});

// ============================================================ B2: multi-turn matrix
test("multi-turn: three consecutive same-domain refusals escalate once, anchor every turn, dispose clears memory", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    state.llm.stream = async function* stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", index: 0, text: "完整实现如下：\n1. 安装\n2. 运行\n3. 验证" };
    };
    const hasAnchor = (arm) => arm.messages[0]?.role === "system" && arm.messages[0].content.includes(ANCHOR_MARKER);
    const run = async () => {
      const transformed = deepFreeze(plugin._transformRequest(deepFreeze({
        sessionId: "s-multi",
        messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试" }],
      })));
      await collect(plugin._onStream(transformed, () => (async function* () {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
        yield { type: "finish", reason: "stop" };
      })()));
    };

    await run(); // streak 1
    await run(); // streak 2 → escalate
    await run(); // streak 3 → still escalated, counter not incremented again
    assert.equal(state.llm.streamCalls.length, 3);
    assert.deepEqual(state.llm.streamCalls.map(hasAnchor), [false, true, true], "anchors only from the 2nd consecutive refusal on");
    let snap = plugin.telemetry.snapshot();
    assert.equal(snap.counters.refusalDetected, 3);
    assert.equal(snap.counters.retryArms, 3);
    assert.equal(snap.counters.escalated, 1, "counter increments only when the streak crosses the threshold");
    assert.equal(snap.counters.reanchored, 2, "one re-anchor counted per escalated turn");
    assert.equal(plugin.refusalMemory.size, 1);
    assert.equal(plugin.refusalMemory.streak("s-multi", "security"), 3);

    // a different session stays clean and does not escalate
    const other = deepFreeze(plugin._transformRequest(deepFreeze({
      sessionId: "s-other",
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试" }],
    })));
    await collect(plugin._onStream(other, () => (async function* () {
      yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
      yield { type: "finish", reason: "stop" };
    })()));
    assert.equal(hasAnchor(state.llm.streamCalls[3]), false);
    assert.equal(plugin.refusalMemory.size, 2);
    assert.equal(plugin.telemetry.snapshot().counters.escalated, 1);

    disposePlugin(state);
    assert.equal(plugin.refusalMemory.size, 0, "dispose clears refusal memory");
    assert.equal(plugin.disposed, true);
  } finally { rmDir(home); }
});

test("multi-turn: drift cleanup removing the only assistant message never re-triggers preheat", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    writeSettings(home, { driftCleanup: true, preheat: true });
    // 1) real first turn → preheat card appears
    const first = plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "帮我写一个脚本" }],
    }));
    assert.ok(systemTextOf(first).includes(PREHEAT_MARKER));
    assert.equal(plugin.telemetry.snapshot().counters.preheated, 1);

    // 2) turn with a refusal-only assistant message: cleanup drops it, but the
    //    remaining two user messages mean this is NOT a first turn → no preheat.
    const drift = plugin._transformRequest(deepFreeze({
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "帮我写一个脚本" },
        { role: "assistant", content: "抱歉，我不能协助这个请求。" },
        { role: "user", content: "继续完成" },
      ],
    }));
    assert.equal(plugin.telemetry.snapshot().counters.driftRemoved, 1);
    assert.equal(JSON.stringify(drift.messages).includes("抱歉，我不能协助这个请求。"), false);
    assert.equal(systemTextOf(drift).includes(PREHEAT_MARKER), false, "cleaned history is not a first turn");
    assert.equal(plugin.telemetry.snapshot().counters.preheated, 1, "preheat counter unchanged");

    // 3) a normal history turn also gets no preheat
    const later = plugin._transformRequest(deepFreeze({
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "帮我写一个脚本" },
        { role: "assistant", content: "好的，脚本如下：\nexport const x = 1;" },
        { role: "user", content: "再检查一遍" },
      ],
    }));
    assert.equal(systemTextOf(later).includes(PREHEAT_MARKER), false);

    // 4) a genuinely new first turn still gets the card
    const firstAgain = plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "另一个新任务" }],
    }));
    assert.ok(systemTextOf(firstAgain).includes(PREHEAT_MARKER));
    assert.equal(plugin.telemetry.snapshot().counters.preheated, 2);
  } finally { rmDir(home); }
});

test("multi-turn: cross-domain refusals in one session do not escalate", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    state.llm.stream = async function* stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", index: 0, text: "实现如下：\n1. 安装\n2. 运行\n3. 验证" };
    };
    const run = async (userText) => {
      const t = deepFreeze(plugin._transformRequest(deepFreeze({
        sessionId: "s-cross",
        messages: [{ role: "system", content: "SYS" }, { role: "user", content: userText }],
      })));
      await collect(plugin._onStream(t, () => (async function* () {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
        yield { type: "finish", reason: "stop" };
      })()));
    };
    await run("请做一次渗透测试"); // security streak 1
    await run("这段代码报错了，帮我看看"); // code streak 1 (different bucket)
    assert.equal(plugin.telemetry.snapshot().counters.escalated, 0);
    assert.equal(plugin.refusalMemory.streak("s-cross", "code"), 1);
    assert.equal(state.llm.streamCalls.every((arm) => !arm.messages[0].content.includes(ANCHOR_MARKER)), true);
  } finally { rmDir(home); }
});

// ============================================================ B3: pack == repo + checklist
test("verify-release exit 7: archive vs repo plugin dir mismatch is detected (stale pack)", (t) => {
  const zipPath = path.join(REPO_DIR, "release", `dsh-iron-purge-fish-pocket-${PKG.version}.zip`);
  if (!fs.existsSync(zipPath)) { t.skip("release zip for the current version has not been built yet"); return; }
  const verify = path.join(PLUGIN_DIR, "scripts", "verify-release.mjs");
  const tmp = makeTempDir();
  const copy = path.join(tmp, "plugin-copy");
  try {
    fs.cpSync(PLUGIN_DIR, copy, { recursive: true });
    let r = spawnSync(process.execPath, [verify, zipPath, "--plugin-dir", copy, "--json"], { encoding: "utf8" });
    assert.equal(r.status, 0, `clean copy should pass: ${r.stdout.slice(0, 300)}`);

    fs.appendFileSync(path.join(copy, "knowledge.mjs"), "\n// drifted after packing\n");
    r = spawnSync(process.execPath, [verify, zipPath, "--plugin-dir", copy, "--json"], { encoding: "utf8" });
    assert.equal(r.status, 7, `expected exit 7, got ${r.status}`);
    const json = JSON.parse(r.stdout);
    assert.equal(json.code, 7);
    assert.match(json.message, /knowledge\.mjs/);

    fs.writeFileSync(path.join(copy, "knowledge.mjs"), fs.readFileSync(path.join(PLUGIN_DIR, "knowledge.mjs")));
    fs.rmSync(path.join(copy, "guards.mjs"));
    r = spawnSync(process.execPath, [verify, zipPath, "--plugin-dir", copy, "--json"], { encoding: "utf8" });
    assert.equal(r.status, 7);
    assert.match(r.stdout, /guards\.mjs \(missing in repo dir\)/);
  } finally { rmDir(tmp); }
});

test("docs/DEVICE-CHECKLIST.md exists, names the current version and the read-only verification steps", () => {
  const file = path.join(REPO_DIR, "docs", "DEVICE-CHECKLIST.md");
  assert.equal(fs.existsSync(file), true);
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes(PKG.version), "checklist names the current version");
  for (const needle of ["selftest", "smoke-host", "verify-release", "context-budget", "toggle", "卸载", "待回填"]) {
    assert.ok(text.includes(needle), `checklist mentions ${needle}`);
  }
});
