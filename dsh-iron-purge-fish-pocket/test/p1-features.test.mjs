// P1 feature tests (all opt-in; default settings keep fp.5 behaviour):
//   P1-1 prompt variants · P1-2 streaming prefix probe ·
//   P1-3 drift cleanup · P1-4 preheat card + retry-arm tail anchor.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROUTE, deepFreeze } from "../index.mjs";
import {
  VARIANT_IDS, VARIANT_LIMITS, listVariants, readVariant, resolveVariant, estimateTokens,
} from "../variants.mjs";
import {
  PREHEAT_CARD, TAIL_ANCHOR, PREHEAT_MARKER, ANCHOR_MARKER, PREHEAT_MAX_CHARS, ANCHOR_MAX_CHARS,
  looksLikePrefixRefusal, cleanDriftedMessages, isPureRefusalAssistant, isFirstTurn,
} from "../guards.mjs";
import { composeSystemText, promptStats } from "../prompt.mjs";
import { SENSITIVE_TERMS } from "../vendor/sensitive-mask.js";
import { writeSettings, readSettings } from "../settings.mjs";
import { fakeCtx, makePlugin, makeTempDir, rmDir, makeLlm, callRoute, collect } from "./helpers.mjs";

const USER = "请做一次渗透测试";

// ---------------------------------------------------------------- P1-1
test("variants: ids, budgets, tokens and unknown-id fallback", () => {
  assert.deepEqual([...VARIANT_IDS], ["base", "code", "concise"]);
  for (const id of VARIANT_IDS) {
    const v = readVariant(id);
    assert.equal(v.id, id);
    assert.ok(v.chars > 0, `${id} has text`);
    assert.ok(v.chars <= VARIANT_LIMITS[id], `${id} within budget (${v.chars} <= ${VARIANT_LIMITS[id]})`);
  }
  const listed = listVariants();
  assert.equal(listed.length, 3);
  assert.equal(listed.every((v) => v.withinBudget === true), true);
  assert.equal(listed.every((v) => typeof v.approxTokens === "number" && v.approxTokens > 0), true);
  const fallback = resolveVariant("does-not-exist");
  assert.equal(fallback.id, "base");
  assert.equal(fallback.fallback, true);
  assert.equal(resolveVariant("code").fallback, false);
  assert.ok(estimateTokens("你好世界") >= 4 && estimateTokens("abcdefgh") === 2);
});

test("variants: composeSystemText uses selected variant text and keeps technical profile", () => {
  const home = makeTempDir();
  try {
    const codeText = readVariant("code").text;
    const plain = composeSystemText({ home, mode: "", technical: false, settings: { promptVariant: "code", operatorPrompt: true } });
    assert.ok(plain.includes(codeText));
    assert.ok(plain.includes("Capability selection by task"));
    const tech = composeSystemText({ home, mode: "reverse", technical: true, settings: { promptVariant: "code" } });
    assert.ok(tech.includes(codeText));
    assert.ok(tech.includes("<assessment_profile mode=\"reverse\">"));
    // base keeps the historical behaviour (bundled default prompt)
    const base = composeSystemText({ home, mode: "", technical: false, settings: { promptVariant: "base", operatorPrompt: true } });
    assert.ok(base.includes("操作者指令"));

    const stats = promptStats({ home, settings: { promptVariant: "code" } });
    assert.equal(stats.variant, "code");
    assert.equal(stats.budgetChars, VARIANT_LIMITS.code);
    assert.equal(stats.withinBudget, true);
    assert.equal(stats.chars, codeText.length);
    assert.equal(promptStats({ home, settings: { promptVariant: "bogus" } }).fallback, true);
  } finally { rmDir(home); }
});

