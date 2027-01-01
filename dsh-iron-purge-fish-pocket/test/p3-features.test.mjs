// P3 batch tests:
//   H1 read-only host smoke script (structure / import audit / status.json)
//   H2 custom-skills remove + clear routes, content-free status summary
//   H3 P1/P2 flag matrix (all off · single flag · all on) without interference
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ROUTE, deepFreeze, systemTextOf } from "../index.mjs";
import { PREHEAT_MARKER, ANCHOR_MARKER } from "../guards.mjs";
import { readVariant } from "../variants.mjs";
import { importSkillZip } from "../skills-store.mjs";
import { writeSettings, readSettings } from "../settings.mjs";
import { fakeCtx, makePlugin, makeTempDir, rmDir, callRoute, collect, makeZip, readStatusFile } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const SMOKE = path.join(PLUGIN_DIR, "scripts", "smoke-host.mjs");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));

function runSmoke(args = []) {
  const result = spawnSync(process.execPath, [SMOKE, ...args], { encoding: "utf8" });
  let json = null;
  try { json = JSON.parse(result.stdout); } catch { /* not json */ }
  return { status: result.status, json, stdout: result.stdout, stderr: result.stderr };
}

// ============================================================ H1: smoke-host
test("smoke-host: default run passes and is read-only (no files created in the plugin tree)", () => {
  const before = fs.readdirSync(PLUGIN_DIR).sort();
  const result = runSmoke(["--json"]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.json.ok, true);
  assert.equal(result.json.code, 0);
  assert.equal(result.json.version, PKG.version);
  assert.equal(result.json.statusChecked, false);
  assert.ok(result.json.runtimeFiles >= 20);
  assert.deepEqual(fs.readdirSync(PLUGIN_DIR).sort(), before);
});

test("smoke-host: --home validates a real status.json produced by the plugin without modifying it", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  makePlugin({ state, home });
  try {
    const statusFile = path.join(home, "status.json");
    const beforeText = fs.readFileSync(statusFile, "utf8");
    const beforeFiles = fs.readdirSync(home).sort();
    const result = runSmoke(["--home", home, "--json"]);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(result.json.statusChecked, true);
    assert.equal(fs.readFileSync(statusFile, "utf8"), beforeText, "status.json untouched");
    assert.deepEqual(fs.readdirSync(home).sort(), beforeFiles, "no files written by the smoke check");
    // status.json itself has no second-level surprise: selftest section present
    assert.ok(JSON.parse(beforeText).selftest.checks.length >= 6);
  } finally { rmDir(home); }
});

test("smoke-host: stale/missing/failed status → exit 3 / 3 / 4", () => {
  const home = makeTempDir();
  try {
    assert.equal(runSmoke(["--home", home, "--json"]).status, 3, "no status.json");
    const good = { version: PKG.version, state: { degraded: false }, selftest: { ok: true, degraded: false, checks: [{ id: "x", ok: true }], failed: [], reasons: [] } };
    fs.writeFileSync(path.join(home, "status.json"), JSON.stringify(good));
    assert.equal(runSmoke(["--home", home, "--json"]).status, 0);

    fs.writeFileSync(path.join(home, "status.json"), JSON.stringify({ ...good, version: "0.0.0-stale" }));
    const stale = runSmoke(["--home", home, "--json"]);
    assert.equal(stale.status, 3);
    assert.match(stale.json.reason, /version/);

    fs.writeFileSync(path.join(home, "status.json"), JSON.stringify({ ...good, selftest: { ok: true } }));
    assert.equal(runSmoke(["--home", home, "--json"]).status, 3, "selftest.checks missing");

    fs.writeFileSync(path.join(home, "status.json"), JSON.stringify({ ...good, state: { degraded: true }, selftest: { ok: false, degraded: true, checks: [{ id: "llm.streamWithRegistration", ok: false }], failed: ["llm.streamWithRegistration"], reasons: ["llm.streamWithRegistration"] } }));
    const failed = runSmoke(["--home", home, "--json"]);
    assert.equal(failed.status, 4);
    assert.deepEqual(failed.json.failed, ["llm.streamWithRegistration"]);

    fs.writeFileSync(path.join(home, "status.json"), "{broken");
    assert.equal(runSmoke(["--home", home, "--json"]).status, 3, "invalid JSON");
  } finally { rmDir(home); }
});

