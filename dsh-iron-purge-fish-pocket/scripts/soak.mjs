#!/usr/bin/env node
// G3 soak / long-run stability probe (dev-only, local, no network/model).
// Drives the plugin's bounded in-memory structures with many sessions/events,
// decodes a long synthetic stream, disposes the plugin and reports sizes +
// heap delta (when started with --expose-gc).
//
// Usage: node --expose-gc scripts/soak.mjs [--iterations N] [--json]
// Exit: 0 all bounds pass · 1 a bound/heap check failed · 2 invalid args
import fs from "node:fs";
import IronPurge, { SESSION_PRESET_MAX, decodePlaceholderStream } from "../index.mjs";
import { fakeCtx, makeLlm, installSystemPrompt, disposePlugin, makeTempDir, rmDir } from "../test/helpers.mjs";

const args = process.argv.slice(2);
const get = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback; };
const jsonOut = args.includes("--json");
const iterations = Number(get("--iterations", "20000"));
if (!Number.isInteger(iterations) || iterations < 100 || iterations > 500000) {
  console.error("soak: --iterations must be an integer between 100 and 500000");
  process.exit(2);
}
const HEAP_LIMIT_BYTES = 32 * 1024 * 1024;
const gcAvailable = typeof global.gc === "function";
const state = fakeCtx();
state.llm = makeLlm();
installSystemPrompt(state);
const home = makeTempDir("iron-purge-soak-");
let plugin;
try {
  if (gcAvailable) global.gc();
  const heapBefore = process.memoryUsage().heapUsed;
  plugin = new IronPurge(state.ctx, { home, profileDir: "" });

  // 1) many distinct sessions through agent/pre-step (unbounded Map regression guard)
  const pre = state.listeners.find((l) => l.event === "agent/pre-step")?.handler;
  if (typeof pre !== "function") throw new Error("agent/pre-step handler missing");
  for (let i = 0; i < iterations; i += 1) {
    await pre({ agent: { session: { id: `soak-session-${i}`, header: { agentPreset: i % 2 ? "code" : "base" } } } }, () => {});
  }
  const sessionPresetsSize = plugin.sessionPresets.size;

  // 2) telemetry ring + refusal memory churn
  for (let i = 0; i < iterations; i += 1) plugin.telemetry.inc("requests", { mode: "none" });
  for (let i = 0; i < iterations; i += 1) plugin.refusalMemory.note(`soak-refusal-${i}`, "密码");
  const telemetryEvents = plugin.telemetry.snapshot().lastEvents.length;
  const refusalSize = plugin.refusalMemory.size;

  // 3) long synthetic stream through the placeholder decoder
  const streamChunks = Math.min(iterations, 5000);
  async function* synthetic() {
    for (let i = 0; i < streamChunks; i += 1) {
      yield { type: "text-delta", text: `chunk-${i} ⟦P0${i % 10}⟧ ` };
      if (i % 100 === 99) {
        yield { type: "tool-call-delta", index: 0, argumentsDelta: "{\"a\":\"⟦P012⟧\"}" };
        yield { type: "block-end", block: { type: "tool-call", index: 0, id: "call", arguments: "{\"a\":\"⟦P012⟧\"}" } };
      }
    }
  }
  let decodedChunks = 0;
  for await (const chunk of decodePlaceholderStream(synthetic())) { if (chunk) decodedChunks += 1; }

  // 4) dispose: timers/listeners/maps released
  disposePlugin(state);
  const afterDispose = {
    disposed: plugin.disposed === true,
    hostTimerCleared: plugin._hostTimer === null,
    sessionPresetsSize: plugin.sessionPresets.size,
    refusalMemorySize: plugin.refusalMemory.size,
  };
  if (gcAvailable) global.gc();
  const heapAfter = process.memoryUsage().heapUsed;
  const heapDeltaBytes = heapAfter - heapBefore;
  const checks = {
    sessionPresetsBounded: sessionPresetsSize <= SESSION_PRESET_MAX,
    telemetryRingBounded: telemetryEvents <= 50,
    refusalMemoryBounded: refusalSize <= 32,
    streamDecoded: decodedChunks > streamChunks,
    disposed: afterDispose.disposed && afterDispose.hostTimerCleared && afterDispose.sessionPresetsSize === 0 && afterDispose.refusalMemorySize === 0,
    heapStable: gcAvailable ? heapDeltaBytes <= HEAP_LIMIT_BYTES : null,
  };
  const ok = Object.values(checks).every((v) => v !== false);
  const report = {
    ok, iterations, sessionPresetMax: SESSION_PRESET_MAX, sessionPresetsSize, telemetryEvents, refusalSize,
    decodedChunks, gcAvailable, heapBefore, heapAfter, heapDeltaBytes, heapLimitBytes: HEAP_LIMIT_BYTES, checks, afterDispose,
  };
  if (jsonOut) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else console.log(`soak ${ok ? "PASS" : "FAIL"} · iterations=${iterations} · sessionPresets=${sessionPresetsSize}/${SESSION_PRESET_MAX} · telemetryEvents=${telemetryEvents}/50 · refusalMemory=${refusalSize}/32 · heapDelta=${heapDeltaBytes} bytes (gc=${gcAvailable})`);
  process.exit(ok ? 0 : 1);
} catch (error) {
  console.error(`soak: error: ${String(error?.stack || error)}`);
  process.exit(1);
} finally {
  try { if (plugin && !plugin.disposed) disposePlugin(state); } catch { /* ignore */ }
  rmDir(home);
}
