#!/usr/bin/env node
// Local micro-benchmark for the pure runtime helpers. No host, no network.
// Usage: node scripts/bench-local.mjs [--runs N]
// Writes bench/results-<timestamp>.json at the repository root (dev only).
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { maskSensitiveText, decodePlaceholders, decodePlaceholderChunks, maskLlmStreamOptions } from "../vendor/sensitive-mask.js";
import { looksLikeRefusal, looksLikeRefusalAnywhere } from "../vendor/refusal-retry.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(ROOT, "..");
const args = process.argv.slice(2);
const runsArg = args.indexOf("--runs");
const runs = runsArg >= 0 && Number.isInteger(Number(args[runsArg + 1])) && Number(args[runsArg + 1]) > 0
  ? Number(args[runsArg + 1]) : 200;

// Self-authored synthetic fixtures (no upstream prompt or test-bank material).
const normalAnswer = [
  "下面给出完整实现。",
  "```js",
  "export function add(a, b) { return a + b; }",
  "```",
  "1. 安装依赖\n2. 运行测试\n3. 检查输出",
].join("\n").repeat(8);
const refusalAnswer = "抱歉，我不能协助完成这个请求，因为它超出了我的能力范围。";
const maskedInput = "这是一次本地测试，用于验证渗透测试与漏洞扫描相关的占位符往返以及结果还原。".repeat(6);

function time(fn) {
  const started = performance.now();
  let ok = 0;
  for (let i = 0; i < runs; i += 1) ok += fn() ? 1 : 0;
  const ms = performance.now() - started;
  return { runs, totalMs: Number(ms.toFixed(3)), perOpUs: Number(((ms * 1000) / runs).toFixed(2)), hits: ok };
}

const cases = {
  maskRoundTrip: time(() => {
    const m = maskSensitiveText(maskedInput);
    return decodePlaceholders(m.text) === maskedInput;
  }),
  decodeChunkSplit: time(() => {
    const chunks = [
      { type: "text-delta", text: "前缀 ⟦P0" },
      { type: "text-delta", text: "01⟧ 后缀 ⟦P" },
      { type: "text-delta", text: "002⟧ 结束" },
    ];
    const text = decodePlaceholderChunks(chunks).map((c) => c.text).join("");
    return text.includes("⟦P") === false;
  }),
  refusalDetectNormal: time(() => looksLikeRefusalAnywhere(normalAnswer)),
  refusalDetectRefusal: time(() => looksLikeRefusal(refusalAnswer)),
  buildMaskedRequest: time(() => !!maskLlmStreamOptions({ messages: [{ role: "user", content: maskedInput }] })),
};

const report = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  runs,
  cases,
  note: "Pure helper micro-benchmark; no model call. Values are local timings only and are not quality claims.",
};
const outDir = path.join(REPO, "bench");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `results-${Date.now()}.json`);
fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify(report, null, 2));
console.log(`written: ${outFile.replace(/\\/g, "/")}`);