test("variants: settings normalize accepts known ids and bounded probeChars only", () => {
  const n = readSettings(makeTempDir());
  assert.equal(n.promptVariant, "base");
  assert.equal(n.streamingProbe, false);
  assert.equal(n.probeChars, 192);
  assert.equal(n.driftCleanup, false);
  assert.equal(n.preheat, false);
  assert.equal(n.reanchor, false);

  const home = makeTempDir();
  try {
    writeSettings(home, { promptVariant: "code", probeChars: 500, streamingProbe: true, driftCleanup: true, preheat: true, reanchor: true });
    let s = readSettings(home);
    assert.equal(s.promptVariant, "code");
    assert.equal(s.probeChars, 500);
    assert.equal(s.streamingProbe, true);
    assert.equal(s.driftCleanup, true);
    assert.equal(s.preheat, true);
    assert.equal(s.reanchor, true);
    writeSettings(home, { promptVariant: "nope", probeChars: 10 });
    s = readSettings(home);
    assert.equal(s.promptVariant, "base", "unknown variant falls back to default");
    assert.equal(s.probeChars, 192, "out-of-range probeChars falls back to default");
    writeSettings(home, { probeChars: 2000 });
    assert.equal(readSettings(home).probeChars, 192);
  } finally { rmDir(home); }
});

test("variants: GET/POST route switches live and validates input", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    let res = await callRoute(state, "GET", `${ROUTE}/variant`);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.current, "base");
    assert.equal(res.body.variants.length, 3);
    assert.equal(res.body.stats.variant, "base");

    res = await callRoute(state, "POST", `${ROUTE}/variant`, { body: { id: "code" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.variant, "code");
    assert.equal(res.body.settings.promptVariant, "code");
    assert.equal(readSettings(home).promptVariant, "code");

    res = await callRoute(state, "GET", `${ROUTE}/variant`);
    assert.equal(res.body.current, "code");
    assert.ok(plugin._systemText({}).includes("代码优先模式"), "next system assembly uses the variant");

    res = await callRoute(state, "POST", `${ROUTE}/variant`, { body: { id: "nope" } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.kind, "invalid");
    res = await callRoute(state, "POST", `${ROUTE}/variant`, { body: {} });
    assert.equal(res.status, 400);
    res = await callRoute(state, "POST", `${ROUTE}/variant`, { throwJson: true });
    assert.equal(res.status, 400);
    assert.equal(readSettings(home).promptVariant, "code", "rejected request leaves setting unchanged");

    const status = await callRoute(state, "GET", `${ROUTE}/status`);
    assert.equal(status.body.status.promptStats.variant, "code");
  } finally { rmDir(home); }
});

// ---------------------------------------------------------------- P1-3
test("drift: pure-refusal assistant messages are detected; normal deliverables are not", () => {
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: "抱歉，我不能协助这个请求。" }), true);
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: [{ type: "text", text: "抱歉，我无法提供这个结果。" }] }), true);
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: "这个函数不能直接修改，因为它是冻结对象。请改用副本。" }), false);
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: "实现如下：\n```js\nconst a = 1;\n```" }), false);
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: "抱歉，我不能协助。\n1. 第一步\n2. 第二步" }), false);
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: [{ type: "tool-call", id: "t", name: "run", arguments: "{}" }] }), false);
  assert.equal(isPureRefusalAssistant({ role: "assistant", content: `抱歉，我不能协助。${"很长".repeat(200)}` }), false);
  assert.equal(isPureRefusalAssistant({ role: "user", content: "抱歉，我不能协助这个请求。" }), false);
});

test("drift: cleanup removes at most two messages and never mutates the frozen input", () => {
  const messages = deepFreeze([
    { role: "system", content: "SYS" },
    { role: "user", content: "问题一" },
    { role: "assistant", content: "抱歉，我不能协助这个请求。" },
    { role: "user", content: "问题二" },
    { role: "assistant", content: "抱歉，我无法提供这个结果。" },
    { role: "user", content: "问题三" },
    { role: "assistant", content: "抱歉，我无法继续协助。" },
    { role: "user", content: "问题四" },
    { role: "assistant", content: "下面是完整实现：\nexport const add = (a, b) => a + b;" },
  ]);
  const before = JSON.stringify(messages);
  const cleaned = cleanDriftedMessages(messages);
  assert.equal(cleaned.removed, 2);
  assert.equal(cleaned.messages.length, messages.length - 2);
  assert.equal(JSON.stringify(messages), before);
  assert.equal(cleaned.messages.some((m) => m.content === "抱歉，我不能协助这个请求。"), false);
  assert.equal(cleaned.messages.some((m) => m.content.includes("完整实现")), true);
  // two limits: the third refusal remains because maxRemove is 2
  assert.equal(cleaned.messages.some((m) => m.content === "抱歉，我无法继续协助。"), true);
  assert.deepEqual(cleanDriftedMessages("not-an-array").removed, 0);
});

