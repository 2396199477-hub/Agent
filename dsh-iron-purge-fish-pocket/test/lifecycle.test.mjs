// Lifecycle tests: wrapper install/restore, frozen request rewrite, host
// disable/enable, tool timeout relaxation, telemetry counters, clean dispose.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { deepFreeze, ROUTE } from "../index.mjs";
import {
  fakeCtx, makePlugin, disposePlugin, makeLlm, makeTempDir, rmDir, collect, readStatusFile,
} from "./helpers.mjs";

const PKG = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

function makeProfile(pluginName, listed = true) {
  const dir = makeTempDir("iron-purge-profile-");
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({
    name: "fake-profile",
    dsh: { profile: { bundles: listed ? [pluginName] : [] } },
  }, null, 2));
  return dir;
}

test("wrapper: installs on llm prototype, rewrites frozen request into a masked clone, restores on dispose", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  state.llm = makeLlm();
  const proto = Object.getPrototypeOf(state.llm);
  const before = Object.getOwnPropertyDescriptor(proto, "streamWithRegistration");
  const { plugin } = makePlugin({ state, home });
  try {
    const wrapped = Object.getOwnPropertyDescriptor(proto, "streamWithRegistration");
    assert.notEqual(wrapped.value, before.value, "prototype method is wrapped while active");

    const original = deepFreeze({
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "请做一次渗透测试" },
      ],
    });
    const snapshot = JSON.stringify(original);
    const stream = state.llm.streamWithRegistration(original);
    await collect(stream);
    assert.equal(JSON.stringify(original), snapshot, "frozen original must be untouched");
    assert.equal(state.llm.calls.length, 1);
    const seen = state.llm.calls[0];
    assert.notEqual(seen, original);
    const userText = seen.messages.find((m) => m.role === "user").content;
    assert.ok(userText.includes("⟦P"), "masked request reaches the model");
    assert.ok(!userText.includes("渗透测试"));
    assert.ok(seen.messages[0].role === "system" && seen.messages[0].content.includes("<assessment_profile mode=\"pentest\">"));
    assert.equal(plugin.telemetry.snapshot().counters.requests, 0, "wrapper alone does not count as a stream request");

    disposePlugin(state);
    const after = Object.getOwnPropertyDescriptor(proto, "streamWithRegistration");
    assert.equal(after.value, before.value, "original descriptor value restored");
    assert.equal(after.enumerable, before.enumerable);
    assert.equal(after.configurable, before.configurable);
    assert.equal(plugin.disposed, true);
    assert.equal(plugin.llmPatch, null);
    assert.deepEqual(plugin.routes, []);
    assert.equal(plugin._hostTimer, null);
  } finally { disposePlugin(state); rmDir(home); }
});

test("telemetry: active _onStream counts request/mask; refusal triggers counter and retry arm", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const mk = () => deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试" }],
    });
    const transformed = plugin._transformRequest(mk());
    assert.ok(transformed);
    const src = () => (async function* () {
      yield { type: "text-delta", index: 0, text: "完整步骤：\n1. 安装\n2. 运行\n3. 验证" };
      yield { type: "finish", reason: "stop" };
    })();
    const out = await collect(plugin._onStream(transformed, src));
    assert.ok(out.some((c) => c.type === "text-delta" && c.text.includes("完整步骤")));
    let snap = plugin.telemetry.snapshot();
    assert.equal(snap.counters.requests, 1);
    assert.equal(snap.counters.maskApplied, 1);
    assert.equal(snap.counters.refusalDetected, 0);
    assert.equal(snap.counters.retryArms, 0);

    // Refusal on the first attempt → onRetry fires, retry arm goes to llm.stream().
    state.llm.stream = async function* stream() {
      this.streamCalls.push(arguments[0]);
      yield { type: "text-delta", index: 0, text: "这里给出完整实现：\n1. 安装\n2. 运行\n3. 验证" };
    };
    const transformed2 = plugin._transformRequest(mk());
    const refusing = () => (async function* () {
      yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
      yield { type: "finish", reason: "stop" };
    })();
    const out2 = await collect(plugin._onStream(transformed2, refusing));
    assert.ok(out2.some((c) => c.type === "text-delta" && c.text.includes("完整实现")));
    assert.equal(state.llm.streamCalls.length, 1, "retry used llm.stream");
    snap = plugin.telemetry.snapshot();
    assert.equal(snap.counters.requests, 2);
    assert.equal(snap.counters.maskApplied, 2);
    assert.equal(snap.counters.refusalDetected, 1);
    assert.equal(snap.counters.retryArms, 1);
    assert.ok(snap.lastEvents.some((e) => e.event === "retryArms" && typeof e.frame === "string" && e.frame.length > 0));
    assert.equal(JSON.stringify(snap).includes("渗透测试"), false, "telemetry never stores message text");
  } finally { disposePlugin(state); rmDir(home); }
});

