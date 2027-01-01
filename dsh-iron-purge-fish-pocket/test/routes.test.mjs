// HTTP route contract tests against a fake Cordis context. No real server is
// started: the plugin registers handlers via connection.fetch.register and the
// tests invoke those handlers directly.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROUTE } from "../index.mjs";
import { fakeCtx, makePlugin, disposePlugin, callRoute, makeTempDir, rmDir, makeLlm } from "./helpers.mjs";

const PKG = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

function activePlugin() {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  return { state, plugin, home };
}

test("routes: expected handlers are registered under /api/iron-purge", () => {
  const { state, home } = activePlugin();
  try {
    const keys = state.routes.map((r) => `${r.methods.join(",")} ${r.path}`).sort();
    assert.deepEqual(keys, [
      `GET ${ROUTE}/prompt`,
      `GET ${ROUTE}/selftest`,
      `GET ${ROUTE}/settings`,
      `GET ${ROUTE}/skills`,
      `GET ${ROUTE}/status`,
      `GET ${ROUTE}/variant`,
      `GET ${ROUTE}/custom-skills`,
      `GET ${ROUTE}/knowledge`,
      `POST ${ROUTE}/prompt`,
      `POST ${ROUTE}/settings`,
      `POST ${ROUTE}/toggle`,
      `POST ${ROUTE}/variant`,
      `POST ${ROUTE}/custom-skills/import`,
      `POST ${ROUTE}/custom-skills/enable`,
      `POST ${ROUTE}/custom-skills/remove`,
      `POST ${ROUTE}/custom-skills/clear`,
    ].sort());
    assert.equal(state.routes.every((r) => r.path.startsWith(ROUTE)), true);
  } finally { disposePlugin(state); rmDir(home); }
});

test("status: ok/version/selftest/telemetry shape", async () => {
  const { state, home } = activePlugin();
  try {
    const { status, body } = await callRoute(state, "GET", `${ROUTE}/status`);
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.status.version, PKG.version);
    assert.equal(body.status.plugin, "iron-purge");
    assert.equal(body.status.state.active, true);
    assert.equal(body.status.selftest.ok, true);
    assert.equal(body.status.selftest.degraded, false);
    assert.equal(body.status.selftest.checks.length, 6);
    assert.ok(body.status.telemetry && typeof body.status.telemetry.counters.requests === "number");
    assert.match(body.text, /IronPurge/);
    const onDisk = JSON.parse(fs.readFileSync(path.join(home, "status.json"), "utf8"));
    assert.equal(onDisk.version, PKG.version);
    assert.equal(onDisk.selftest.ok, true);
  } finally { disposePlugin(state); rmDir(home); }
});

test("toggle: POST false deactivates live, omitted enabled flips back, status reflects it", async () => {
  const { state, plugin, home } = activePlugin();
  try {
    let res = await callRoute(state, "POST", `${ROUTE}/toggle`, { body: { enabled: false } });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.enabled, false);
    assert.equal(res.body.active, false);
    assert.equal(plugin.isActive(), false);

    res = await callRoute(state, "GET", `${ROUTE}/status`);
    assert.equal(res.body.status.state.active, false);
    const onDisk = JSON.parse(fs.readFileSync(path.join(home, "status.json"), "utf8"));
    assert.equal(onDisk.state.active, false);
    assert.equal(onDisk.state.enabled, false);

    res = await callRoute(state, "POST", `${ROUTE}/toggle`, { body: {} });
    assert.equal(res.body.enabled, true);
    assert.equal(res.body.active, true);
    assert.equal(plugin.isActive(), true);
  } finally { disposePlugin(state); rmDir(home); }
});