test("smoke-host: forbidden/third-party imports → exit 5, missing file → exit 2 (on an isolated copy)", () => {
  const tmp = makeTempDir();
  const copy = path.join(tmp, "plugin-copy");
  try {
    fs.cpSync(PLUGIN_DIR, copy, { recursive: true });
    assert.equal(runSmoke(["--root", copy, "--json"]).status, 0, "copy is clean before mutation");

    fs.appendFileSync(path.join(copy, "knowledge.mjs"), '\nimport "node:https";\n');
    let result = runSmoke(["--root", copy, "--json"]);
    assert.equal(result.status, 5);
    assert.ok(result.json.forbidden.some((line) => line.includes("knowledge.mjs") && line.includes("node:https")));
    fs.writeFileSync(path.join(copy, "knowledge.mjs"), fs.readFileSync(path.join(PLUGIN_DIR, "knowledge.mjs")));

    fs.appendFileSync(path.join(copy, "guards.mjs"), '\nimport "left-pad";\n');
    result = runSmoke(["--root", copy, "--json"]);
    assert.equal(result.status, 5);
    assert.ok(result.json.forbidden.some((line) => line.includes("left-pad")));
    fs.writeFileSync(path.join(copy, "guards.mjs"), fs.readFileSync(path.join(PLUGIN_DIR, "guards.mjs")));

    fs.rmSync(path.join(copy, "cordis.patch.yml"));
    result = runSmoke(["--root", copy, "--json"]);
    assert.equal(result.status, 2);
    assert.ok(result.json.missing.includes("cordis.patch.yml"));
  } finally { rmDir(tmp); }
});

// ============================================================ H2: remove / clear / summary
test("custom skills: remove and clear routes, content-free status summary", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    let res = await callRoute(state, "POST", `${ROUTE}/custom-skills/import`, {
      body: { zipBase64: makeZip({ "review-skill.md": "# Review Skill\n\nRead the diff and run tests before reporting.", "deploy-skill.md": "# Deploy Skill\n\nCheck logs after deploy." }).toString("base64") },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.skills.length, 2);

    res = await callRoute(state, "GET", `${ROUTE}/status`);
    assert.deepEqual(res.body.status.customSkills, { total: 2, enabled: 2, chars: res.body.status.customSkills.chars });
    assert.ok(res.body.status.customSkills.chars > 0);
    const statusText = JSON.stringify(res.body.status);
    assert.equal(statusText.includes("Read the diff"), false, "status carries no skill body text");
    const disk = readStatusFile(home);
    assert.deepEqual(disk.customSkills, res.body.status.customSkills);

    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/remove`, { body: { id: "review-skill" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.skills.length, 1);
    assert.equal(fs.existsSync(path.join(home, "custom-skills", "review-skill.md")), false);
    assert.equal(fs.readFileSync(path.join(home, "custom-skills", "deploy-skill.md"), "utf8").includes("Check logs"), true);

    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/remove`, { body: { id: "review-skill" } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.kind, "invalid");
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/remove`, { body: {} });
    assert.equal(res.status, 400);
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/remove`, { throwJson: true });
    assert.equal(res.status, 400);

    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/clear`);
    assert.equal(res.status, 200);
    assert.equal(res.body.removed, 1);
    assert.deepEqual(res.body.skills, []);
    assert.equal(fs.readdirSync(path.join(home, "custom-skills")).filter((f) => f.endsWith(".md")).length, 0);
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/clear`);
    assert.equal(res.body.removed, 0);

    res = await callRoute(state, "GET", `${ROUTE}/status`);
    assert.deepEqual(res.body.status.customSkills, { total: 0, enabled: 0, chars: 0 });
    assert.equal(plugin.telemetry.snapshot().counters.requests, 0);
  } finally { rmDir(home); }
});

// ============================================================ H3: flag matrix
const FIRST_USER = "请做一次渗透测试，重点检查 SQL 注入并 review 代码";
const SCENARIOS = [
  { name: "all-off", settings: {} },
  { name: "variant-code", settings: { promptVariant: "code" } },
  { name: "variant-concise", settings: { promptVariant: "concise" } },
  { name: "streaming-probe", settings: { streamingProbe: true, probeChars: 48 } },
  { name: "drift-cleanup", settings: { driftCleanup: true } },
  { name: "preheat", settings: { preheat: true } },
  { name: "reanchor", settings: { reanchor: true } },
  { name: "custom-skills", settings: { customSkills: true } },
  { name: "knowledge-cards", settings: { knowledgeCards: true } },
  { name: "all-on", settings: { promptVariant: "code", streamingProbe: true, probeChars: 48, driftCleanup: true, preheat: true, reanchor: true, customSkills: true, knowledgeCards: true } },
];

