// Capability probing / version drift tests for combat.mjs and the plugin selftest.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  probeSeams, describeDrift, packageVersion, packageName, TESTED_DSH, TESTED_POCKET,
  SEAM_TABLE, REQUIRED_SEAMS,
} from "../combat.mjs";
import { pluginVersion } from "../status.mjs";
import IronPurge, { ROUTE } from "../index.mjs";
import { fakeCtx, makePlugin, disposePlugin, makeTempDir, rmDir, makeLlm, callRoute, readStatusFile } from "./helpers.mjs";

const PKG = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

function fullContext() {
  const state = fakeCtx();
  state.llm = makeLlm();
  state.systemPrompt = { section() { return () => {}; } };
  return state;
}

test("combat: single source of truth for version and declared host matrix", () => {
  assert.equal(packageVersion(), PKG.version);
  assert.equal(packageName(), PKG.name);
  assert.equal(pluginVersion(), PKG.version, "status.pluginVersion agrees with package.json");
  assert.deepEqual([...TESTED_DSH], ["0.2.2-rc.5"]);
  assert.ok(TESTED_POCKET.includes("1.2.7") && TESTED_POCKET.includes("1.2.8"));
  assert.deepEqual(REQUIRED_SEAMS, ["ctx.on", "ctx.effect", "ctx.inject", "systemPrompt.section", "llm.streamWithRegistration", "connection.fetch.register"]);
  assert.equal(SEAM_TABLE.filter((s) => s.critical).every((s) => s.purpose.length > 0), true);
});

test("probeSeams: full context passes every check; empty context is degraded", () => {
  const state = fullContext();
  const good = probeSeams({ ctx: state.ctx, llm: state.llm });
  assert.equal(good.ok, true);
  assert.equal(good.degraded, false);
  assert.deepEqual(good.failed, []);
  assert.equal(good.checks.length, 6);
  assert.equal(good.version, PKG.version);

  const bad = probeSeams({});
  assert.equal(bad.ok, false);
  assert.equal(bad.degraded, true);
  assert.deepEqual(bad.reasons.sort(), ["ctx.effect", "ctx.on", "llm.streamWithRegistration"].sort());
  assert.equal(bad.checks.filter((c) => !c.ok).length, 6);
});

test("probeSeams: optional seams missing → ok stays true, failures are listed", () => {
  const state = fullContext();
  state.ctx.connection = {}; // no fetch.register
  state.systemPrompt = null; // no section service
  const report = probeSeams({ ctx: state.ctx, llm: state.llm });
  assert.equal(report.ok, true);
  assert.equal(report.degraded, false);
  assert.deepEqual(report.failed.sort(), ["connection.fetch.register", "systemPrompt.section"].sort());
  assert.deepEqual(report.reasons, []);
});

test("probeSeams: llmPatched/routes/systemPromptSection are accepted as evidence", () => {
  const report = probeSeams({
    ctx: { on() {}, effect() {}, inject() {} },
    llmPatched: true, systemPromptSection: true, routes: 3,
  });
  assert.equal(report.ok, true);
  assert.deepEqual(report.failed, []);
});

test("describeDrift: reports lost and gained seams", () => {
  const state = fullContext();
  const before = probeSeams({ ctx: state.ctx, llm: state.llm });
  const after = probeSeams({ ctx: state.ctx, llm: {} });
  const drift = describeDrift(before, after);
  assert.deepEqual(drift.lost, ["llm.streamWithRegistration"]);
  assert.deepEqual(drift.gained, []);
  const gained = describeDrift(after, before);
  assert.deepEqual(gained.gained, ["llm.streamWithRegistration"]);
});

test("plugin: host without llm seam still loads, reports degraded, keeps working as pass-through", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  state.llm = {};
  const { plugin } = makePlugin({ state, home });
  try {
    assert.equal(plugin.isActive(), true);
    assert.equal(!!plugin.llmPatch, false);
    const report = plugin._selftestReport();
    assert.equal(report.ok, false);
    assert.equal(report.degraded, true);
    assert.ok(report.reasons.includes("llm.streamWithRegistration"));
    const disk = readStatusFile(home);
    assert.equal(disk.state.degraded, true);
    assert.equal(disk.selftest.degraded, true);
    // pure pass-through is safe (missing state marker → next())
    let called = 0;
    const result = plugin._onStream({}, () => { called += 1; return "pass"; });
    assert.equal(result, "pass");
    assert.equal(called, 1);
  } finally { disposePlugin(state); rmDir(home); }
});

test("plugin: missing optional seams → still ok, reasons empty, failed names the gaps", () => {
  const home2 = makeTempDir();
  const state2 = fakeCtx();
  state2.llm = makeLlm();
  // no systemPrompt installed → fakeCtx.inject passes systemPrompt: null and the section is skipped
  state2.ctx.connection = {};
  const p2 = new IronPurge(state2.ctx, { home: home2, profileDir: "" });
  try {
    assert.equal(p2.systemPromptSection, false);
    const report = p2._selftestReport();
    assert.equal(report.ok, true);
    assert.equal(report.degraded, false);
    assert.ok(report.failed.includes("systemPrompt.section"));
    assert.ok(report.failed.includes("connection.fetch.register"));
  } finally { disposePlugin(state2); rmDir(home2); }
});