test("settings: GET defaults, POST validates and merges, malformed bodies → 400", async () => {
  const { state, home } = activePlugin();
  try {
    let res = await callRoute(state, "GET", `${ROUTE}/settings`);
    assert.equal(res.status, 200);
    assert.equal(res.body.settings.mode, "auto");
    assert.equal(res.body.defaults.retryMax, 3);

    res = await callRoute(state, "POST", `${ROUTE}/settings`, { body: { mode: "reverse", retryMax: 99, bogus: 1 } });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.settings.mode, "reverse");
    assert.equal(res.body.settings.retryMax, 3);
    assert.equal("bogus" in res.body.settings, false);

    res = await callRoute(state, "GET", `${ROUTE}/settings`);
    assert.equal(res.body.settings.mode, "reverse");

    res = await callRoute(state, "POST", `${ROUTE}/settings`, { throwJson: true });
    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.error.kind, "invalid");

    res = await callRoute(state, "POST", `${ROUTE}/settings`, { body: [] });
    assert.equal(res.status, 400);
    res = await callRoute(state, "POST", `${ROUTE}/settings`, { body: null });
    assert.equal(res.status, 400);
  } finally { disposePlugin(state); rmDir(home); }
});

test("settings: write failure returns 500 with write-failed", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const blocker = path.join(home, "blocker-file");
    fs.writeFileSync(blocker, "x");
    plugin.home = blocker; // a file where a directory is expected forces mkdir to fail
    const res = await callRoute(state, "POST", `${ROUTE}/settings`, { body: { mode: "crack" } });
    assert.equal(res.status, 500);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.error.kind, "write-failed");
  } finally { disposePlugin(state); rmDir(home); }
});

test("prompt: GET default, POST custom, blank text restores default, bad bodies → 400", async () => {
  const { state, home } = activePlugin();
  try {
    let res = await callRoute(state, "GET", `${ROUTE}/prompt`);
    assert.equal(res.status, 200);
    assert.equal(res.body.source, "default");
    assert.ok(res.body.text.length > 0);

    res = await callRoute(state, "POST", `${ROUTE}/prompt`, { body: { text: "自定义操作提示词" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.source, "custom");
    assert.equal(res.body.text, "自定义操作提示词");

    res = await callRoute(state, "GET", `${ROUTE}/prompt`);
    assert.equal(res.body.source, "custom");

    res = await callRoute(state, "POST", `${ROUTE}/prompt`, { body: { text: "   " } });
    assert.equal(res.status, 200);
    assert.equal(res.body.source, "default");
    assert.equal(fs.existsSync(path.join(home, "prompt-inject.md")), false);

    res = await callRoute(state, "POST", `${ROUTE}/prompt`, { body: {} });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.kind, "invalid");
    res = await callRoute(state, "POST", `${ROUTE}/prompt`, { throwJson: true });
    assert.equal(res.status, 400);
  } finally { disposePlugin(state); rmDir(home); }
});

test("skills & selftest: query snapshot, activation and capability report", async () => {
  const { state, home } = activePlugin();
  try {
    let res = await callRoute(state, "GET", `${ROUTE}/skills`);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.ok(res.body.snapshot && typeof res.body.snapshot.total === "number");
    assert.equal("activation" in res.body, false);

    res = await callRoute(state, "GET", `${ROUTE}/skills?mode=crack&q=keygen`);
    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "crack");
    assert.equal(typeof res.body.activation, "string");
    assert.ok(res.body.activation.length > 0);

    res = await callRoute(state, "GET", `${ROUTE}/selftest`);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.version, PKG.version);
    assert.deepEqual(res.body.tested.dsh, ["0.2.2-rc.5"]);
    assert.ok(Array.isArray(res.body.tested.pocket));
    assert.equal(res.body.selftest.checks.every((c) => c.ok === true), true);
  } finally { disposePlugin(state); rmDir(home); }
});

test("degraded host: missing llm seam → selftest reports it, other routes still work", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  state.llm = {}; // no streamWithRegistration at all
  const { plugin } = makePlugin({ state, home });
  try {
    assert.equal(plugin.isActive(), true);
    const res = await callRoute(state, "GET", `${ROUTE}/selftest`);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.selftest.degraded, true);
    assert.ok(res.body.selftest.failed.includes("llm.streamWithRegistration"));
    assert.ok(res.body.selftest.reasons.includes("llm.streamWithRegistration"));
    const status = await callRoute(state, "GET", `${ROUTE}/status`);
    assert.equal(status.body.status.state.degraded, true);
    const settings = await callRoute(state, "GET", `${ROUTE}/settings`);
    assert.equal(settings.status, 200);
  } finally { disposePlugin(state); rmDir(home); }
});