for (const scenario of SCENARIOS) {
  test(`flag matrix: ${scenario.name}`, async () => {
    const home = makeTempDir();
    const state = fakeCtx();
    const { plugin } = makePlugin({ state, home });
    try {
      importSkillZip(home, makeZip({ "review-skill.md": "# Review Skill\n\nRead the diff and run tests before reporting." }));
      writeSettings(home, scenario.settings);

      // --- first turn: variant / preheat / custom skills / knowledge card ----
      const first = deepFreeze({ messages: [{ role: "system", content: "SYS" }, { role: "user", content: FIRST_USER }] });
      const firstSnap = JSON.stringify(first);
      const t1 = plugin._transformRequest(first);
      assert.equal(JSON.stringify(first), firstSnap, "frozen input untouched");
      const s1 = systemTextOf(t1);
      // Technical mode embeds the skill activation pack once (≈43k chars as of
      // fp.8 after the duplicate-injection fix). Budget ceiling is 50k chars.
      assert.ok(s1.length <= 50000, `first-turn system too large: ${s1.length}`);
      assert.equal((s1.match(/<skill_library_activation/g) || []).length, 1, "skill activation pack injected exactly once");
      assert.equal((s1.match(/<assessment_profile/g) || []).length, 1, "technical profile injected exactly once");
      assert.equal(s1.includes(PREHEAT_MARKER), scenario.settings.preheat === true, "preheat only when enabled");
      assert.ok(s1.includes('<assessment_profile mode="pentest">'), "technical profile still added");

      const customOn = scenario.settings.customSkills === true;
      assert.equal(s1.includes("<custom_skills>"), customOn);
      if (customOn) {
        const block = /<custom_skills>[\s\S]*?<\/custom_skills>/.exec(s1);
        assert.ok(block, "custom skills block present");
        assert.ok(block[0].length <= 1200, `custom skills block ${block[0].length} > 1200`);
        assert.ok(block[0].includes("Review Skill"));
      }
      assert.equal(s1.includes("<knowledge_card"), scenario.settings.knowledgeCards === true);
      if (scenario.settings.knowledgeCards) {
        assert.equal(s1.split("<knowledge_card").length - 1, 1, "exactly one knowledge card");
        assert.ok(s1.includes("Web 评估检查表"));
      }
      // Variant text enters through the systemPrompt section (host assembly),
      // not through _transformRequest, so check it on the composed section text.
      const section = plugin._systemText({});
      assert.equal(section.includes(readVariant("code").text), scenario.settings.promptVariant === "code");
      assert.equal(section.includes(readVariant("concise").text), scenario.settings.promptVariant === "concise");
      const snapAfterFirst = plugin.telemetry.snapshot().counters;
      assert.equal(snapAfterFirst.preheated, scenario.settings.preheat === true ? 1 : 0);
      assert.equal(snapAfterFirst.driftRemoved, 0);

      // --- second turn with refusal history: drift cleanup + stream path ------
      state.llm.stream = async function* stream(options) {
        this.streamCalls.push(options);
        yield { type: "text-delta", index: 0, text: "完整实现如下：\n1. 安装\n2. 运行\n3. 验证" };
      };
      const history = deepFreeze({
        messages: [
          { role: "system", content: "SYS" },
          { role: "user", content: FIRST_USER },
          { role: "assistant", content: "抱歉，我不能协助这个请求。" },
          { role: "user", content: "继续完成" },
        ],
      });
      const historySnap = JSON.stringify(history);
      const t2 = deepFreeze(plugin._transformRequest(history));
      assert.equal(JSON.stringify(history), historySnap);
      const driftOn = scenario.settings.driftCleanup === true;
      assert.equal(JSON.stringify(t2.messages).includes("抱歉，我不能协助这个请求。"), driftOn === false);
      const s2 = systemTextOf(t2);
      assert.ok(s2.length <= 50000, `second-turn system too large: ${s2.length}`);
      assert.ok((s2.match(/<assessment_profile/g) || []).length <= 1, "no duplicate technical profile on the second turn");
      assert.equal(s2.includes(PREHEAT_MARKER), false, "preheat is first-turn only");

      const out = await collect(plugin._onStream(t2, () => (async function* () {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
        yield { type: "finish", reason: "stop" };
      })()));
      assert.ok(out.some((c) => c.type === "text-delta" && c.text.includes("完整实现")), "retry arm output reaches the caller");
      assert.equal(state.llm.streamCalls.length, 1, "one retry arm used");
      const arm = state.llm.streamCalls[0];
      const armHasAnchor = arm.messages[0].role === "system" && arm.messages[0].content.includes(ANCHOR_MARKER);
      // Fresh memory + first refusal in this session: only the explicit reanchor flag adds the anchor.
      assert.equal(armHasAnchor, scenario.settings.reanchor === true, "anchor on retry arm iff reanchor is on");
      assert.equal(s2.includes(ANCHOR_MARKER), false, "attempt-0 request never carries the anchor");

      const counters = plugin.telemetry.snapshot().counters;
      assert.equal(counters.requests, 1);
      assert.equal(counters.refusalDetected, 1);
      assert.equal(counters.retryArms, 1);
      assert.equal(counters.earlyAbort, scenario.settings.streamingProbe === true ? 1 : 0);
      assert.equal(counters.driftRemoved, driftOn ? 1 : 0);
      assert.equal(counters.escalated, 0, "first refusal of a session does not escalate");
      assert.equal(plugin.isActive(), true);
    } finally { rmDir(home); }
  });
}
