// Settings, toggle and atomic-write regression tests. All I/O stays in
// os.tmpdir(); no host directory is touched.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_SETTINGS, normalizeSettings, readSettings, writeSettings, settingsPath,
} from "../settings.mjs";
import { readToggle, writeToggle, createToggle, togglePath, TOGGLE_VERSION } from "../toggle.mjs";
import { makeTempDir, rmDir } from "./helpers.mjs";

test("settings: write merges, read returns normalized values, unknown keys are not persisted", () => {
  const home = makeTempDir();
  try {
    assert.deepEqual(readSettings(home), DEFAULT_SETTINGS);
    writeSettings(home, { mode: "reverse", retryMax: 5, bogus: true });
    assert.equal(readSettings(home).mode, "reverse");
    assert.equal(readSettings(home).retryMax, 5);
    writeSettings(home, { mode: "crack" });
    assert.equal(readSettings(home).mode, "crack");
    assert.equal(readSettings(home).retryMax, 5);
    writeSettings(home, { retryMax: 99 });
    assert.equal(readSettings(home).retryMax, DEFAULT_SETTINGS.retryMax, "invalid patch value falls back to the default");
    const raw = JSON.parse(fs.readFileSync(settingsPath(home), "utf8"));
    assert.equal("bogus" in raw, false);
    assert.equal(raw.version, undefined);
    assert.equal(raw.retryMax, DEFAULT_SETTINGS.retryMax);
  } finally { rmDir(home); }
});

test("settings: corrupt JSON on disk falls back to defaults without throwing", () => {
  const home = makeTempDir();
  try {
    fs.writeFileSync(settingsPath(home), "{not json", "utf8");
    assert.deepEqual(readSettings(home), DEFAULT_SETTINGS);
    writeSettings(home, { mode: "pentest" });
    assert.equal(readSettings(home).mode, "pentest");
  } finally { rmDir(home); }
});

test("settings: 200 random patches keep the file parseable and equal to the expected state", () => {
  const home = makeTempDir();
  try {
    const modes = ["auto", "reverse", "crack", "pentest", "bad"];
    const positions = ["head", "both", "tail", "nope"];
    let expected = { ...DEFAULT_SETTINGS };
    for (let i = 0; i < 200; i += 1) {
      const patch = {};
      if (i % 2 === 0) patch.mode = modes[i % modes.length];
      if (i % 3 === 0) patch.retryMax = (i % 23) - 1;
      if (i % 5 === 0) patch.continueMax = (i % 24) - 2;
      if (i % 7 === 0) patch.cloudMask = i % 14 === 0;
      if (i % 11 === 0) patch.injectPosition = positions[i % positions.length];
      if (i % 13 === 0) patch.continueText = i % 26 === 0 ? "   " : `文本 ${i}  `;
      if (i % 17 === 0) patch.postPrompt = "p".repeat((i * 997) % 25000);
      if (i % 19 === 0) patch.unknownKey = i;
      writeSettings(home, patch);
      expected = normalizeSettings({ ...expected, ...patch });
      assert.deepEqual(readSettings(home), expected, `iteration ${i}`);
      assert.doesNotThrow(() => JSON.parse(fs.readFileSync(settingsPath(home), "utf8")));
    }
    const leftovers = fs.readdirSync(home).filter((name) => name.endsWith(".tmp"));
    assert.deepEqual(leftovers, []);
  } finally { rmDir(home); }
});

test("toggle: round trip, corrupt file, missing file", () => {
  const home = makeTempDir();
  try {
    assert.deepEqual(readToggle(home), { exists: false, enabled: null, file: togglePath(home), error: "", updatedAt: "" });
    const state = writeToggle(home, false, { platform: { id: "test", runtime: "node" } });
    assert.equal(state.enabled, false);
    assert.equal(state.version, TOGGLE_VERSION);
    const again = readToggle(home);
    assert.equal(again.exists, true);
    assert.equal(again.enabled, false);
    assert.equal(again.error, "");
    writeToggle(home, true);
    assert.equal(readToggle(home).enabled, true);
    fs.writeFileSync(togglePath(home), "{broken", "utf8");
    const broken = readToggle(home);
    assert.equal(broken.exists, true);
    assert.equal(broken.enabled, null);
    assert.ok(broken.error.length > 0);
    assert.throws(() => writeToggle(home, "yes"), TypeError);
    const leftovers = fs.readdirSync(home).filter((name) => name.endsWith(".tmp"));
    assert.deepEqual(leftovers, []);
  } finally { rmDir(home); }
});

test("createToggle: persisted value wins, external edits are adopted, invalid edits ignored", () => {
  const home = makeTempDir();
  try {
    writeToggle(home, false);
    const config = { enabled: true };
    const toggle = createToggle({ config, home, platform: { id: "test" }, watchInterval: 60000 });
    assert.equal(config.enabled, false);
    assert.equal(toggle.info().persisted, true);

    writeToggle(home, true);
    assert.equal(toggle.pollExternal(), true);
    assert.equal(config.enabled, true);

    writeToggle(home, false);
    assert.equal(toggle.pollExternal(), true);
    assert.equal(config.enabled, false);

    fs.writeFileSync(togglePath(home), "not json", "utf8");
    assert.equal(toggle.pollExternal(), false);
    assert.equal(config.enabled, false, "invalid file never flips the live switch");

    toggle.setEnabled(true);
    assert.equal(config.enabled, true);
    assert.equal(readToggle(home).enabled, true);
    toggle.stopWatch();
  } finally { rmDir(home); }
});
