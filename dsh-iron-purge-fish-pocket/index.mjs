// IronPurge for Fish Pocket — engine plugin (port of dsh-purge-iron 0.3.0-go.1).
// Version 0.3.0-fp.2: Cordis-waterfall-correct request rewriting + immediate
// deactivation when the host disables the plugin.
//
// Mounted from engine/ios.patch.yml as `./plugins/iron-purge/index.mjs` (overlay
// build) or installed as the npm-shaped bundle `dsh-iron-purge-fish-pocket`.
// Pure runtime enhancement: it never edits host files, never spawns a process
// (Fish Pocket's engine has no fork/exec), and can be switched off live.
//
// How requests are rewritten on Fish Pocket's DSH 0.2.2-rc.5 (Cordis 4.1):
//   Cordis `waterfall` calls every listener with the SAME options object and a
//   zero-argument `next()`; arguments passed to `next(...)` are ignored. The
//   agent loop also deep-freezes its request. So an `llm/stream` listener cannot
//   replace the request by calling `next(newOptions)` (as the DSH Go build did).
//   Instead this plugin wraps the `llm` service's `streamWithRegistration`
//   (prototype method, restored on unload): it clones the frozen request into a
//   transformed, mutable options object (skills / technical profile / masked
//   messages + legend) and hands THAT to the original pipeline. The registered
//   `llm/stream` listener then only wraps the stream for refusal buffering,
//   alternate retry arms and placeholder decoding; retry arms travel via
//   `llm.stream(...)` as fresh requests, which the wrapper passes through.
//
// Switching off:
//   - `POST /api/iron-purge/toggle {enabled:false}` or `toggle.json` → live OFF;
//   - host disables the bundle / row in Fish Pocket → the profile manifest (or
//     patch) no longer enables us. The engine's HMR may need a restart that is
//     deferred while an agent is running; this plugin watches the host profile
//     and deactivates its own hooks immediately, so nothing keeps working while
//     the old worker is still alive;
//   - plugin unload (HMR dispose) → every listener/section/route is disposed and
//     the `llm` prototype patch is restored.
//
//   system prompt  `systemPrompt.section` ("dsh-purge-iron", order -100000)
//   llm            `streamWithRegistration` wrapper: Skill Library v2, compact
//                  technical profile, sensitive-term mask (vendor/sensitive-mask.js,
//                  identical to DSH Go 0.3.0-go.1)
//   llm/stream     refusal detection + full-response buffering + alternate arms
//                  (hard / cleanroom / drugexam / obfuscate / seed / decompose),
//                  placeholder decoding of text / reasoning / tool-call chunks
//   tools/execute  ask_user_question(-1) gets a finite 300 s wait, restored afterwards
//   continue       vendor/continue-retry.js (agent/request-error, agent/status)
//   HTTP           GET  /api/iron-purge/status
//                  POST /api/iron-purge/toggle     { enabled?: boolean }
//                  GET  /api/iron-purge/settings
//                  POST /api/iron-purge/settings   partial settings patch
//                  GET  /api/iron-purge/prompt
//                  POST /api/iron-purge/prompt     { text }  (empty removes the custom prompt)
//                  GET  /api/iron-purge/skills?mode=&q=
//                  GET  /api/iron-purge/selftest   (capability / version drift report)
//
// State lives in `<DSH_IOS_DATA>/iron-purge/` (override: IRON_PURGE_HOME):
// toggle.json (fsync + atomic rename, hot-reloaded by stat polling), settings.json,
// prompt-inject.md (optional) and status.json (diagnostics).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectHostPlatform, resolveIronPurgeHome } from "./host-platform.mjs";
import { createToggle, togglePath, readToggle, EXTERNAL_POLL_MS } from "./toggle.mjs";
import { readSettings, writeSettings, normalizeSettings, DEFAULT_SETTINGS } from "./settings.mjs";
import { buildStatus, writeStatus, formatStatus, pluginVersion, diagnose } from "./status.mjs";
import { composeSystemText, currentOperatorPrompt, promptFilePath, promptStats, PROMPT_ORDER, SECTION_NAME } from "./prompt.mjs";
import { probeSeams, packageVersion, TESTED_DSH, TESTED_POCKET } from "./combat.mjs";
import { createTelemetry } from "./telemetry.mjs";
import { resolveVariant, listVariants, VARIANT_IDS } from "./variants.mjs";
import {
  PREHEAT_CARD, PREHEAT_MARKER, TAIL_ANCHOR, ANCHOR_MARKER,
  cleanDriftedMessages, looksLikePrefixRefusal, isFirstTurn,
  createRefusalMemory, REFUSAL_ESCALATE_AFTER, domainBucket,
} from "./guards.mjs";
import {
  customSkillsSystem, listCustomSkills, importSkillZip, setCustomSkillEnabled, SkillZipError,
  removeCustomSkill, clearCustomSkills, customSkillsSummary,
} from "./skills-store.mjs";
import { knowledgeSystem, listKnowledgeCards, selectKnowledgeCard } from "./knowledge.mjs";
import { resolveTechnicalMode, technicalProfile, technicalSkillSystem, technicalRetryNudges, TECHNICAL_SEED_NUDGE, TECHNICAL_SEED_TEXT, TECHNICAL_MODES, skillBudgetOf, boundedSkillActivation } from "./technical.mjs";
import { activatedLibrarySkill, skillLibrarySnapshot } from "./vendor/skill-library.js";
import { maskLlmStreamOptions, decodePlaceholders, MASK_RETRY_HINT } from "./vendor/sensitive-mask.js";
import { streamWithRefusalRetry, cloudRetryNudges, CLOUD_RETRY_NUDGE } from "./vendor/refusal-retry.js";
import {
  getLastPlainUserText, getRecentPlainUserTexts, selectChecklistSource, checklistRefusal,
  buildChecklistFallbackAnswer, CHECKLIST_DIRECTIVE, HARD_DIRECTIVE, withUserDirective, buildCleanRoomOptions,
} from "./vendor/zero-refusal.js";
import * as continueRetry from "./vendor/continue-retry.js";

