// G5 tests: Chinese status visualization, structured diagnosis and fault localization.
import test from "node:test";
import assert from "node:assert/strict";
import { formatStatus, diagnose, buildStatus } from "../status.mjs";
import { TESTED_POCKET, TESTED_DSH } from "../combat.mjs";
import { fakeCtx, makePlugin, disposePlugin, makeTempDir, rmDir, callRoute, readStatusFile } from "./helpers.mjs";

function healthyReport(overrides = {}) {
  return {
    schema: 1, plugin: "iron-purge", edition: "fish-pocket", version: "0.0.0-test",
    generatedAt: "2026-01-01T00:00:00.000Z",
    platform: { id: "ios", runtime: "nodemobile", inProcess: true, processPlatform: "ios", node: "24.24.0", hints: [] },
    home: "/tmp/home", toggleFile: "/tmp/home/toggle.json",
    state: { enabled: true, persisted: true, lastError: "", lastErrorCode: "", updatedAt: "", active: true, hostDisabled: false, degraded: false },
    disk: { exists: true, enabled: true, error: "" },
    settings: { mode: "auto", promptVariant: "base", skillLibraryChars:0, streamingProbe: false, autoContinue: false, customSkills: false, knowledgeCards: false },
    skills: { version: 2, total: 52, available: 52 },
    compat: { overall: "verified", matrix: { dsh: [...TESTED_DSH], pocket: [...TESTED_POCKET] } },
    surface: { control: "http", routes: Array.from({ length: 13 }, (_, i) => `/api/iron-purge/r${i}`) },
    capabilities: { canSpawn: false, hasWebAssembly: true },
    selftest: { ok: true, degraded: false, checks: Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, ok: true })), failed: [], reasons: [], tested: { dsh: [...TESTED_DSH], pocket: [...TESTED_POCKET] } },
    ...overrides,
  };
}

test("G5: formatStatus prints Chinese diagnostic sections while keeping the legacy summary lines", () => {
  const text = formatStatus(healthyReport());
  for (const needle of ["IronPurge ", "状态: 已开启（已持久化）", "技能库: 52/52 v2", "接口: ", "进程: ", "自检摘要: 通过 · 降级=false · seam 6/6", "设置摘要: 变体=base · 技能预算=0", "兼容性: 实测矩阵 DSH 0.2.2-rc.5 · Fish Pocket 1.2.6 / 1.2.7 / 1.2.8", "诊断:", "SELFTEST_OK", "SKILLS_OK", "HEALTHY"]) {
    assert.ok(text.includes(needle), `formatStatus includes ${needle}`);
  }
  assert.equal(formatStatus(null), "");
});

test("G5: diagnose locates degraded selftest, toggle corruption, skill mismatch and incomplete routes with Chinese advice", () => {
  const bad = healthyReport({
    state: { enabled: true, persisted: false, lastError: "Unexpected token in JSON", lastErrorCode: "ERR_IRON_PURGE_TOGGLE_READ", updatedAt: "", active: true, hostDisabled: false, degraded: true },
    disk: { exists: true, enabled: null, error: "Unexpected token in JSON" },
    skills: { version: 2, total: 53, available: 52 },
    selftest: { ok: false, degraded: true, checks: [{ id: "ctx.on", ok: false, critical: true }], failed: ["ctx.on"], reasons: ["ctx.on"] },
    surface: { control: "http", routes: ["/api/iron-purge/status"] },
  });
  const items = diagnose(bad);
  const codes = items.map((i) => i.code);
  for (const code of ["SELFTEST_DEGRADED", "TOGGLE_READ_FAILED", "SKILLS_MISMATCH", "ROUTES_INCOMPLETE"]) assert.ok(codes.includes(code), `diagnose includes ${code}`);
  const degraded = items.find((i) => i.code === "SELFTEST_DEGRADED");
  assert.equal(degraded.level, "error");
  assert.match(degraded.message, /自检未通过/);
  assert.match(degraded.action, /回退/);
  const toggle = items.find((i) => i.code === "TOGGLE_READ_FAILED");
  assert.equal(toggle.level, "error");
  assert.match(toggle.message, /toggle\.json 读取失败/);
  assert.match(toggle.action, /修复或删除坏文件/);
  const skills = items.find((i) => i.code === "SKILLS_MISMATCH");
  assert.equal(skills.level, "warn");
  assert.match(skills.message, /目录 53 条、可用 52 条/);
  const routes = items.find((i) => i.code === "ROUTES_INCOMPLETE");
  assert.match(routes.message, /1\/13/);
  assert.ok(!codes.includes("HEALTHY"));
  for (const item of items) {
    assert.equal(typeof item.message, "string");
    assert.match(item.message, /[\u4e00-\u9fff]/, "message is Chinese diagnostic text");
    assert.equal(typeof item.action, "string");
  }
});

test("G5: diagnose handles missing status/selftest/skills and default toggle; healthy report adds only info-level items", () => {
  assert.deepEqual(diagnose(null).map((i) => i.code), ["STATUS_MISSING"]);
  const noSel = diagnose(healthyReport({ selftest: undefined, skills: null, state: { enabled: true, persisted: false, lastError: "", lastErrorCode: "", active: true, hostDisabled: false }, disk: { exists: false }, compat: { overall: "unknown" } }));
  const codes = noSel.map((i) => i.code);
  for (const c of ["SELFTEST_MISSING", "TOGGLE_DEFAULT", "SKILLS_UNLOADED", "COMPAT_UNKNOWN"]) assert.ok(codes.includes(c), `includes ${c}`);
  assert.equal(noSel.some((i) => i.level === "error"), false);
  const okItems = diagnose(healthyReport());
  assert.ok(okItems.every((i) => i.level === "info"));
  assert.ok(okItems.some((i) => i.code === "HEALTHY"));
  const emptySkills = diagnose(healthyReport({ skills: { version: 2, total: 0, available: 0 } }));
  assert.ok(emptySkills.some((i) => i.code === "SKILLS_EMPTY"));
});

test("G5: plugin /status response carries structured diagnosis and enriched Chinese text; no false alarm on a healthy fake host", async () => {
  const home = makeTempDir();
  try {
    const state = fakeCtx();
    const { plugin } = makePlugin({ state, home });
    const res = await callRoute(state, "GET", "/api/iron-purge/status");
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    const st = res.body.status;
    assert.ok(Array.isArray(st.diagnosis), "diagnosis array present");
    const codes = st.diagnosis.map((d) => d.code);
    assert.ok(codes.includes("SELFTEST_OK"));
    assert.ok(codes.includes("SKILLS_OK"));
    assert.ok(codes.includes("COMPAT_UNKNOWN"), "host version is not exposed: honest unknown compat");
    assert.ok(st.selftest.compat && Array.isArray(st.selftest.compat.matrix.pocket));
    assert.ok(st.compat && Array.isArray(st.compat.matrix.pocket));
    assert.ok(res.body.text.includes("诊断:") && res.body.text.includes("自检摘要:") && res.body.text.includes("技能库: 52/52 v2"));
    assert.ok(res.body.text.includes("SELFTEST_OK"));
    assert.ok(res.body.text.includes("实测矩阵 DSH 0.2.2-rc.5 · Fish Pocket 1.2.6 / 1.2.7 / 1.2.8"));
    const disk = readStatusFile(home);
    assert.ok(Array.isArray(disk.diagnosis));
    assert.ok(disk.diagnosis.some((d) => d.code === "SKILLS_OK"));
    disposePlugin(state);
  } finally { rmDir(home); }
});
