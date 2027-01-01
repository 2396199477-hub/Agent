// G2 tests: settings persistence across restart, restart recovery, and fallback /
// rollback for abnormal state (corrupt settings.json / toggle.json, failed writes).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_SETTINGS, readSettings, readSettingsState, writeSettings, settingsPath,
} from "../settings.mjs";
import { createToggle, readToggle, writeToggle, togglePath } from "../toggle.mjs";
import {
  fakeCtx, makeTempDir, rmDir, makePlugin, disposePlugin, callRoute,
} from "./helpers.mjs";

const tmpFiles = (home) => fs.readdirSync(home).filter((f) => f.endsWith(".tmp"));

test("G2: settings persist across restart, invalid/unknown fields are normalised, corrupt file falls back to defaults and is repaired by the next write", () => {
  const home = makeTempDir();
  try {
    assert.deepEqual(readSettings(home), { ...DEFAULT_SETTINGS });
    assert.deepEqual(readSettingsState(home), { exists: false, valid: true, error: "", settings: { ...DEFAULT_SETTINGS } });

    const saved = writeSettings(home, { mode: "reverse", promptVariant: "concise", skillLibraryChars: 8000, autoContinue: true, probeChars: 512, postPrompt: "hello", unknownKey: "dropped" });
    assert.equal(saved.mode, "reverse");
    assert.equal(saved.promptVariant, "concise");
    assert.equal(saved.skillLibraryChars, 8000);
    assert.equal(saved.autoContinue, true);
    const raw = fs.readFileSync(settingsPath(home), "utf8");
    assert.equal(raw.includes("unknownKey"), false, "unknown keys are not persisted");
    assert.equal(raw.includes("dropped"), false);

    // "restart": a fresh read returns the persisted values
    const restarted = readSettings(home);
    assert.equal(restarted.mode, "reverse");
    assert.equal(restarted.promptVariant, "concise");
    assert.equal(restarted.skillLibraryChars, 8000);
    assert.equal(restarted.autoContinue, true);
    assert.equal(restarted.probeChars, 512);
    assert.equal(restarted.postPrompt, "hello");
    assert.equal(readSettingsState(home).valid, true);

    // invalid patch values are rejected by normalisation and fall back to safe defaults
    writeSettings(home, { mode: "bogus", retryMax: 999, promptVariant: "nope", probeChars: 5, skillLibraryChars: 123, streamingProbe: "yes" });
    const kept = readSettings(home);
    assert.equal(kept.mode, DEFAULT_SETTINGS.mode);
    assert.equal(kept.retryMax, DEFAULT_SETTINGS.retryMax);
    assert.equal(kept.promptVariant, DEFAULT_SETTINGS.promptVariant);
    assert.equal(kept.probeChars, DEFAULT_SETTINGS.probeChars);
    assert.equal(kept.skillLibraryChars, DEFAULT_SETTINGS.skillLibraryChars);
    assert.equal(kept.streamingProbe, false);
    assert.equal(kept.autoContinue, true, "unrelated valid value from the first write is still preserved");

    // corrupt file → defaults (no crash), state reports the problem
    fs.writeFileSync(settingsPath(home), "{ this is not valid json", "utf8");
    const bad = readSettingsState(home);
    assert.equal(bad.exists, true);
    assert.equal(bad.valid, false);
    assert.ok(bad.error.length > 0);
    assert.deepEqual(readSettings(home), { ...DEFAULT_SETTINGS });
    fs.writeFileSync(settingsPath(home), "[1,2,3]", "utf8");
    assert.equal(readSettingsState(home).valid, false, "JSON array is not a settings object");
    assert.deepEqual(readSettings(home), { ...DEFAULT_SETTINGS });

    // next write repairs the file with defaults + patch, atomically, no temp leftovers
    const repaired = writeSettings(home, { promptVariant: "code" });
    assert.equal(repaired.promptVariant, "code");
    assert.equal(repaired.mode, DEFAULT_SETTINGS.mode);
    const after = readSettingsState(home);
    assert.equal(after.valid, true);
    assert.equal(after.settings.promptVariant, "code");
    assert.deepEqual(tmpFiles(home), []);
  } finally { rmDir(home); }
});

test("G2: failed settings write keeps the original file byte-identical and cleans temp files", () => {
  const home = makeTempDir();
  try {
    writeSettings(home, { mode: "pentest", retryMax: 4 });
    const original = fs.readFileSync(settingsPath(home));
    let restored = false;
    try {
      if (process.platform === "win32") {
        fs.chmodSync(settingsPath(home), 0o444); // rename over read-only target fails with EPERM
        restored = true;
        assert.throws(() => writeSettings(home, { mode: "crack" }));
      } else {
        fs.chmodSync(home, 0o500); // cannot create temp file in the dir
        restored = true;
        assert.throws(() => writeSettings(home, { mode: "crack" }));
      }
      assert.deepEqual(fs.readFileSync(settingsPath(home)), original, "original settings bytes preserved");
      assert.deepEqual(tmpFiles(home), [], "temp file cleaned up");
      assert.equal(readSettings(home).mode, "pentest", "previous value still readable");
    } finally {
      if (restored) { try { fs.chmodSync(process.platform === "win32" ? settingsPath(home) : home, 0o755); } catch { /* ignore */ } }
    }
  } finally { rmDir(home); }
});