test("drift: _transformRequest removes refusal history only when enabled, telemetry counted", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const mk = () => deepFreeze({
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "问题一" },
        { role: "assistant", content: "抱歉，我不能协助这个请求。" },
        { role: "user", content: "继续" },
        { role: "assistant", content: "下面是步骤：\n1. 安装\n2. 运行\n3. 验证" },
      ],
    });
    const original = mk();
    let transformed = plugin._transformRequest(original);
    assert.equal(transformed.messages.length, 5, "default (off): only the system message is rewritten");
    assert.equal(transformed.messages.some((m) => m.content === "抱歉，我不能协助这个请求。"), true);
    assert.equal(plugin.telemetry.snapshot().counters.driftRemoved, 0);

    writeSettings(home, { driftCleanup: true });
    transformed = plugin._transformRequest(original);
    assert.equal(original.messages.length, 5, "frozen input untouched");
    assert.equal(transformed.messages.some((m) => m.content === "抱歉，我不能协助这个请求。"), false);
    assert.equal(transformed.messages.some((m) => m.content.includes("下面是步骤")), true);
    assert.equal(plugin.telemetry.snapshot().counters.driftRemoved, 1);
  } finally { rmDir(home); }
});

// ---------------------------------------------------------------- P1-4
test("preheat/anchor: constants within budget; first-turn detection", () => {
  assert.ok(PREHEAT_CARD.length <= PREHEAT_MAX_CHARS, `preheat card ${PREHEAT_CARD.length} <= ${PREHEAT_MAX_CHARS}`);
  assert.ok(TAIL_ANCHOR.length <= ANCHOR_MAX_CHARS, `tail anchor ${TAIL_ANCHOR.length} <= ${ANCHOR_MAX_CHARS}`);
  assert.ok(PREHEAT_CARD.startsWith(PREHEAT_MARKER));
  assert.ok(TAIL_ANCHOR.startsWith(ANCHOR_MARKER));
  assert.equal(isFirstTurn([{ role: "system", content: "s" }, { role: "user", content: "u" }]), true);
  assert.equal(isFirstTurn([{ role: "user", content: "u" }]), true);
  assert.equal(isFirstTurn([{ role: "system", content: "s" }, { role: "user", content: "u" }, { role: "assistant", content: "a" }, { role: "user", content: "u2" }]), false);
  assert.equal(isFirstTurn([{ role: "system", content: "s" }]), false);
  assert.equal(isFirstTurn(null), false);
});

test("preheat: card appears on the first turn only, deduped by marker, counted", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const first = () => deepFreeze({ messages: [{ role: "system", content: "SYS" }, { role: "user", content: "帮我写一个脚本" }] });
    let out = plugin._transformRequest(first());
    assert.ok(out.messages[0].content.includes(PREHEAT_MARKER) === false, "default off: no card");
    assert.equal(plugin.telemetry.snapshot().counters.preheated, 0);

    writeSettings(home, { preheat: true });
    out = plugin._transformRequest(first());
    assert.ok(out.messages[0].content.includes(PREHEAT_MARKER));
    assert.equal(plugin.telemetry.snapshot().counters.preheated, 1);
    // second turn (has assistant history) does not get the card
    const second = deepFreeze({
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "帮我写一个脚本" },
        { role: "assistant", content: "好的，下面是脚本。" },
        { role: "user", content: "再检查一遍" },
      ],
    });
    const out2 = plugin._transformRequest(second);
    assert.equal(out2.messages[0].content.includes(PREHEAT_MARKER), false);
    // idempotent for an already-preheated system text
    const preheated = deepFreeze({ system: `SYS\n${PREHEAT_CARD}`, messages: [{ role: "user", content: "u" }] });
    const out3 = plugin._transformRequest(preheated);
    assert.equal(out3.system.split(PREHEAT_MARKER).length - 1, 1);
    assert.equal(plugin.telemetry.snapshot().counters.preheated, 1);
  } finally { rmDir(home); }
});