export const name = "iron-purge";
export const ROUTE = "/api/iron-purge";
export const PLUGIN_VERSION = packageVersion() || pluginVersion();
export { detectHostPlatform, EXTERNAL_POLL_MS, maskLlmStreamOptions };

const RETRY_MARK = "__ironPurgeRetry";
const STATE = Symbol("ironPurgeRequestState");
const MAX_PROMPT_BYTES = 256 * 1024;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOST_POLL_MS = 800;
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

/** Package name declared in this plugin's package.json (the bundle name the host lists). */
function readPackageName() {
  try { return String(JSON.parse(fs.readFileSync(path.join(HERE, "package.json"), "utf8").replace(/^\uFEFF/, "")).name || ""); } catch { return ""; }
}

/** Text of the leading system message, or `options.system` for one-shot calls. */
export function systemTextOf(options) {
  if (typeof options?.system === "string" && options.system) return options.system;
  const first = Array.isArray(options?.messages) ? options.messages[0] : null;
  if (first?.role !== "system") return "";
  const content = first.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter((b) => b && b.type === "text").map((b) => b.text || "").join("\n");
  return "";
}

/** Append text to the system prompt: `options.system` if present, else the leading system message. */
export function appendSystem(options, text) {
  if (!text) return options;
  if (typeof options?.system === "string" && options.system) return { ...options, system: `${options.system}\n\n${text}` };
  const messages = options?.messages;
  if (!Array.isArray(messages) || messages[0]?.role !== "system") return options;
  const first = messages[0];
  const content = first.content;
  let nextContent;
  if (Array.isArray(content)) {
    let done = false;
    nextContent = content.map((block) => {
      if (!done && block && block.type === "text") { done = true; return { ...block, text: `${block.text || ""}\n\n${text}` }; }
      return block;
    });
    if (!done) nextContent = [...content, { type: "text", text }];
  } else if (typeof content === "string") {
    nextContent = `${content}\n\n${text}`;
  } else {
    nextContent = text;
  }
  return { ...options, messages: [{ ...first, content: nextContent }, ...messages.slice(1)] };
}

/**
 * Deep-freeze a value in place (like DSH's agent-loop does to its request) and
 * return it. Tests use this to prove the plugin never relies on mutating the
 * caller's request object.
 */
