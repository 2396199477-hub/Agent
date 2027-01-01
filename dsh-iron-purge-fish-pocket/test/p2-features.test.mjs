// P2 / leftover-P1 feature tests:
//   T1 refusal memory + same-domain escalation
//   T2 local custom skills zip store (import / enable / bounded injection)
//   T3 self-written knowledge cards (selection / bounded injection)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROUTE, deepFreeze, systemTextOf } from "../index.mjs";
import {
  domainBucket, createRefusalMemory, ANCHOR_MARKER, REFUSAL_ESCALATE_AFTER,
} from "../guards.mjs";
import {
  importSkillZip, listCustomSkills, setCustomSkillEnabled, removeCustomSkill, customSkillsSystem,
  SkillZipError, CUSTOM_SKILLS_LIMITS,
} from "../skills-store.mjs";
import {
  KNOWLEDGE_CARDS, KNOWLEDGE_MAX_CHARS, knowledgeSystem, selectKnowledgeCard, listKnowledgeCards,
} from "../knowledge.mjs";
import { writeSettings, readSettings } from "../settings.mjs";
import { fakeCtx, makePlugin, makeTempDir, rmDir, callRoute, collect, makeZip } from "./helpers.mjs";

// ============================================================ T1: refusal memory
test("refusal memory: buckets, streak, domain reset, TTL, LRU", () => {
  assert.equal(domainBucket("请做一次渗透测试"), "security");
  assert.equal(domainBucket("这段代码报错了"), "code");
  assert.equal(domainBucket("帮我写一段文案"), "write");
  assert.equal(domainBucket("今天天气不错"), "general");
  assert.equal(domainBucket("security"), "security");

  let t = 1000;
  const mem = createRefusalMemory({ ttlMs: 1000, maxEntries: 2, now: () => t });
  assert.equal(REFUSAL_ESCALATE_AFTER, 2);
  assert.equal(mem.note("s1", "请做一次渗透测试"), 1);
  assert.equal(mem.note("s1", "security"), 2);
  assert.equal(mem.streak("s1", "漏洞"), 2);
  // domain change starts a new streak
  assert.equal(mem.note("s1", "这段代码报错了"), 1);
  assert.equal(mem.streak("s1", "security"), 0);
  // TTL expiry
  t += 1001;
  assert.equal(mem.streak("s1", "code"), 0);
  assert.equal(mem.note("s1", "随便聊聊"), 1);
  // LRU bound of 2
  mem.note("s2", "随便聊聊");
  mem.note("s3", "随便聊聊");
  assert.equal(mem.size, 2);
  assert.equal(mem.streak("s1", "随便聊聊"), 0);
  mem.clear();
  assert.equal(mem.size, 0);
});

test("refusal memory: second same-domain refusal in a session escalates the retry arm", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    assert.equal(readSettings(home).reanchor, false, "escalation works without the global reanchor flag");
    state.llm.stream = async function* stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", index: 0, text: "完整实现如下：\n1. 安装\n2. 运行\n3. 验证" };
    };
    const hasAnchor = (arm) => arm.messages[0]?.role === "system" && arm.messages[0].content.includes(ANCHOR_MARKER);
    const run = async (sessionId) => {
      const transformed = deepFreeze(plugin._transformRequest(deepFreeze({
        sessionId,
        messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试" }],
      })));
      await collect(plugin._onStream(transformed, () => (async function* () {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
        yield { type: "finish", reason: "stop" };
      })()));
    };

    await run("s1");
    assert.equal(state.llm.streamCalls.length, 1);
    assert.equal(hasAnchor(state.llm.streamCalls[0]), false, "first refusal: no escalation yet");
    assert.equal(plugin.telemetry.snapshot().counters.escalated, 0);
    assert.equal(plugin.telemetry.snapshot().counters.reanchored, 0);

    await run("s1");
    assert.equal(state.llm.streamCalls.length, 2);
    assert.equal(hasAnchor(state.llm.streamCalls[1]), true, "second consecutive same-domain refusal gets the anchor");
    let snap = plugin.telemetry.snapshot();
    assert.equal(snap.counters.escalated, 1);
    assert.equal(snap.counters.reanchored, 1);

    await run("s2");
    assert.equal(hasAnchor(state.llm.streamCalls[2]), false, "another session starts from scratch");
    assert.equal(plugin.telemetry.snapshot().counters.escalated, 1);

    plugin.refusalMemory.clear();
    await run("s1");
    assert.equal(hasAnchor(state.llm.streamCalls[3]), false, "cleared memory → streak reset");
  } finally { rmDir(home); }
});

