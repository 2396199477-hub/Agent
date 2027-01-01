// Masking / placeholder round-trip tests. Fixtures are self-authored and use
// ordinary technical vocabulary that happens to sit in the mask word list.
import test from "node:test";
import assert from "node:assert/strict";
import {
  maskSensitiveText, decodePlaceholders, placeholderFor, SENSITIVE_TERMS,
  maskLlmStreamOptions, decodePlaceholderChunks,
} from "../vendor/sensitive-mask.js";
import { decodePlaceholderStream, deepFreeze, appendSystem, systemTextOf } from "../index.mjs";
import { collect } from "./helpers.mjs";

const TERMS = ["渗透测试", "漏洞", "红队", "逆向", "注入"];

test("maskSensitiveText: no hit returns text unchanged and empty used list", () => {
  const r = maskSensitiveText("hello world 正常文本，没有需要替换的词。");
  assert.equal(r.text, "hello world 正常文本，没有需要替换的词。");
  assert.deepEqual(r.used, []);
});

test("maskSensitiveText → decodePlaceholders is an exact round trip per term", () => {
  for (const term of TERMS) {
    const src = `请说明${term}的流程与验证步骤。`;
    const masked = maskSensitiveText(src);
    assert.ok(masked.used.length >= 1, `expected a hit for ${term}`);
    assert.ok(!masked.text.includes(term), `term ${term} should be replaced`);
    assert.ok(/⟦P\d{3}⟧/.test(masked.text));
    assert.equal(decodePlaceholders(masked.text), src);
  }
});

test("maskSensitiveText: multiple terms in one line all round-trip", () => {
  const src = "先做渗透测试，再看漏洞与红队视角，最后验证逆向结论。";
  const masked = maskSensitiveText(src);
  assert.ok(masked.used.length >= 4);
  assert.equal(decodePlaceholders(masked.text), src);
});

test("placeholderFor: deterministic three-digit numbering", () => {
  assert.equal(placeholderFor(0), "⟦P001⟧");
  assert.equal(placeholderFor(41), "⟦P042⟧");
  assert.equal(decodePlaceholders(placeholderFor(0)), SENSITIVE_TERMS[0]);
});

test("decodePlaceholders: unknown or malformed markers are left untouched", () => {
  const unknown = placeholderFor(SENSITIVE_TERMS.length + 10);
  assert.match(unknown, /^⟦P\d{3}⟧$/);
  assert.equal(decodePlaceholders(unknown), unknown);
  assert.equal(decodePlaceholders("⟦P01⟧ ⟦X⟧ plain"), "⟦P01⟧ ⟦X⟧ plain");
  assert.equal(decodePlaceholders(123), 123);
});

test("maskLlmStreamOptions: frozen request is not mutated", () => {
  const options = deepFreeze({
    messages: [
      { role: "system", content: "系统说明" },
      { role: "user", content: "请协助做一次渗透测试。" },
      { role: "assistant", content: "先收集信息，再检查漏洞。" },
    ],
  });
  const before = JSON.stringify(options);
  const masked = maskLlmStreamOptions(options);
  assert.ok(masked && masked.options);
  assert.equal(JSON.stringify(options), before, "caller request must stay byte-identical");
  const body = JSON.stringify(masked.options.messages);
  assert.ok(body.includes("⟦P"), "masked copy must carry placeholders");
  assert.ok(!JSON.stringify(masked.options.messages.slice(1, 2)).includes("渗透测试"));
});

