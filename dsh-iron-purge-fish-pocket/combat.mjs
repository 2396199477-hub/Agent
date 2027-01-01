// Compatibility declarations and capability probing for IronPurge on Fish Pocket.
//
// Single source of truth for "which host versions this build was tested on" and
// "which runtime seams the plugin needs". Nothing here talks to the network or
// edits host files: the probe only inspects the Cordis context object that was
// handed to the plugin.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TESTED_DSH = Object.freeze(["0.2.2-rc.5"]);
// 1.2.6 added from real-device basic verification (fp.13 2026-12-31, fp.14 2027-01-01);
// 1.2.7/1.2.8 were the original declared matrix. Update only with evidence.
export const TESTED_POCKET = Object.freeze(["1.2.6", "1.2.7", "1.2.8"]);

/** Parse a dotted version prefix ("1.2.6", "1.2.7-beta.1") → [major, minor, patch] or null. */
export function parseVersion(value) {
  if (typeof value !== "string") return null;
  const m = /^\s*v?(\d+)\.(\d+)\.(\d+)/.exec(value);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Numeric comparison of two dotted versions; returns -1/0/1 or null when unparseable. */
export function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

/**
 * G4 host-version compatibility classification. `observed` may be null/unknown
 * (the host does not currently expose its own version through status); in that
 * case the result is "unknown" and callers rely on the live seam probes.
 */
export function classifyHostCompat(kind, observed, tested = kind === "dsh" ? TESTED_DSH : TESTED_POCKET) {
  const label = kind === "dsh" ? "宿主 DSH" : "Fish Pocket";
  const matrix = [...tested];
  const raw = typeof observed === "string" ? observed.trim() : "";
  if (!raw || /^(unknown|未知|n\/a|null)$/i.test(raw) || !parseVersion(raw)) {
    return {
      kind, observed: null, status: "unknown", declared: matrix,
      message: `未提供实际${label}版本，无法直接判定兼容性；以 selftest 的 6 个 seam 检查与实测矩阵（${matrix.join(" / ")}）为准。`,
    };
  }
  if (matrix.includes(raw)) {
    return { kind, observed: raw, status: "verified", declared: matrix, message: `${label} ${raw} 在实测矩阵内（${matrix.join(" / ")}）。` };
  }
  const newest = [...matrix].sort((a, b) => (compareVersions(a, b) ?? 0) - (compareVersions(b, a) ?? 0)).pop();
  const cmp = compareVersions(raw, newest);
  if (cmp === 1) {
    return { kind, observed: raw, status: "untested-newer", declared: matrix, message: `${label} ${raw} 高于已验证的最新版本 ${newest}，尚未实测；请先看 selftest 是否 6/6 通过，出现异常时保留报告并考虑回退。` };
  }
  if (cmp === -1) {
    return { kind, observed: raw, status: "untested-older", declared: matrix, message: `${label} ${raw} 低于实测矩阵（${matrix.join(" / ")}），尚未实测；建议升级宿主后再验证，若可用请以 selftest 结果为准。` };
  }
  return { kind, observed: raw, status: "untested", declared: matrix, message: `${label} ${raw} 不在实测矩阵（${matrix.join(" / ")}）内，尚未实测；以 selftest 结果为准。` };
}

/** Combined compatibility summary for status/selftest (pure; unknown observed versions are honest). */
export function describeCompatibility({ dshVersion, pocketVersion } = {}) {
  const dsh = classifyHostCompat("dsh", dshVersion, TESTED_DSH);
  const pocket = classifyHostCompat("pocket", pocketVersion, TESTED_POCKET);
  const statuses = [dsh.status, pocket.status];
  let overall = "unknown";
  if (statuses.every((s) => s === "verified")) overall = "verified";
  else if (statuses.some((s) => s.startsWith("untested"))) overall = "untested";
  else if (statuses.some((s) => s === "verified") && statuses.some((s) => s === "unknown")) overall = "partial-unknown";
  return { overall, dsh, pocket, matrix: { dsh: [...TESTED_DSH], pocket: [...TESTED_POCKET] } };
}

// Seams used by the plugin, in report order. `critical: true` means request
// rewriting cannot work without it and the plugin must advertise degraded mode.
export const SEAM_TABLE = Object.freeze([
  { id: "ctx.on", critical: true, purpose: "event bus for llm/stream, agent/pre-step and tools/execute" },
  { id: "ctx.effect", critical: true, purpose: "disposers owned by the plugin fiber" },
  { id: "ctx.inject", critical: false, purpose: "service injection for llm and systemPrompt" },
  { id: "systemPrompt.section", critical: false, purpose: "operator prompt section registration" },
  { id: "llm.streamWithRegistration", critical: true, purpose: "request rewrite seam that clones the frozen request" },
  { id: "connection.fetch.register", critical: false, purpose: "HTTP control routes under /api/iron-purge" },
]);

export const REQUIRED_SEAMS = Object.freeze(SEAM_TABLE.map((s) => s.id));

const HERE = path.dirname(fileURLToPath(import.meta.url));

function readPackageJson() {
  try {
    const raw = fs.readFileSync(path.join(HERE, "package.json"), "utf8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch { return {}; }
}

export function packageName() {
  return typeof readPackageJson().name === "string" ? readPackageJson().name : "";
}

/** Version of this plugin, read from package.json (the only copy that is bumped). */
export function packageVersion() {
  const value = readPackageJson().version;
  return typeof value === "string" ? value : "";
}

/** Whether an object exposes a callable method called `key`. */
export function hasFunction(target, key) {
  if (!target || (typeof target !== "object" && typeof target !== "function")) return false;
  try { return typeof target[key] === "function"; } catch { return false; }
}

/**
 * Pure probe over explicit evidence. Tests can call it with plain objects; the
 * plugin calls it with its live Cordis context and the state it observed while
 * installing hooks.
 *
 * @param {{ctx?: object, llm?: object|null, llmPatched?: boolean,
 *          systemPromptSection?: boolean, routes?: number}} input
 */
export function probeSeams(input = {}) {
  const ctx = input.ctx ?? null;
  const llm = input.llm ?? ctx?.llm ?? null;
  const evidence = {
    "ctx.on": hasFunction(ctx, "on"),
    "ctx.effect": hasFunction(ctx, "effect"),
    "ctx.inject": hasFunction(ctx, "inject"),
    "systemPrompt.section": input.systemPromptSection === true || hasFunction(ctx?.systemPrompt, "section"),
    "llm.streamWithRegistration": input.llmPatched === true || hasFunction(llm, "streamWithRegistration"),
    "connection.fetch.register": Number(input.routes) > 0 || hasFunction(ctx?.connection?.fetch, "register"),
  };

  const checks = SEAM_TABLE.map((seam) => ({
    id: seam.id,
    ok: evidence[seam.id] === true,
    critical: seam.critical,
    detail: seam.purpose,
  }));
  const failed = checks.filter((check) => !check.ok);
  const criticalFailed = failed.filter((check) => check.critical);

  return {
    ok: criticalFailed.length === 0,
    degraded: criticalFailed.length > 0,
    checks,
    failed: failed.map((check) => check.id),
    reasons: criticalFailed.map((check) => check.id),
    version: packageVersion(),
    tested: { dsh: [...TESTED_DSH], pocket: [...TESTED_POCKET] },
    compat: describeCompatibility({ dshVersion: input.dshVersion, pocketVersion: input.pocketVersion }),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Version drift is expected: the host updates on its own schedule. This helper
 * turns a probe into the short list of things that changed, so status and
 * selftest can report a concrete reason instead of "not working".
 */
export function describeDrift(before, after) {
  const a = new Set((Array.isArray(before?.checks) ? before.checks : []).filter((c) => c.ok).map((c) => c.id));
  const b = new Set((Array.isArray(after?.checks) ? after.checks : []).filter((c) => c.ok).map((c) => c.id));
  const lost = [...a].filter((id) => !b.has(id));
  const gained = [...b].filter((id) => !a.has(id));
  return { lost, gained };
}