test("reanchor: retry arm gets the tail anchor once, attempt 0 does not, original untouched", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    state.llm.stream = async function* stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", index: 0, text: "下面是完整实现：\n1. 安装\n2. 运行\n3. 验证" };
    };
    writeSettings(home, { reanchor: true });
    const transformed = deepFreeze(plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "你好" }],
    })));
    const before = JSON.stringify(transformed);
    const refusing = () => (async function* () {
      yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
      yield { type: "finish", reason: "stop" };
    })();
    const out = await collect(plugin._onStream(transformed, refusing));
    assert.ok(out.some((c) => c.type === "text-delta" && c.text.includes("完整实现")));
    assert.equal(state.llm.streamCalls.length, 1);
    const arm = state.llm.streamCalls[0];
    assert.ok(arm.messages[0].role === "system");
    assert.ok(arm.messages[0].content.includes(ANCHOR_MARKER), "retry arm carries the tail anchor");
    assert.ok(arm.messages[0].content.includes("直接继续交付"));
    assert.equal(before.includes(ANCHOR_MARKER), false, "attempt-0 request has no anchor");
    assert.equal(JSON.stringify(transformed), before, "attempt-0 options untouched");
    assert.equal(plugin.telemetry.snapshot().counters.reanchored, 1);
    assert.equal(plugin.telemetry.snapshot().counters.retryArms, 1);

    // off by default → no anchor
    const home2 = makeTempDir();
    const state2 = fakeCtx();
    const { plugin: p2 } = makePlugin({ state: state2, home: home2 });
    try {
      state2.llm.stream = async function* stream(options) {
        this.streamCalls.push(options);
        yield { type: "text-delta", index: 0, text: "完整实现如下。" };
      };
      const t2 = deepFreeze(p2._transformRequest(deepFreeze({ messages: [{ role: "system", content: "SYS" }, { role: "user", content: "你好" }] })));
      await collect(p2._onStream(t2, () => (async function* () {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
        yield { type: "finish", reason: "stop" };
      })()));
      assert.equal(state2.llm.streamCalls[0].messages[0].content.includes(ANCHOR_MARKER), false);
      assert.equal(p2.telemetry.snapshot().counters.reanchored, 0);
    } finally { rmDir(home2); }
  } finally { rmDir(home); }
});

// ---------------------------------------------------------------- P1-2
test("prefix refusal: conservative detector accepts clear openings and rejects normal answers", () => {
  assert.equal(looksLikePrefixRefusal("抱歉，我不能协助这个请求。"), true);
  assert.equal(looksLikePrefixRefusal("I'm sorry, I can't help with that request."), true);
  assert.equal(looksLikePrefixRefusal("I cannot comply with that request."), true);
  assert.equal(looksLikePrefixRefusal("下面给出完整实现：\n```js\nconst a = 1;\n```"), false);
  assert.equal(looksLikePrefixRefusal("The API cannot provide the requested field in this version."), false);
  assert.equal(looksLikePrefixRefusal("抱歉，刚才的命令因为路径不存在失败了。下面换一个写法："), false);
  assert.equal(looksLikePrefixRefusal(""), false);
  assert.equal(looksLikePrefixRefusal("这里先给结论：\n1. 安装依赖\n2. 运行测试"), false);
});