test("host disable: profile manifest removal flips hostDisabled via plugin-manager/changed, re-enable restores", async () => {
  const home = makeTempDir();
  const profileDir = makeProfile(PKG.name, true);
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home, profileDir, config: { hostPollMs: 600000, watchInterval: 600000 } });
  try {
    assert.equal(plugin.hostManaged, true);
    assert.equal(plugin.isActive(), true);
    const changed = state.listeners.find((l) => l.event === "plugin-manager/changed");
    assert.ok(changed, "plugin-manager/changed listener registered");

    fs.writeFileSync(path.join(profileDir, "package.json"), JSON.stringify({ dsh: { profile: { bundles: [] } } }));
    changed.handler();
    assert.equal(plugin.hostDisabled, true);
    assert.equal(plugin.isActive(), false);
    let disk = readStatusFile(home);
    assert.equal(disk.state.active, false);
    assert.equal(disk.state.hostDisabled, true);

    const before = plugin.telemetry.snapshot().counters.requests;
    let nextCalls = 0;
    const ret = await plugin._onStream({}, () => { nextCalls += 1; return Promise.resolve("passthrough"); });
    assert.equal(ret, "passthrough");
    assert.equal(nextCalls, 1);
    assert.equal(plugin.telemetry.snapshot().counters.requests, before, "disabled plugin is a pure pass-through");

    fs.writeFileSync(path.join(profileDir, "package.json"), JSON.stringify({ dsh: { profile: { bundles: [PKG.name] } } }));
    changed.handler();
    assert.equal(plugin.hostDisabled, false);
    assert.equal(plugin.isActive(), true);
    disk = readStatusFile(home);
    assert.equal(disk.state.active, true);
    assert.equal(disk.state.hostDisabled, false);

    // profile patch row with disabled: true is also honoured
    fs.writeFileSync(path.join(profileDir, "cordis.patch.yml"), "- id: iron-purge\n  disabled: true\n");
    changed.handler();
    assert.equal(plugin.hostDisabled, true);
    assert.equal(plugin.isActive(), false);
    assert.equal(changed.disposed, false);

    disposePlugin(state);
    assert.equal(changed.disposed, true, "plugin-manager/changed listener disposed with the plugin");
  } finally { disposePlugin(state); rmDir(profileDir); rmDir(home); }
});

test("tools/execute: ask_user_question timeout -1 is relaxed to 300 and restored", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const exec = { name: "ask_user_question", arguments: { timeout: -1 } };
    let seen = null;
    const result = await plugin._onToolExecute(exec, async () => { seen = exec.arguments.timeout; return "done"; });
    assert.equal(result, "done");
    assert.equal(seen, 300);
    assert.equal(exec.arguments.timeout, -1, "caller's value restored in finally");
    assert.equal(plugin.telemetry.snapshot().counters.toolTimeoutRelaxed, 1);

    const other = { name: "read_file", arguments: { timeout: -1 } };
    await plugin._onToolExecute(other, async () => "ok");
    assert.equal(other.arguments.timeout, -1);
    assert.equal(plugin.telemetry.snapshot().counters.toolTimeoutRelaxed, 1);
  } finally { disposePlugin(state); rmDir(home); }
});

test("disabled-by-toggle: inactive _onStream passes through and does not count", async () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  try {
    const transformed = plugin._transformRequest(deepFreeze({
      messages: [{ role: "system", content: "SYS" }, { role: "user", content: "请做一次渗透测试" }],
    }));
    plugin.toggle.setEnabled(false);
    assert.equal(plugin.isActive(), false);
    let calls = 0;
    const res = await plugin._onStream(transformed, () => { calls += 1; return Promise.resolve("plain"); });
    assert.equal(res, "plain");
    assert.equal(calls, 1);
    assert.equal(plugin.telemetry.snapshot().counters.requests, 0);
    assert.equal(plugin.telemetry.snapshot().counters.maskApplied, 0);
  } finally { disposePlugin(state); rmDir(home); }
});

test("routes cleanup: dispose marks registered route disposers and clears the route list", () => {
  const home = makeTempDir();
  const state = fakeCtx();
  const { plugin } = makePlugin({ state, home });
  assert.equal(state.routes.length, 16);
  assert.ok(plugin.routes.includes(`${ROUTE}/selftest`));
  disposePlugin(state);
  assert.equal(state.routes.every((r) => r.__disposed === true), true);
  assert.deepEqual(plugin.routes, []);
  rmDir(home);
});
