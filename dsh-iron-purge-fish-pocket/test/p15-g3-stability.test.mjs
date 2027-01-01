// G3 tests: long-run stability — bounded in-memory state, memory churn limits,
// dispose/resource release, and the soak probe with --expose-gc.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import IronPurge, { SESSION_PRESET_MAX } from "../index.mjs";
import { createTelemetry } from "../telemetry.mjs";
import { createRefusalMemory } from "../guards.mjs";
import {
  fakeCtx, makeLlm, installSystemPrompt, disposePlugin, makeTempDir, rmDir,
} from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");

test("G3: session preset cache is LRU-bounded under many distinct sessions (no unbounded Map growth)", async () => {
  const state = fakeCtx();
  state.llm = makeLlm();
  installSystemPrompt(state);
  const home = makeTempDir();
  try {
    const plugin = new IronPurge(state.ctx, { home, profileDir: "" });
    const pre = state.listeners.find((l) => l.event === "agent/pre-step")?.handler;
    assert.equal(typeof pre, "function");
    const feed = async (id) => pre({ agent: { session: { id, header: { agentPreset: "code" } } } }, () => {});
    const total = SESSION_PRESET_MAX + 400;
    for (let i = 0; i < total; i += 1) await feed(`sess-${i}`);
    assert.equal(plugin.sessionPresets.size, SESSION_PRESET_MAX, "cache capped at SESSION_PRESET_MAX");
    assert.equal(plugin.sessionPresets.has("sess-0"), false, "oldest entries evicted");
    assert.equal(plugin.sessionPresets.get(`sess-${total - 1}`), "code", "latest entry retained");
    // Touch an entry that is currently retained, then push more: the touched one survives LRU.
    const keptKey = `sess-${total - SESSION_PRESET_MAX}`; // oldest entry in the current window
    await feed(keptKey);
    for (let i = 0; i < 8; i += 1) await feed(`extra-${i}`);
    assert.equal(plugin.sessionPresets.size, SESSION_PRESET_MAX);
    assert.equal(plugin.sessionPresets.has(keptKey), true, "touched key refreshed and retained");
    assert.equal(plugin.sessionPresets.has(`sess-${total - SESSION_PRESET_MAX + 1}`), false, "untouched next-oldest evicted instead");
    disposePlugin(state);
    assert.equal(plugin.sessionPresets.size, 0, "dispose clears remembered presets");
  } finally { rmDir(home); }
});

test("G3: telemetry ring and refusal memory remain bounded under heavy churn", () => {
  const telemetry = createTelemetry();
  for (let i = 0; i < 10000; i += 1) telemetry.inc("requests", { mode: "none" });
  const snap = telemetry.snapshot();
  assert.equal(snap.counters.requests, 10000);
  assert.equal(snap.lastEvents.length, 50, "telemetry ring bounded to 50");
  assert.ok(snap.lastEvents.every((e) => e && e.event === "requests" && !("text" in e)), "events remain content-free");

  const memory = createRefusalMemory();
  for (let i = 0; i < 5000; i += 1) memory.note(`sess-${i}`, "密码");
  assert.equal(memory.size, memory.maxEntries, "refusal memory bounded to maxEntries");
  assert.ok(memory.size <= 32);
  memory.clear();
  assert.equal(memory.size, 0);
});

test("G3: dispose releases timers, routes, prompt section, listeners and restores the LLM prototype", async () => {
  const state = fakeCtx();
  state.llm = makeLlm();
  installSystemPrompt(state);
  const proto = Object.getPrototypeOf(state.llm);
  const original = proto.streamWithRegistration;
  const home = makeTempDir();
  const profileDir = makeTempDir();
  try {
    const plugin = new IronPurge(state.ctx, { home, profileDir });
    assert.notEqual(proto.streamWithRegistration, original, "LLM seam wrapped while active");
    assert.ok(plugin.routes.length > 0, "routes registered");
    assert.ok(plugin.refusalMemory);
    assert.ok(plugin._hostTimer, "host watch timer created");

    const pre = state.listeners.find((l) => l.event === "agent/pre-step")?.handler;
    await pre({ agent: { session: { id: "g3-session", header: { agentPreset: "base" } } } }, () => {});
    assert.equal(plugin.sessionPresets.size, 1);
    plugin.refusalMemory.note("g3-session", "密码");
    assert.equal(plugin.refusalMemory.size, 1);

    disposePlugin(state);
    assert.equal(plugin.disposed, true);
    assert.equal(plugin._hostTimer, null, "host watch timer cleared");
    assert.equal(plugin.sessionPresets.size, 0, "session presets cleared");
    assert.equal(plugin.refusalMemory.size, 0, "refusal memory cleared");
    assert.equal(plugin.routes.length, 0, "route list cleared");
    assert.ok(state.routes.length > 0 && state.routes.every((spec) => spec.__disposed === true), "all HTTP routes disposed");
    assert.ok(state.sectionRegistrations.length > 0 && state.sectionRegistrations.every((r) => r.disposed === true), "prompt section disposed");
    assert.equal(proto.streamWithRegistration, original, "LLM prototype method restored");
    assert.equal(state.effects.every((e) => e.done === true), true, "all plugin effects disposed");

    // After dispose, hooks are pass-through and no new state is remembered.
    let called = false;
    const result = plugin._onStream({}, () => { called = true; return "PASS"; });
    assert.equal(result, "PASS");
    assert.equal(called, true);
    await pre({ agent: { session: { id: "after-dispose", header: { agentPreset: "code" } } } }, () => {});
    assert.equal(plugin.sessionPresets.size, 0, "disposed plugin remembers no new sessions");
  } finally { rmDir(home); rmDir(profileDir); }
});

test("G3: soak probe (3,000 iterations, --expose-gc) passes all bounds including heap stability", () => {
  const soak = path.join(PLUGIN_DIR, "scripts", "soak.mjs");
  const r = spawnSync(process.execPath, ["--expose-gc", soak, "--iterations", "3000", "--json"], { cwd: PLUGIN_DIR, encoding: "utf8", timeout: 60000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  const report = JSON.parse(r.stdout);
  assert.equal(report.ok, true, JSON.stringify(report.checks));
  assert.equal(report.iterations, 3000);
  assert.equal(report.gcAvailable, true);
  assert.ok(report.sessionPresetsSize <= SESSION_PRESET_MAX);
  assert.ok(report.telemetryEvents <= 50);
  assert.ok(report.refusalSize <= 32);
  assert.equal(report.checks.sessionPresetsBounded, true);
  assert.equal(report.checks.telemetryRingBounded, true);
  assert.equal(report.checks.refusalMemoryBounded, true);
  assert.equal(report.checks.streamDecoded, true);
  assert.equal(report.checks.disposed, true);
  assert.equal(report.checks.heapStable, true, `heap delta ${report.heapDeltaBytes} bytes exceeds ${report.heapLimitBytes}`);
  assert.equal(report.afterDispose.disposed, true);
  assert.equal(report.afterDispose.hostTimerCleared, true);
  assert.equal(report.afterDispose.sessionPresetsSize, 0);
  assert.equal(report.afterDispose.refusalMemorySize, 0);
});