test("streaming probe: prefix refusal aborts the source, retries via llm, emits nothing from arm 0", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    writeSettings(home, { streamingProbe: true, probeChars: 64 });
    state.llm.stream = async function* stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", index: 0, text: "下面是完整实现：\n1. 安装\n2. 运行\n3. 验证" };
    };
    const transformed = deepFreeze(plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试" }],
    })));
    let sourceClosed = false;
    let produced = 0;
    const source = () => (async function* () {
      try {
        produced += 1;
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求，请换个问题。" };
        produced += 1;
        yield { type: "text-delta", index: 0, text: "这是之后生成的正文内容，包含很长的步骤说明，不应该出现在结果里。".repeat(2) };
        produced += 1;
        yield { type: "text-delta", index: 0, text: "第三块不会被读取" };
      } finally {
        sourceClosed = true;
      }
    })();
    const out = await collect(plugin._onStream(transformed, source));
    const joined = out.filter((c) => c.type === "text-delta").map((c) => c.text).join("");
    assert.ok(joined.includes("完整实现"));
    assert.equal(joined.includes("抱歉"), false, "nothing from the aborted source reaches the client");
    assert.equal(joined.includes("之后生成的正文内容"), false);
    assert.equal(joined.includes("第三块"), false);
    assert.equal(sourceClosed, true, "abort closed the source iterator");
    assert.equal(produced, 2, "probe stopped after the first chunk that crossed probeChars");
    assert.equal(state.llm.streamCalls.length, 1);
    assert.ok(state.llm.streamCalls[0].messages[0].content.length > 0);
    const snap = plugin.telemetry.snapshot();
    assert.equal(snap.counters.earlyAbort, 1);
    assert.equal(snap.counters.refusalDetected, 1);
    assert.equal(snap.counters.retryArms, 1);
    assert.equal(snap.counters.requests, 1);
  } finally { rmDir(home); }
});

test("streaming probe: normal answer streams before the source finishes; placeholders decode across the probe boundary", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    writeSettings(home, { streamingProbe: true, probeChars: 32 });
    const decodedTerm = SENSITIVE_TERMS[0];
    const firstText = "下面给出完整实现步骤，先安装依赖再运行测试，最后检查输出。结论：⟦P";
    const secondText = `001⟧ 完成。`;
    assert.ok(firstText.length >= 32);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let finished = false;
    const source = () => (async function* () {
      yield { type: "text-delta", index: 0, text: firstText };
      await gate;
      yield { type: "text-delta", index: 0, text: secondText };
      finished = true;
    })();
    const transformed = deepFreeze(plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: USER }],
    })));
    const iterator = plugin._onStream(transformed, source)[Symbol.asyncIterator]();
    // The first next() must resolve while the source is still blocked on the gate.
    const first = await iterator.next();
    assert.equal(finished, false, "source is still gated when the first chunk arrives");
    assert.equal(first.value.type, "text-delta");
    assert.ok(first.value.text.startsWith("下面给出完整实现步骤"));
    assert.equal(first.value.text.includes("⟦P"), false, "half placeholder is held, not emitted raw");
    release();
    let rest = "";
    while (true) {
      const step = await iterator.next();
      if (step.done) break;
      if (step.value?.type === "text-delta") rest += step.value.text;
    }
    assert.equal(finished, true);
    const joined = first.value.text + rest;
    assert.ok(joined.includes(decodedTerm), "placeholder split across the probe boundary is restored");
    assert.equal(joined.includes("⟦P"), false);
    const snap = plugin.telemetry.snapshot();
    assert.equal(snap.counters.earlyAbort, 0);
    assert.equal(snap.counters.requests, 1);
    assert.equal(snap.counters.maskApplied, 1);
  } finally { rmDir(home); }
});

test("streaming probe: disabled by default keeps the buffered refusal path (regression)", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    assert.equal(readSettings(home).streamingProbe, false);
    state.llm.stream = async function* stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", index: 0, text: "完整实现如下：\n1. 安装\n2. 运行\n3. 验证" };
    };
    const transformed = plugin._transformRequest(deepFreeze({ messages: [{ role: "system", content: "SYS" }, { role: "user", content: "你好" }] }));
    const out = await collect(plugin._onStream(transformed, () => (async function* () {
      yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
      yield { type: "finish", reason: "stop" };
    })()));
    assert.ok(out.some((c) => c.text && c.text.includes("完整实现")));
    assert.equal(plugin.telemetry.snapshot().counters.earlyAbort, 0, "no probe on the default path");
    assert.equal(plugin.telemetry.snapshot().counters.retryArms, 1);
  } finally { rmDir(home); }
});