// ============================================================ T2: custom skills
const SKILL_ZIP = () => makeZip({
  "my-skill.md": "# My Skill\n\nUse this checklist for code review: read the diff, run tests, report gaps.",
  "folder/other/SKILL.md": "---\nname: Other Title\n---\n\nBody for other skill about deployment logs.",
  "readme.txt": "ignored non-markdown file",
});

test("custom skills: import zip → ids/titles/enabled, injection block, enable/disable, remove", () => {
  const home = makeTempDir();
  try {
    const result = importSkillZip(home, SKILL_ZIP());
    assert.equal(result.imported.length, 2);
    assert.deepEqual(result.imported.map((s) => s.id).sort(), ["my-skill", "other"]);
    assert.deepEqual(result.imported.map((s) => s.title).sort(), ["My Skill", "Other Title"]);
    const list = listCustomSkills(home);
    assert.equal(list.every((s) => s.enabled === true), true);
    assert.equal(fs.existsSync(path.join(home, "custom-skills", "my-skill.md")), true);
    assert.equal(fs.existsSync(path.join(home, "custom-skills", "index.json")), true);

    const block = customSkillsSystem(home, "code review");
    assert.ok(block.startsWith("<custom_skills>"));
    assert.ok(block.endsWith("</custom_skills>"));
    assert.ok(block.includes("## My Skill"));
    assert.ok(block.includes("read the diff"));
    assert.ok(block.length <= CUSTOM_SKILLS_LIMITS.injectChars);

    setCustomSkillEnabled(home, "other", false);
    assert.equal(listCustomSkills(home).find((s) => s.id === "other").enabled, false);
    const onlyOne = customSkillsSystem(home, "deployment logs");
    assert.ok(onlyOne.includes("My Skill"));
    assert.equal(onlyOne.includes("Other Title"), false);

    assert.throws(() => setCustomSkillEnabled(home, "missing", true), SkillZipError);
    assert.throws(() => removeCustomSkill(home, "missing"), SkillZipError);
    removeCustomSkill(home, "my-skill");
    assert.equal(listCustomSkills(home).length, 1);
    assert.equal(fs.existsSync(path.join(home, "custom-skills", "my-skill.md")), false);
    assert.equal(customSkillsSystem(home, "code"), "", "nothing enabled → empty block");
  } finally { rmDir(home); }
});

test("custom skills: invalid archives are rejected; duplicate ids are deduped; budget holds", () => {
  const home = makeTempDir();
  try {
    assert.throws(() => importSkillZip(home, Buffer.from("not a zip")), SkillZipError);
    assert.throws(() => importSkillZip(home, makeZip({ "readme.txt": "no markdown" })), (e) => e instanceof SkillZipError && /\.md/.test(e.message));
    assert.throws(() => importSkillZip(home, makeZip({ "../evil.md": "# Evil" })), (e) => e instanceof SkillZipError && /不安全路径/.test(e.message));
    assert.throws(() => importSkillZip(home, makeZip({ "a/b/c/d/deep.md": "# Deep" })), SkillZipError);
    assert.throws(() => importSkillZip(home, Buffer.alloc(CUSTOM_SKILLS_LIMITS.zipBytes + 1)), (e) => e instanceof SkillZipError && /上限/.test(e.message));
    assert.throws(() => importSkillZip("", SKILL_ZIP()), SkillZipError);

    importSkillZip(home, makeZip({ "dup.md": "# Dup One\n\nbody" }));
    const second = importSkillZip(home, makeZip({ "dup.md": "# Dup Two\n\nbody" }));
    assert.equal(second.imported[0].id, "dup-2");
    const ids = listCustomSkills(home).map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);

    const big = `# Big Skill\n\n${"内容".repeat(3000)}`;
    importSkillZip(home, makeZip({ "big.md": big }));
    const block = customSkillsSystem(home, "big");
    assert.ok(block.length <= CUSTOM_SKILLS_LIMITS.injectChars, `block ${block.length} <= ${CUSTOM_SKILLS_LIMITS.injectChars}`);
    assert.ok(block.includes("…"), "oversized body is truncated with a marker");
  } finally { rmDir(home); }
});

test("custom skills: injection is opt-in via settings.customSkills and bounded", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    importSkillZip(home, SKILL_ZIP());
    const mk = () => deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "帮我 review 这段代码" }],
    });
    let transformed = plugin._transformRequest(mk());
    assert.equal(systemTextOf(transformed).includes("<custom_skills>"), false, "default off");

    writeSettings(home, { customSkills: true });
    transformed = plugin._transformRequest(mk());
    const text = systemTextOf(transformed);
    assert.ok(text.includes("<custom_skills>"));
    assert.ok(text.includes("## My Skill"));
    assert.ok(text.length <= 10000);
    writeSettings(home, { customSkills: false });
    assert.equal(systemTextOf(plugin._transformRequest(mk())).includes("<custom_skills>"), false);
  } finally { rmDir(home); }
});