test("maskLlmStreamOptions: no hits → null; array content blocks and tool arguments are covered", () => {
  assert.equal(maskLlmStreamOptions({ messages: [{ role: "user", content: "just a normal question" }] }), null);
  const options = deepFreeze({
    messages: [
      { role: "user", content: [{ type: "text", text: "扫描目标上的漏洞" }] },
      { role: "assistant", content: [{ type: "tool-call", id: "t1", name: "run", arguments: "{\"cmd\":\"检查注入点\"}" }] },
    ],
  });
  const masked = maskLlmStreamOptions(options);
  assert.ok(masked);
  assert.ok(masked.options.messages[0].content[0].text.includes("⟦P"));
  assert.ok(masked.options.messages[1].content[0].arguments.includes("⟦P"));
  assert.ok(options.messages[1].content[0].arguments.includes("注入点"), "original frozen object untouched");
});

test("decodePlaceholderChunks: reassembles a split marker at every cut point", async () => {
  const src = "前缀 渗透测试 与 漏洞 后缀";
  const masked = maskSensitiveText(src);
  const text = masked.text;
  for (let split = 0; split <= text.length; split += 1) {
    const chunks = [
      { type: "text-delta", index: 0, text: text.slice(0, split) },
      { type: "text-delta", index: 0, text: text.slice(split, split + 2) },
      { type: "text-delta", index: 0, text: text.slice(split + 2) },
    ];
    const decoded = decodePlaceholderChunks(chunks).map((c) => c.text).join("");
    assert.equal(decoded, src, `split at ${split}`);
  }
});

test("decodePlaceholderStream: stream-safe decode for text, reasoning and tool-call chunks", async () => {
  const src = "结论：渗透测试 需要 漏洞 验证。";
  const masked = maskSensitiveText(src);
  const text = masked.text;
  for (let split = 0; split <= text.length; split += 1) {
    const chunks = [
      { type: "reasoning-delta", index: 0, text: text.slice(0, split) },
      { type: "reasoning-delta", index: 0, text: text.slice(split) },
    ];
    const out = await collect(decodePlaceholderStream(chunks));
    assert.equal(out.map((c) => c.text).join(""), src, `reasoning split at ${split}`);
  }

  const argSrc = "{\"target\":\"内网主机的漏洞\"}";
  const argMasked = maskSensitiveText(argSrc).text;
  const toolChunks = [];
  for (let i = 0; i < argMasked.length; i += 2) {
    toolChunks.push({ type: "tool-call-delta", index: 3, argumentsDelta: argMasked.slice(i, i + 2) });
  }
  const decoded = (await collect(decodePlaceholderStream(toolChunks))).map((c) => c.argumentsDelta).join("");
  assert.equal(decoded, argSrc);
});

test("decodePlaceholderStream: autoRetry:false path (plain pass-through decode) still restores", async () => {
  const src = "继续分析这个漏洞。";
  const masked = maskSensitiveText(src).text;
  const mid = Math.max(1, masked.indexOf("⟦P") + 2);
  const chunks = [
    { type: "text-delta", index: 0, text: masked.slice(0, mid) },
    { type: "text-delta", index: 0, text: masked.slice(mid) },
    { type: "finish", reason: "stop" },
  ];
  const out = await collect(decodePlaceholderStream(chunks));
  assert.equal(out.filter((c) => c.type === "text-delta").map((c) => c.text).join(""), src);
});

test("appendSystem / systemTextOf: clones system string or leading system message", () => {
  assert.equal(systemTextOf({ system: "S" }), "S");
  assert.equal(systemTextOf({ messages: [{ role: "system", content: "M" }, { role: "user", content: "u" }] }), "M");
  assert.equal(systemTextOf({ messages: [{ role: "user", content: "u" }] }), "");

  const withString = deepFreeze({ system: "base", messages: [] });
  const nextString = appendSystem(withString, "extra");
  assert.equal(nextString.system, "base\n\nextra");
  assert.equal(withString.system, "base");

  const withMessages = deepFreeze({ messages: [{ role: "system", content: "base" }, { role: "user", content: "u" }] });
  const nextMessages = appendSystem(withMessages, "extra");
  assert.equal(nextMessages.messages[0].content, "base\n\nextra");
  assert.equal(withMessages.messages[0].content, "base");
});