test("G2: toggle persists across restart; corrupt/missing toggle.json falls back to default without flipping state and reports an error code; recovery clears it", () => {
  const home = makeTempDir();
  try {
    writeToggle(home, false);
    const config = { enabled: true };
    const t1 = createToggle({ config, home, platform: { id: "test" }, watchInterval: 60000 });
    assert.equal(config.enabled, false, "persisted value wins over bundle default on restart");
    assert.equal(t1.info().persisted, true);
    t1.stopWatch();

    fs.writeFileSync(togglePath(home), "not json", "utf8");
    const config2 = { enabled: true };
    const t2 = createToggle({ config: config2, home, platform: { id: "test" }, watchInterval: 60000 });
    assert.equal(config2.enabled, true, "corrupt file falls back to the default instead of throwing");
    const info2 = t2.info();
    assert.equal(info2.persisted, false);
    assert.match(info2.lastError, /./);
    assert.equal(info2.lastErrorCode, "ERR_IRON_PURGE_TOGGLE_READ");
    assert.equal(t2.info().enabled, true);

    t2.setEnabled(false); // explicit action repairs the file
    const repaired = readToggle(home);
    assert.equal(repaired.error, "");
    assert.equal(repaired.enabled, false);
    assert.equal(t2.info().persisted, true);
    assert.equal(t2.info().lastError, "");
    t2.stopWatch();
  } finally { rmDir(home); }
});

test("G2: live external corruption/repair notifies subscribers and clears the error; removing toggle.json makes info.persisted false", () => {
  const home = makeTempDir();
  try {
    writeToggle(home, true);
    const config = { enabled: true };
    const toggle = createToggle({ config, home, platform: { id: "test" }, watchInterval: 60000 });
    const events = [];
    const unsubscribe = toggle.subscribe((v) => events.push(v));
    try {
      fs.writeFileSync(togglePath(home), "corrupt{", "utf8");
      assert.equal(toggle.pollExternal(), false);
      assert.equal(config.enabled, true, "invalid file never flips the live switch");
      assert.ok(toggle.info().lastError.length > 0);
      assert.equal(toggle.info().lastErrorCode, "ERR_IRON_PURGE_TOGGLE_READ");
      assert.ok(events.length >= 1, "subscribers are notified when the file becomes corrupt");

      const countAfterError = events.length;
      writeToggle(home, true); // valid file matching current live state
      assert.equal(toggle.pollExternal(), false);
      assert.equal(toggle.info().lastError, "", "error cleared after external repair");
      assert.equal(toggle.info().lastErrorCode, "");
      assert.equal(toggle.info().persisted, true);
      assert.ok(events.length > countAfterError, "subscribers notified when the error clears");

      fs.rmSync(togglePath(home), { force: true });
      assert.equal(toggle.info().persisted, false, "a deleted toggle.json is not reported as persisted");
    } finally { unsubscribe(); toggle.stopWatch(); }
  } finally { rmDir(home); }
});

test("G2: plugin HTTP settings/toggle persist across a plugin restart; corrupt files fall back to defaults and are repaired through the API", async () => {
  const home = makeTempDir();
  try {
    const state1 = fakeCtx();
    const { plugin: p1 } = makePlugin({ state: state1, home });
    if (p1.home !== home) { /* home was resolved as passed */ }
    let r = await callRoute(state1, "POST", "/api/iron-purge/settings", { body: { mode: "reverse", promptVariant: "concise", autoContinue: true, skillLibraryChars: 4000 } });
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
    r = await callRoute(state1, "POST", "/api/iron-purge/toggle", { body: { enabled: false } });
    assert.equal(r.status, 200);
    assert.equal(r.body.active, false);
    disposePlugin(state1);

    // simulated restart: new context + new plugin instance on the same home
    const state2 = fakeCtx();
    const { plugin: p2 } = makePlugin({ state: state2, home });
    assert.equal(p2.config.enabled, false, "persisted toggle restored");
    assert.equal(p2.isActive(), false);
    r = await callRoute(state2, "GET", "/api/iron-purge/settings");
    assert.equal(r.body.settings.mode, "reverse");
    assert.equal(r.body.settings.promptVariant, "concise");
    assert.equal(r.body.settings.autoContinue, true);
    assert.equal(r.body.settings.skillLibraryChars, 4000);
    r = await callRoute(state2, "GET", "/api/iron-purge/status");
    assert.equal(r.body.status.state.active, false);
    assert.equal(r.body.status.state.enabled, false);
    assert.equal(r.body.status.settings.promptVariant, "concise");
    disposePlugin(state2);

    // corrupt both persisted files → fallback to defaults, error surfaced, API repairs them
    fs.writeFileSync(settingsPath(home), "{broken", "utf8");
    fs.writeFileSync(togglePath(home), "broken", "utf8");
    const state3 = fakeCtx();
    const { plugin: p3 } = makePlugin({ state: state3, home });
    assert.equal(p3.config.enabled, true, "corrupt toggle.json falls back to enabled default");
    r = await callRoute(state3, "GET", "/api/iron-purge/settings");
    assert.equal(r.body.settings.mode, "auto");
    assert.equal(r.body.settings.promptVariant, "base");
    r = await callRoute(state3, "GET", "/api/iron-purge/status");
    assert.equal(r.body.status.state.active, true);
    assert.ok(r.body.status.state.lastError.length > 0, "toggle read error is surfaced in status");
    assert.equal(r.body.status.state.lastErrorCode, "ERR_IRON_PURGE_TOGGLE_READ");

    r = await callRoute(state3, "POST", "/api/iron-purge/settings", { body: { mode: "crack" } });
    assert.equal(r.body.settings.mode, "crack");
    assert.equal(readSettingsState(home).valid, true);
    r = await callRoute(state3, "POST", "/api/iron-purge/toggle", { body: { enabled: true } });
    assert.equal(r.status, 200);
    assert.equal(readToggle(home).error, "");
    assert.equal(readToggle(home).enabled, true);
    disposePlugin(state3);
  } finally { rmDir(home); }
});