test("custom skills: HTTP list/import/enable routes validate input", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    let res = await callRoute(state, "GET", `${ROUTE}/custom-skills`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.skills, []);
    assert.ok(res.body.limits && res.body.limits.skills > 0);

    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/import`, { body: { zipBase64: SKILL_ZIP().toString("base64") } });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.imported.length, 2);
    assert.equal(res.body.skills.length, 2);
    assert.equal(plugin.telemetry.snapshot().counters.requests, 0, "admin routes do not count as model requests");

    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/enable`, { body: { id: "my-skill", enabled: false } });
    assert.equal(res.status, 200);
    assert.equal(res.body.skills.find((s) => s.id === "my-skill").enabled, false);
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/enable`, { body: { id: "my-skill" } });
    assert.equal(res.body.skills.find((s) => s.id === "my-skill").enabled, true, "enabled defaults to true when omitted");

    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/enable`, { body: { id: "nope", enabled: true } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.kind, "invalid");
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/import`, { body: { zipBase64: "AAAA" } });
    assert.equal(res.status, 400);
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/import`, { body: {} });
    assert.equal(res.status, 400);
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/import`, { throwJson: true });
    assert.equal(res.status, 400);
    res = await callRoute(state, "POST", `${ROUTE}/custom-skills/enable`, { throwJson: true });
    assert.equal(res.status, 400);
  } finally { rmDir(home); }
});

// ============================================================ T3: knowledge cards
test("knowledge cards: metadata, bounds, selection by mode + query", () => {
  const cards = listKnowledgeCards();
  assert.equal(cards.length, KNOWLEDGE_CARDS.length);
  assert.ok(cards.length >= 6);
  for (const card of cards) {
    assert.ok(card.chars <= KNOWLEDGE_MAX_CHARS, `${card.id} within budget`);
    assert.ok(card.modes.length > 0);
  }
  assert.equal(selectKnowledgeCard("pentest", "请检查 SQL 注入与上传"), "web-assessment");
  assert.equal(selectKnowledgeCard("pentest", "这个 JWT token 在 API 接口里怎么越权"), "api-assessment");
  assert.equal(selectKnowledgeCard("pentest", "aws k8s 云 元数据"), "cloud-baseline");
  assert.equal(selectKnowledgeCard("reverse", "android frida 证书固定"), "mobile-baseline");
  assert.equal(selectKnowledgeCard("crack", "license 注册机 补丁"), "crack-baseline");
  assert.equal(selectKnowledgeCard("pentest", ""), "web-assessment", "empty query picks the first card for the mode");
  assert.equal(selectKnowledgeCard("unknown", "x"), null);
  assert.equal(knowledgeSystem("unknown", "x"), "");

  const block = knowledgeSystem("reverse", "ipa 反编译");
  assert.ok(block.startsWith('<knowledge_card mode="reverse" id="'));
  assert.ok(block.endsWith("</knowledge_card>"));
  assert.ok(block.length <= KNOWLEDGE_MAX_CHARS + 120);
  assert.ok(block.includes("逆向分析检查表"));
});

test("knowledge cards: injection is opt-in, one card per request, technical modes only", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const mk = () => deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试，重点检查 SQL 注入" }],
    });
    let transformed = plugin._transformRequest(mk());
    assert.equal(systemTextOf(transformed).includes("<knowledge_card"), false, "default off");

    writeSettings(home, { knowledgeCards: true });
    transformed = plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试，重点检查 SQL 注入" }],
    }));
    const text = systemTextOf(transformed);
    assert.equal(text.split("<knowledge_card").length - 1, 1, "exactly one card injected");
    assert.ok(text.includes('<knowledge_card mode="pentest"'));
    assert.ok(text.includes("Web 评估检查表"));

    // non-technical message (no mode inferred) → no card
    const plain = plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "今天天气不错" }],
    }));
    assert.equal(systemTextOf(plain).includes("<knowledge_card"), false);
  } finally { rmDir(home); }
});

test("knowledge route: lists cards and reports the selected id", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  makePlugin({ state, home });
  try {
    let res = await callRoute(state, "GET", `${ROUTE}/knowledge?mode=pentest&q=sql`);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.selected, "web-assessment");
    assert.equal(res.body.cards.length, KNOWLEDGE_CARDS.length);
    assert.equal(res.body.cards.every((c) => typeof c.title === "string"), true);
    assert.equal("body" in res.body.cards[0], false, "route exposes metadata only");

    res = await callRoute(state, "GET", `${ROUTE}/knowledge`);
    assert.equal(res.body.selected, null);
  } finally { rmDir(home); }
});