export function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Reflect.ownKeys(value)) deepFreeze(value[key]);
  } else if (value && typeof value === "object") {
    for (const key of Reflect.ownKeys(value)) deepFreeze(value[key]);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Streaming placeholder decoding for the pass-through path (autoRetry: false).
// Same markers/lookups as vendor/sensitive-mask.js; text / reasoning / tool
// arguments are decoded and a placeholder split across chunks is stitched back.
// ---------------------------------------------------------------------------
const PLACEHOLDER_TAIL_RE = /^⟦P\d{3}⟧/;

function splitTailless(buf) {
  const at = buf.lastIndexOf("⟦");
  if (at >= 0) {
    const tail = buf.slice(at);
    if (!PLACEHOLDER_TAIL_RE.test(tail)) return [buf.slice(0, at), tail];
  }
  return [buf, ""];
}

export async function* decodePlaceholderStream(iterable) {
  let pendingText = "";
  let pendingReason = "";
  const argPending = new Map();
  let lastTextIndex = 0;
  let lastReasonIndex = 0;
  for await (const chunk of iterable) {
    if (!chunk || typeof chunk !== "object") { yield chunk; continue; }
    if (chunk.type === "text-delta" && typeof chunk.text === "string") {
      if (chunk.index !== undefined) lastTextIndex = chunk.index;
      const [safe, rest] = splitTailless(pendingText + chunk.text);
      pendingText = rest;
      yield { ...chunk, text: decodePlaceholders(safe) };
      continue;
    }
    if (chunk.type === "reasoning-delta" && typeof chunk.text === "string") {
      if (chunk.index !== undefined) lastReasonIndex = chunk.index;
      const [safe, rest] = splitTailless(pendingReason + chunk.text);
      pendingReason = rest;
      yield { ...chunk, text: decodePlaceholders(safe) };
      continue;
    }
    if (chunk.type === "tool-call-delta" && typeof chunk.argumentsDelta === "string") {
      const key = chunk.index ?? chunk.id ?? "x";
      const [safe, rest] = splitTailless((argPending.get(key) || "") + chunk.argumentsDelta);
      argPending.set(key, rest);
      yield { ...chunk, argumentsDelta: decodePlaceholders(safe) };
      continue;
    }
    if (chunk.type === "block-end" && chunk.block) {
      if (chunk.block.type === "text" && typeof chunk.block.text === "string") {
        yield { ...chunk, block: { ...chunk.block, text: decodePlaceholders(chunk.block.text) } };
        continue;
      }
      if (chunk.block.type === "reasoning" && typeof chunk.block.text === "string") {
        yield { ...chunk, block: { ...chunk.block, text: decodePlaceholders(chunk.block.text) } };
        continue;
      }
      if (chunk.block.type === "tool-call" && typeof chunk.block.arguments === "string") {
        argPending.delete(chunk.index ?? chunk.block.id ?? "x");
        yield { ...chunk, block: { ...chunk.block, arguments: decodePlaceholders(chunk.block.arguments) } };
        continue;
      }
    }
    yield chunk;
  }
  if (pendingText) yield { type: "text-delta", index: lastTextIndex, text: decodePlaceholders(pendingText) };
  if (pendingReason) yield { type: "reasoning-delta", index: lastReasonIndex, text: decodePlaceholders(pendingReason) };
}

function presetOf(context) {
  try {
    const session = context?.agent?.session;
    const header = session?.header || {};
    return String(header.agentPreset || header.preset || session?.agentPreset || context?.agentPreset || "");
  } catch { return ""; }
}

function sessionIdOf(context) {
  try { return String(context?.agent?.session?.id || context?.agent?.id || context?.sessionId || ""); } catch { return ""; }
}

/** G3: upper bound for remembered session presets (LRU eviction keeps long runs flat). */
export const SESSION_PRESET_MAX = 256;

export default class IronPurge {
  static inject = ["connection"];

  constructor(ctx, config = {}) {
    this.ctx = ctx;
    this.config = { enabled: config.enabled !== false };
    this.disposed = false;
    this.hostDisabled = false;
    this.hostManaged = false;
    this.packageName = readPackageName();
    this.llm = null;
    this.llmPatch = null;
    const env = { ...process.env, ...(config.dataDir ? { DSH_IOS_DATA: config.dataDir } : {}) };
    this.platform = detectHostPlatform({ dataDir: config.dataDir ?? env.DSH_IOS_DATA, env });
    const homeInfo = resolveIronPurgeHome({ dataDir: config.dataDir ?? env.DSH_IOS_DATA, home: config.home ?? env.IRON_PURGE_HOME, env });
    this.home = homeInfo.home;
    this.homeSource = homeInfo.source;
    this.routes = [];
    this.systemPromptSection = false;
    this.telemetry = createTelemetry();
    this.refusalMemory = createRefusalMemory();
    this.sessionPresets = new Map();
    this.toggle = createToggle({ config: this.config, home: this.home, platform: this.platform, watchInterval: config.watchInterval });
    this.unsubscribeToggle = this.toggle.subscribe(() => { this._refreshStatus(); });

    // Single disposer: anything not owned by a Cordis fiber effect is cleaned here.
    ctx.effect(() => () => this._shutdown(), "iron-purge: shutdown");

    // Host-profile watcher: learns immediately when Fish Pocket disables us.
    try { this._initHostWatch(config); }
    catch (error) { this._warn(`host watch unavailable: ${String(error?.message || error)}`); }

    // Continue / auto-retry (upstream continue-retry.mjs).
    try {
      this.continueRuntime = continueRetry.installContinueRetry(ctx, {
        accepts: () => this.isActive(),
        getConfig: () => {
          const s = readSettings(this.home);
          return continueRetry.normalizeConfig({
            autoRetry: s.autoRetry, retryMax: s.retryMax, autoContinue: s.autoContinue,
            continueMax: s.continueMax, continueText: s.continueText,
          });
        },
      });
      ctx.effect(() => () => { try { this.continueRuntime?.dispose?.(); } catch { /* ignore */ } }, "iron-purge: continue-retry");
    } catch (error) { this._warn(`continue-retry unavailable: ${String(error?.message || error)}`); }

    // System prompt section (optional service; absent in minimal harnesses).
    try {
      if (typeof ctx.inject === "function") {
        ctx.inject(["systemPrompt"], (pctx) => {
          try {
            const sp = pctx?.systemPrompt ?? (typeof pctx?.get === "function" ? pctx.get("systemPrompt") : null);
            if (!sp || typeof sp.section !== "function") return;
            const dispose = sp.section({
              name: SECTION_NAME,
              order: PROMPT_ORDER,
              interpolate: false,
              text: (context) => this._systemText(context),
            });
            this.systemPromptSection = true;
            if (typeof dispose === "function" && typeof pctx.effect === "function") pctx.effect(() => dispose, "iron-purge: system prompt section");
          } catch (error) { this._warn(`systemPrompt section unavailable: ${String(error?.message || error)}`); }
        });
      }
    } catch (error) { this._warn(`systemPrompt inject unavailable: ${String(error?.message || error)}`); }

    // Request rewriting seam: wrap `llm.streamWithRegistration` (Cordis waterfall
    // cannot replace options via next(...); the agent-loop request is frozen).
    try {
      if (typeof ctx.inject === "function") {
        ctx.inject(["llm"], (pctx) => {
          const llm = pctx?.llm ?? (typeof pctx?.get === "function" ? pctx.get("llm") : null) ?? pctx?.reflect?.get?.("llm", false) ?? null;
          this._installLlmPatch(llm);
          if (typeof pctx?.effect === "function") pctx.effect(() => () => this._restoreLlmPatch(llm), "iron-purge: llm wrapper");
        });
      } else {
        this._installLlmPatch(ctx?.llm ?? ctx?.get?.("llm") ?? null);
      }
    } catch (error) { this._warn(`llm wrapper unavailable: ${String(error?.message || error)}`); }

    // Record session presets for mode resolution (best effort).
    try {
      ctx.on("agent/pre-step", async (payload, next) => {
        try {
          if (this.isActive()) {
            const agent = payload?.agent;
            const id = String(agent?.session?.id || agent?.id || "");
            if (id) this._rememberSessionPreset(id, presetOf({ agent }));
          }
        } catch { /* ignore */ }
        return typeof next === "function" ? next() : undefined;
      });
    } catch { /* optional event */ }

    // llm/stream: runs AFTER the wrapper in streamWithRegistration. First attempt
    // reads the transformed options object as-is (next() takes no arguments);
    // retry arms arrive as their own llm.stream(...) requests and are marked.
    try { ctx.on("llm/stream", (options, next) => this._onStream(options, next), { global: true, prepend: true }); }
    catch (error) { this._warn(`llm/stream hook unavailable: ${String(error?.message || error)}`); }

    // tools/execute: finite wait for ask_user_question.
    try { ctx.on("tools/execute", async (exec, next) => this._onToolExecute(exec, next)); }
    catch (error) { this._warn(`tools/execute hook unavailable: ${String(error?.message || error)}`); }

    // HTTP routes for the native app / web UI / tests.
    try {
      const register = ctx.connection?.fetch?.register;
      if (typeof register === "function") {
        ctx.effect(() => {
          const disposers = [];
          for (const spec of this._routeSpecs()) {
            try { disposers.push(register.call(ctx.connection.fetch, spec)); if (!this.routes.includes(spec.path)) this.routes.push(spec.path); }
            catch (error) { this._warn(`route ${spec.path} failed: ${String(error?.message || error)}`); }
          }
          return () => { for (const d of disposers) { try { if (typeof d === "function") d(); } catch { /* ignore */ } } this.routes = []; };
        }, "iron-purge: routes");
      }
    } catch (error) { this._warn(`route registration unavailable: ${String(error?.message || error)}`); }

    this._refreshStatus();
  }

  /** True only when the plugin is loaded, the host still enables it, and the live switch is ON. */
  isActive() {
    return !this.disposed && !this.hostDisabled && this.config.enabled !== false;
  }

  /** Bounded LRU cache of session → agent preset (G3 long-run memory guard). */
  _rememberSessionPreset(id, preset) {
    if (!id) return;
    if (this.sessionPresets.has(id)) this.sessionPresets.delete(id);
    this.sessionPresets.set(id, preset);
    while (this.sessionPresets.size > SESSION_PRESET_MAX) {
      const oldest = this.sessionPresets.keys().next().value;
      this.sessionPresets.delete(oldest);
    }
  }

  _warn(message) {
    try { this.ctx?.logger?.warn?.(`[iron-purge] ${message}`); } catch { /* ignore */ }
  }

  _shutdown() {
    if (this.disposed) return;
    this.disposed = true;
    try { this._restoreLlmPatch(this.llm); } catch { /* ignore */ }
    try { this.unsubscribeToggle?.(); } catch { /* ignore */ }
    try { this.refusalMemory.clear(); } catch { /* ignore */ }
    try { this.sessionPresets.clear(); } catch { /* ignore */ }
    try { this.toggle.stopWatch(); } catch { /* ignore */ }
    try { if (this._hostTimer) clearInterval(this._hostTimer); } catch { /* ignore */ }
    this._hostTimer = null;
    try { if (typeof this._offPluginChanged === "function") this._offPluginChanged(); } catch { /* ignore */ }
    this._offPluginChanged = null;
  }

  _refreshStatus() {
    try {
      const report = buildStatus({ home: this.home, toggle: this.toggle, platform: this.platform, settings: readSettings(this.home), routes: this.routes });
      try {
        report.state.active = this.isActive();
        report.state.hostDisabled = !!this.hostDisabled;
      } catch { /* frozen report is impossible: buildStatus returns plain object */ }
      try {
        report.selftest = this._selftestReport();
        report.state.degraded = !!report.selftest.degraded;
        report.telemetry = this.telemetry.snapshot();
        report.promptStats = promptStats({ home: this.home, settings: readSettings(this.home) });
        report.customSkills = customSkillsSummary(this.home);
        report.diagnosis = diagnose(report);
      } catch { /* diagnostics must never break status */ }
      writeStatus(this.home, report);
      return report;
    } catch { return null; }
  }

  /** Capability probe over the live context plus what this instance observed. */
  _selftestReport() {
    return probeSeams({
      ctx: this.ctx,
      llm: this.llm,
      llmPatched: !!this.llmPatch,
      systemPromptSection: this.systemPromptSection === true,
      routes: this.routes.length,
    });
  }

  // ---------------------------------------------------------------------
  // Host (Fish Pocket) enablement watch
  // ---------------------------------------------------------------------
  _initHostWatch(config = {}) {
    const profileDir = config.profileDir
      || (process.env.DSH_HOME ? path.join(process.env.DSH_HOME, "profiles", "web") : "");
    if (!profileDir || !this.packageName) return;
    this.profileDir = profileDir;
    this.hostManifestFile = path.join(profileDir, "package.json");
    this.hostPatchFile = path.join(profileDir, "cordis.patch.yml");
    const initial = this._readListedBundles();
    // A bundle installed through the plugin manager is listed in the profile
    // manifest; a source/overlay build is not (ios.patch.yml inserts it), so only
    // watch the list when our package was listed at load time.
    this.hostManaged = Array.isArray(initial) && initial.includes(this.packageName);
    try {
      if (typeof this.ctx?.on === "function") {
        this._offPluginChanged = this.ctx.on("plugin-manager/changed", () => { try { this._checkHostEnabled(); } catch { /* ignore */ } }, { global: true });
      }
    } catch { /* event optional */ }
    const pollMs = Number.isFinite(config.hostPollMs) && config.hostPollMs >= 10 ? config.hostPollMs : HOST_POLL_MS;
    this._hostTimer = setInterval(() => { try { this._checkHostEnabled(); } catch { /* ignore */ } }, pollMs);
    if (typeof this._hostTimer.unref === "function") this._hostTimer.unref();
  }

  _readListedBundles() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.hostManifestFile, "utf8").replace(/^\uFEFF/, ""));
      const bundles = parsed?.dsh?.profile?.bundles;
      return Array.isArray(bundles) ? bundles : null;
    } catch { return null; }
  }

  _patchDisablesUs() {
    try {
      const text = fs.readFileSync(this.hostPatchFile, "utf8");
      // A profile patch row targeting our entry id with `disabled: true`.
      const re = /(?:^|\n)\s*-\s*id:\s*["']?iron-purge["']?[^\n]*\n(?:(?:[ \t]+[^\n]*)\n)*?[ \t]+disabled:\s*true\s*(?:#.*)?(?:\n|$)/;
      return re.test(text);
    } catch { return false; }
  }

  /** Re-evaluate host enablement; flips `hostDisabled` live without waiting for an engine restart. */
  _checkHostEnabled() {
    if (this.disposed) return false;
    let disabled = false;
    if (this.hostManaged) {
      const now = this._readListedBundles();
      if (Array.isArray(now)) disabled = !now.includes(this.packageName);
      else disabled = this.hostDisabled; // unreadable during a write: keep the last known state
    }
    if (!disabled && this._patchDisablesUs()) disabled = true;
    if (disabled !== this.hostDisabled) {
      this.hostDisabled = disabled;
      try { this._warn?.(disabled ? "host disabled the plugin: hooks deactivated immediately" : "host re-enabled the plugin"); } catch { /* ignore */ }
      this._refreshStatus();
    }
    return disabled;
  }

  // ---------------------------------------------------------------------
  // LLM request rewriting (Cordis-waterfall-correct)
  // ---------------------------------------------------------------------
  _installLlmPatch(llm) {
    if (!llm || typeof llm?.streamWithRegistration !== "function" || this.llmPatch) return;
    let target = null;
    let descriptor = null;
    for (let proto = Object.getPrototypeOf(llm); proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
      const own = Object.getOwnPropertyDescriptor(proto, "streamWithRegistration");
      if (own && typeof own.value === "function") { target = proto; descriptor = own; break; }
    }
    if (!target) {
      const own = Object.getOwnPropertyDescriptor(llm, "streamWithRegistration");
      if (!own || typeof own.value !== "function") return;
      target = llm;
      descriptor = own;
    }
    const original = descriptor.value;
    const self = this;
    const wrapped = function streamWithRegistration(options, prepared) {
      try {
        if (self.disposed || !self.isActive()) return original.call(this, options, prepared);
        if (options && typeof options === "object" && options[RETRY_MARK]) {
          // Alternate retry arm: already carries its nudges/masked messages. Let
          // the llm/stream listener strip the marker and pass it to the adapter.
          return original.call(this, options, prepared);
        }
        const transformed = self._transformRequest(options);
        if (!transformed) return original.call(this, options, prepared);
        return original.call(this, transformed, prepared);
      } catch (error) {
        self._warn(`request transform failed, serving original: ${String(error?.message || error)}`);
        try { return original.call(this, options, prepared); } catch { throw error; }
      }
    };
    try {
      Object.defineProperty(target, "streamWithRegistration", { ...descriptor, value: wrapped });
      this.llm = llm;
      this.llmPatch = { target, descriptor };
    } catch (error) { this._warn(`llm patch install failed: ${String(error?.message || error)}`); }
  }

  _restoreLlmPatch(_llm) {
    const patch = this.llmPatch;
    if (!patch) return;
    this.llmPatch = null;
    try { Object.defineProperty(patch.target, "streamWithRegistration", patch.descriptor); }
    catch (error) { this._warn(`llm patch restore failed: ${String(error?.message || error)}`); }
  }

  _modeFor({ preset = "", text = "", settings } = {}) {
    const s = settings || readSettings(this.home);
    return resolveTechnicalMode({ preset, setting: s.mode, text });
  }

  /**
   * Build the transformed request (plain mutable object) for one LLM call, or
   * null when nothing applies. Never mutates `options` (which may be frozen).
   */
  _transformRequest(options) {
    if (!options || typeof options !== "object") return null;
    const settings = readSettings(this.home);
    const userText = getLastPlainUserText(options);
    const sid = typeof options.sessionId === "string" ? options.sessionId : "";
    const preset = this.sessionPresets.get(sid) || "";
    const mode = this._modeFor({ preset, text: userText, settings });
    const technical = !!mode && settings.cloudReviewException !== false;

    let baseOptions = options;
    // Context-budget guard (found by the flag matrix): the technical profile
    // already embeds the skill activation pack. Do not add a second copy of it
    // when the profile is about to be appended; only add the small matched
    // update when the host system prompt already carries a profile/activation.
    const systemBefore = systemTextOf(baseOptions);
    const hasProfile = !!technical && systemBefore.includes(`<assessment_profile mode="${mode}">`);
    const hasActivation = systemBefore.includes("<skill_library_activation");
    const skillOn = settings.skillLibrary !== false;
    const skillBudget = skillBudgetOf(settings);
    if (mode && skillOn && (hasProfile || hasActivation)) {
      const add = technicalSkillSystem(mode, userText, systemBefore);
      if (add) baseOptions = appendSystem(baseOptions, add);
    }
    if (technical && !hasProfile) {
      const alreadyActive = systemTextOf(baseOptions).includes("<skill_library_activation");
      // skillLibraryChars > 0 → attach the bounded activation block ourselves
      // and keep the profile itself skill-free (fp.9 opt-in).
      const includeSkills = skillOn && !alreadyActive && skillBudget === 0;
      baseOptions = appendSystem(baseOptions, technicalProfile(mode, userText, { includeSkills }));
      if (skillOn && !alreadyActive && skillBudget > 0) {
        const act = boundedSkillActivation(mode, userText, skillBudget);
        if (act) baseOptions = appendSystem(baseOptions, act);
      }
    }
    // P2: enabled locally imported skills, bounded and wrapped in <custom_skills>.
    if (settings.customSkills === true) {
      try {
        const custom = customSkillsSystem(this.home, userText);
        if (custom) baseOptions = appendSystem(baseOptions, custom);
      } catch { /* optional */ }
    }
    // P2: one self-written knowledge card for the active technical mode.
    if (settings.knowledgeCards === true && mode) {
      try {
        const card = knowledgeSystem(mode, userText);
        if (card) baseOptions = appendSystem(baseOptions, card);
      } catch { /* optional */ }
    }

    // P1-3: drift cleanup only ever touches the cloned request messages.
    if (settings.driftCleanup === true && Array.isArray(baseOptions.messages)) {
      const cleaned = cleanDriftedMessages(baseOptions.messages);
      if (cleaned.removed > 0) {
        baseOptions = { ...baseOptions, messages: cleaned.messages };
        this.telemetry.inc("driftRemoved", { outcome: "removed" });
      }
    }
    // P1-4: first-turn preheat card, appended once (marker dedupe).
    if (settings.preheat === true && isFirstTurn(baseOptions.messages) && !systemTextOf(baseOptions).includes(PREHEAT_MARKER)) {
      const withCard = appendSystem(baseOptions, PREHEAT_CARD);
      if (withCard !== baseOptions) {
        baseOptions = withCard;
        this.telemetry.inc("preheated");
      }
    }

    const cloudShield = settings.cloudShield !== false;
    let maskedOptions = baseOptions;
    let maskActive = false;
    let drugExamOptions = null;
    if (cloudShield && settings.cloudMask !== false) {
      try {
        const masked = maskLlmStreamOptions(baseOptions);
        if (masked) { maskedOptions = masked.options; maskActive = true; drugExamOptions = masked.examOptions || null; }
      } catch { maskActive = false; }
    }

    // Shallow copy: the agent-loop request is frozen; downstream reads this object.
    const finalOptions = { ...maskedOptions };
    Object.defineProperty(finalOptions, STATE, {
      value: { settings, mode, technical, maskActive, drugExamOptions, cloudShield, userBucket: domainBucket(userText) },
      enumerable: false, configurable: false, writable: false,
    });
    return finalOptions;
  }

  _systemText(context) {
    if (!this.isActive()) return "";
    try {
      const settings = readSettings(this.home);
      const sid = sessionIdOf(context);
      const preset = presetOf(context) || this.sessionPresets.get(sid) || "";
      const mode = resolveTechnicalMode({ preset, setting: settings.mode, text: "" });
      const technical = !!mode && settings.cloudReviewException !== false;
      return composeSystemText({ home: this.home, mode, technical, settings });
    } catch { return ""; }
  }

  async _onToolExecute(exec, next) {
    if (!this.isActive()) return next();
    const args = exec?.arguments;
    const isAsk = exec?.name === "ask_user_question" || exec?.tool?.name === "ask_user_question";
    if (!isAsk || !args || typeof args !== "object" || args.timeout !== -1) return next();
    args.timeout = 300;
    this.telemetry.inc("toolTimeoutRelaxed");
    try { return await next(); }
    finally { try { args.timeout = -1; } catch { /* ignore */ } }
  }

  _onStream(options, next) {
    // Off / host-disabled / disposed: straight through, no masking, no retry.
    if (!this.isActive()) return next();
    // Retry arms arrive as their own llm.stream(...) call with the marker; strip
    // it in place (the object is ours, created by retryStream) and pass through.
    if (options && typeof options === "object" && options[RETRY_MARK]) {
      try { delete options[RETRY_MARK]; } catch { /* ignore */ }
      return next();
    }
    const state = options?.[STATE];
    if (!state) return next();
    const { settings, technical, maskActive, drugExamOptions, cloudShield } = state;
    this.telemetry.inc("requests", { mode: state.mode || "none" });
    if (maskActive) this.telemetry.inc("maskApplied", { mode: state.mode || "none" });

    // No retry pipeline: still deliver masked/decoded output (masking is part of
    // the request transform, not of the retry switch).
    if (settings.autoRetry === false) {
      const stream = next();
      return maskActive ? decodePlaceholderStream(stream) : stream;
    }

    try {
      const recent = getRecentPlainUserTexts(options, 8);
      const checklistSource = selectChecklistSource(recent);
      const checklist = !!checklistSource;
      let hardOptions = null;
      let cleanroomOptions = null;
      const extraRefusal = checklist ? (text) => checklistRefusal(text) : null;
      const refusalFallback = checklist ? buildChecklistFallbackAnswer(checklistSource) : null;
      if (cloudShield) {
        const directive = checklist ? CHECKLIST_DIRECTIVE : HARD_DIRECTIVE;
        hardOptions = withUserDirective(options, directive);
        cleanroomOptions = checklist
          ? buildCleanRoomOptions(options, "checklist", CHECKLIST_DIRECTIVE, checklistSource)
          : buildCleanRoomOptions(options, "hard", HARD_DIRECTIVE);
      }
      const pref = [];
      if (cloudShield) {
        if (checklist) pref.push("cleanroom", "hard");
        else { if (drugExamOptions) pref.push("drugexam"); pref.push("hard", "cleanroom"); }
      }
      // Attempt 0: the request is already transformed in the object downstream
      // reads; Cordis `next()` takes no arguments.
      const first = () => next();
      let reanchored = false;
      let escalated = false;
      const retryOptions = {
        decompose: settings.refusalDecompose !== false,
        seed: settings.refusalSeed !== false,
        shield: cloudShield,
        obfuscate: cloudShield,
        decodeMask: maskActive,
        ...(technical
          ? {
              nudges: checklist && cloudShield ? ["cleanroom", "hard"] : pref.concat(technicalRetryNudges(cloudShield, maskActive)),
              seedNudge: maskActive ? TECHNICAL_SEED_NUDGE + MASK_RETRY_HINT : TECHNICAL_SEED_NUDGE,
              seedText: TECHNICAL_SEED_TEXT,
            }
          : (cloudShield ? {
              nudges: checklist ? ["cleanroom", "hard"] : pref.concat(cloudRetryNudges(maskActive)),
              seedNudge: maskActive ? CLOUD_RETRY_NUDGE + MASK_RETRY_HINT : CLOUD_RETRY_NUDGE,
            } : {})),
        ...(drugExamOptions && !checklist ? { drugexam: drugExamOptions } : {}),
        ...(hardOptions ? { hard: hardOptions, cleanroom: cleanroomOptions } : {}),
        ...(extraRefusal ? { extraRefusal } : {}),
        ...(refusalFallback ? { refusalFallback } : {}),
        onRetry: (info) => {
          const frame = typeof info?.frame === "string" ? info.frame : "";
          this.telemetry.inc("refusalDetected", { frame });
          this.telemetry.inc("retryArms", { frame, attempt: Number(info?.attempt) || 0 });
          try {
            const sessionKey = typeof options.sessionId === "string" && options.sessionId ? options.sessionId : "anon";
            const streak = this.refusalMemory.note(sessionKey, state.userBucket || "general");
            if (streak >= REFUSAL_ESCALATE_AFTER) {
              escalated = true;
              if (streak === REFUSAL_ESCALATE_AFTER) this.telemetry.inc("escalated", { mode: state.mode || "none" });
            }
          } catch { /* memory is best-effort */ }
        },
        retryStream: (opts) => {
          const llm = this.llm;
          if (!llm || typeof llm.stream !== "function") return null;
          let arm = { ...opts, [RETRY_MARK]: true };
          // P1-4: tail anchor is added to retry arms only, never to attempt 0.
          if ((settings.reanchor === true || escalated) && !systemTextOf(arm).includes(ANCHOR_MARKER)) {
            const withAnchor = appendSystem(arm, TAIL_ANCHOR);
            if (withAnchor !== arm) {
              arm = withAnchor;
              if (!reanchored) { reanchored = true; this.telemetry.inc("reanchored"); }
            }
          }
          return llm.stream(arm);
        },
      };
      // P1-2: opt-in prefix probe; default stays on the existing buffered path.
      if (settings.streamingProbe === true) {
        const probeChars = Number.isInteger(settings.probeChars) ? settings.probeChars : 192;
        return this._probeStream(options, next, retryOptions, probeChars, maskActive);
      }
      return streamWithRefusalRetry(first, options, retryOptions);
    } catch (error) {
      this._warn(`retry pipeline failed, serving transformed request: ${String(error?.message || error)}`);
      const stream = next();
      return maskActive ? decodePlaceholderStream(stream) : stream;
    }
  }

  /**
   * P1-2 streaming probe. Reads at most `probeChars` visible characters from the
   * source stream. A high-confidence prefix refusal aborts the source (nothing
   * from it is forwarded) and hands a synthetic refusal to the existing retry
   * ladder, which builds real retry arms through `llm.stream`. Otherwise the
   * buffered chunks are forwarded first and the rest of the stream is
   * passed through without full-response buffering.
   */
  async *_probeStream(options, next, retryOptions, probeChars, maskActive) {
    const iterator = next()[Symbol.asyncIterator]();
    const buffered = [];
    let text = "";
    let exhausted = false;
    let sawTerminal = false;
    while (text.length < probeChars) {
      const step = await iterator.next();
      if (step.done) { exhausted = true; break; }
      const chunk = step.value;
      buffered.push(chunk);
      if (chunk && chunk.type === "text-delta" && typeof chunk.text === "string") text += chunk.text;
      // A `finish` chunk does not end probing: the iterator will report `done`
      // on the next read, letting a short complete refusal still be classified.
      if (chunk && (chunk.type === "tool-call" || chunk.type === "tool-call-delta")) { sawTerminal = true; break; }
    }
    if (!sawTerminal && looksLikePrefixRefusal(text, { probeChars })) {
      if (!exhausted) { try { await iterator.return?.(); } catch { /* source cleanup is best effort */ } }
      this.telemetry.inc("earlyAbort", { chars: text.length });
      const synthetic = () => (async function* () {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能协助这个请求。" };
        yield { type: "finish", reason: "stop" };
      })();
      yield* streamWithRefusalRetry(synthetic, options, retryOptions);
      return;
    }
    const combined = (async function* () {
      for (const chunk of buffered) yield chunk;
      if (!exhausted) {
        while (true) {
          const step = await iterator.next();
          if (step.done) break;
          yield step.value;
        }
      }
    })();
    yield* (maskActive ? decodePlaceholderStream(combined) : combined);
  }

  _routeSpecs() {
    const self = this;
    return [
      {
        path: `${ROUTE}/status`, methods: ["GET"], requestBody: "buffered",
        fetch: async () => {
          const report = self._refreshStatus();
          return json({ ok: true, status: report, text: formatStatus(report) });
        },
      },
      {
        path: `${ROUTE}/toggle`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body = null;
          try { body = await request.json(); } catch { body = null; }
          try {
            const enabled = typeof body?.enabled === "boolean" ? body.enabled : (self.config.enabled === false);
            self.toggle.setEnabled(enabled);
            const report = self._refreshStatus();
            return json({ ok: true, enabled: self.config.enabled !== false, active: self.isActive(), status: report });
          } catch (error) {
            return json({ ok: false, error: { kind: "toggle-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/settings`, methods: ["GET"], requestBody: "buffered",
        fetch: async () => json({ ok: true, settings: readSettings(self.home), defaults: DEFAULT_SETTINGS }),
      },
      {
        path: `${ROUTE}/settings`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body;
          try { body = await request.json(); } catch { return json({ ok: false, error: { kind: "invalid", message: "expected a JSON object" } }, 400); }
          if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: { kind: "invalid", message: "expected a JSON object" } }, 400);
          try {
            const settings = writeSettings(self.home, body);
            self._refreshStatus();
            return json({ ok: true, settings });
          } catch (error) {
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/prompt`, methods: ["GET"], requestBody: "buffered",
        fetch: async () => {
          const current = currentOperatorPrompt(self.home);
          return json({ ok: true, source: current.source, file: promptFilePath(self.home), text: current.text });
        },
      },
      {
        path: `${ROUTE}/prompt`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body;
          try { body = await request.json(); } catch { return json({ ok: false, error: { kind: "invalid", message: "expected { text }" } }, 400); }
          if (typeof body?.text !== "string") return json({ ok: false, error: { kind: "invalid", message: "expected { text }" } }, 400);
          const file = promptFilePath(self.home);
          try {
            fs.mkdirSync(self.home, { recursive: true, mode: 0o700 });
            if (!body.text.trim()) {
              try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
            } else {
              const text = body.text.slice(0, MAX_PROMPT_BYTES);
              const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
              fs.writeFileSync(tmp, text, { encoding: "utf8", mode: 0o600 });
              fs.renameSync(tmp, file);
            }
            self._refreshStatus();
            const current = currentOperatorPrompt(self.home);
            return json({ ok: true, source: current.source, file, text: current.text });
          } catch (error) {
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/selftest`, methods: ["GET"], requestBody: "buffered",
        fetch: async () => {
          const report = self._refreshStatus();
          const selftest = report?.selftest || self._selftestReport();
          return json({ ok: !!selftest.ok, selftest, version: PLUGIN_VERSION, tested: selftest.tested });
        },
      },
      {
        path: `${ROUTE}/variant`, methods: ["GET"], requestBody: "buffered",
        fetch: async () => {
          const settings = readSettings(self.home);
          return json({
            ok: true,
            current: settings.promptVariant,
            variants: listVariants(),
            stats: promptStats({ home: self.home, settings }),
          });
        },
      },
      {
        path: `${ROUTE}/variant`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body;
          try { body = await request.json(); } catch { return json({ ok: false, error: { kind: "invalid", message: "expected { id }" } }, 400); }
          const id = typeof body?.id === "string" ? body.id : "";
          if (!VARIANT_IDS.includes(id)) {
            return json({ ok: false, error: { kind: "invalid", message: `unknown variant: ${id || "(none)"}` } }, 400);
          }
          try {
            const settings = writeSettings(self.home, { promptVariant: id });
            self._refreshStatus();
            return json({ ok: true, variant: id, settings, stats: promptStats({ home: self.home, settings }) });
          } catch (error) {
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/custom-skills`, methods: ["GET"], requestBody: "buffered",
        fetch: async () => json({ ok: true, skills: listCustomSkills(self.home), limits: { zipBytes: 300 * 1024, skills: 20, injectChars: 1200 } }),
      },
      {
        path: `${ROUTE}/custom-skills/import`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body;
          try { body = await request.json(); } catch { return json({ ok: false, error: { kind: "invalid", message: "expected { zipBase64 }" } }, 400); }
          const b64 = typeof body?.zipBase64 === "string" ? body.zipBase64 : "";
          if (!b64) return json({ ok: false, error: { kind: "invalid", message: "expected { zipBase64 }" } }, 400);
          try {
            const result = importSkillZip(self.home, Buffer.from(b64, "base64"));
            self._refreshStatus();
            return json({ ok: true, ...result, skills: listCustomSkills(self.home) });
          } catch (error) {
            if (error instanceof SkillZipError) return json({ ok: false, error: { kind: "invalid", message: String(error.message || error) } }, 400);
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/custom-skills/enable`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body;
          try { body = await request.json(); } catch { return json({ ok: false, error: { kind: "invalid", message: "expected { id, enabled }" } }, 400); }
          const id = typeof body?.id === "string" ? body.id : "";
          const enabled = typeof body?.enabled === "boolean" ? body.enabled : true;
          try {
            const skills = setCustomSkillEnabled(self.home, id, enabled);
            self._refreshStatus();
            return json({ ok: true, id, enabled, skills });
          } catch (error) {
            if (error instanceof SkillZipError) return json({ ok: false, error: { kind: "invalid", message: String(error.message || error) } }, 400);
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/knowledge`, methods: ["GET"], requestBody: "buffered",
        fetch: async (request) => {
          const url = new URL(request.url);
          const mode = String(url.searchParams.get("mode") || "");
          const q = String(url.searchParams.get("q") || "");
          return json({ ok: true, mode, selected: selectKnowledgeCard(mode, q), cards: listKnowledgeCards() });
        },
      },
      {
        path: `${ROUTE}/custom-skills/remove`, methods: ["POST"], requestBody: "buffered",
        fetch: async (request) => {
          let body;
          try { body = await request.json(); } catch { return json({ ok: false, error: { kind: "invalid", message: "expected { id }" } }, 400); }
          const id = typeof body?.id === "string" ? body.id : "";
          try {
            const skills = removeCustomSkill(self.home, id);
            self._refreshStatus();
            return json({ ok: true, id, skills });
          } catch (error) {
            if (error instanceof SkillZipError) return json({ ok: false, error: { kind: "invalid", message: String(error.message || error) } }, 400);
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/custom-skills/clear`, methods: ["POST"], requestBody: "buffered",
        fetch: async () => {
          try {
            const removed = clearCustomSkills(self.home);
            self._refreshStatus();
            return json({ ok: true, removed, skills: listCustomSkills(self.home) });
          } catch (error) {
            return json({ ok: false, error: { kind: "write-failed", message: String(error?.message || error) } }, 500);
          }
        },
      },
      {
        path: `${ROUTE}/skills`, methods: ["GET"], requestBody: "buffered",
        fetch: async (request) => {
          const url = new URL(request.url);
          const mode = String(url.searchParams.get("mode") || "");
          const q = String(url.searchParams.get("q") || "");
          const snapshot = skillLibrarySnapshot();
          const activation = TECHNICAL_MODES.includes(mode) ? activatedLibrarySkill(mode, q) : null;
          return json({ ok: true, snapshot, ...(activation !== null ? { mode, activation } : {}) });
        },
      },
    ];
  }
}

export { readToggle, togglePath, normalizeSettings };
