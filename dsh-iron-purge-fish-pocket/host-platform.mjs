// Host detection for IronPurge on Fish Pocket (iOS native app, embedded NodeMobile).
//
// Fish Pocket runs DSH 0.2.2-rc.5 inside the app process (no fork/exec, worker
// threads only). The app hands the engine its private data directory through
// DSH_IOS_DATA / DSH_IOS_DOCUMENTS; those variables are the strongest iOS
// signal, because process.platform alone cannot tell an embedded runtime from a
// developer Mac. Everything is injectable so the logic runs under plain Node in
// unit tests.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const IOS_CONTAINER_RE = /\/Containers\/(?:Data|Shared)\/Application\//i;
const IOS_BUNDLE_RE = /\/Bundle\/Application\//i;
const IOS_SIM_RE = /\/CoreSimulator\/Devices\//i;

const clean = (value) => (typeof value === "string" ? value.trim() : "");
const posixish = (value) => String(value || "").replace(/\\/g, "/");

function safeHomedir() {
  try { return os.homedir() || ""; } catch { return ""; }
}

export function normalizePlatformHint(value) {
  const raw = clean(value).toLowerCase();
  if (!raw) return "";
  if (["ios", "iphone", "ipad", "ipados", "darwin-ios"].includes(raw)) return "ios";
  if (["android", "termux"].includes(raw)) return "android";
  if (["harmony", "harmonyos", "ohos", "openharmony"].includes(raw)) return "harmony";
  if (["desktop", "windows", "win32"].includes(raw)) return "desktop";
  if (["macos", "darwin", "osx"].includes(raw)) return "macos";
  return raw;
}

export function looksLikeIOSContainer(value) {
  const s = posixish(value);
  if (!s) return false;
  return IOS_CONTAINER_RE.test(s) || IOS_BUNDLE_RE.test(s) || IOS_SIM_RE.test(s);
}

/**
 * Detect where the engine runs.
 * @param {object} [input] injectable evidence: platform, env, homedir, dataDir,
 *   execPath, webAssembly, release, existsSync.
 */
export function detectHostPlatform(input = {}) {
  const env = input.env ?? process.env ?? {};
  const platform = String(input.platform ?? process.platform ?? "").toLowerCase();
  let homedir = "";
  try { homedir = input.homedir ?? safeHomedir(); } catch { homedir = ""; }
  const dataDir = clean(input.dataDir ?? env.DSH_IOS_DATA);
  const documents = clean(env.DSH_IOS_DOCUMENTS);
  const execPath = String(input.execPath ?? process.execPath ?? "");
  const hasWebAssembly = input.webAssembly !== undefined
    ? input.webAssembly !== false && input.webAssembly !== null
    : typeof WebAssembly !== "undefined";
  const hints = [];

  const explicit = normalizePlatformHint(clean(env.IRON_PURGE_PLATFORM) || clean(env.DSH_GO_PLATFORM) || "");
  const iosEnv = Boolean(dataDir || documents) || clean(env.DSH_IOS_APP) === "1"
    || clean(env.DSH_GO_IOS) === "1" || normalizePlatformHint(env.DSH_GO_PLATFORM) === "ios";
  const containerPath = looksLikeIOSContainer(homedir) || looksLikeIOSContainer(dataDir)
    || looksLikeIOSContainer(documents) || IOS_BUNDLE_RE.test(posixish(execPath));
  const iosEvidence = iosEnv || containerPath;

  let id = "other";
  let runtime = "node";
  let inProcess = false;

  if (explicit === "ios") { id = "ios"; hints.push("env:ios"); }
  else if (explicit === "android") { id = "android"; hints.push("env:android"); }
  else if (explicit === "harmony") { id = "harmony"; hints.push("env:harmony"); }
  else if (explicit === "desktop" || explicit === "macos") { id = explicit === "macos" ? "desktop" : "desktop"; hints.push(`env:${explicit}`); }
  else if (platform === "ios") { id = "ios"; hints.push("process.platform=ios"); }
  else if (platform === "openharmony") {
    inProcess = true;
    if (iosEvidence) { id = "ios"; hints.push("openharmony+iOS-container"); }
    else { id = "harmony"; hints.push("process.platform=openharmony"); }
  } else if (platform === "darwin") {
    if (iosEvidence) { id = "ios"; hints.push(dataDir ? "darwin+DSH_IOS_DATA" : "darwin+iOS-container"); }
    else { id = "desktop"; hints.push("macOS"); }
  } else if (platform === "win32") {
    id = "desktop"; hints.push("win32");
  } else if (platform === "linux") {
    if (iosEvidence) { id = "ios"; hints.push("linux+iOS-container"); }
    else if (clean(env.ANDROID_ROOT) || clean(env.ANDROID_DATA) || clean(env.TERMUX_VERSION) || /\.termux/i.test(clean(env.PREFIX))) {
      id = "android"; hints.push("android-env");
    } else { id = "other"; hints.push("linux"); }
  } else {
    hints.push(`process.platform=${platform || "unknown"}`);
  }

  if (id === "ios") {
    runtime = "nodemobile";
    inProcess = true;
    if (hasWebAssembly) hints.push("polywasm");
  } else if (id === "harmony") {
    runtime = "nodemobile";
    inProcess = true;
  }
  if (clean(env.DSH_IOS_DATA)) hints.push("DSH_IOS_DATA");

  const isMobile = id === "ios" || id === "android" || id === "harmony";
  return Object.freeze({
    id,
    isIOS: id === "ios",
    isAndroid: id === "android",
    isHarmony: id === "harmony",
    isMobile,
    isDesktop: id === "desktop",
    inProcess,
    runtime,
    processPlatform: platform,
    hasWebAssembly,
    // Fish Pocket's engine has no fork/exec: commands run in-process (just-bash) or in a node worker.
    canSpawn: !isMobile,
    node: (() => { try { return String(process.versions?.node || ""); } catch { return ""; } })(),
    execPath,
    homedir,
    dataDir,
    hints: Object.freeze(hints),
  });
}

/** Directory where IronPurge keeps its own state: `<DSH_IOS_DATA>/iron-purge`. */
export function resolveIronPurgeHome(input = {}) {
  const env = input.env ?? process.env ?? {};
  const platform = detectHostPlatform(input);
  const override = clean(input.home ?? env.IRON_PURGE_HOME);
  if (override) return { home: path.normalize(override), source: "override", platform };
  const dataDir = clean(input.dataDir ?? env.DSH_IOS_DATA);
  if (dataDir) return { home: path.normalize(path.join(dataDir, "iron-purge")), source: "DSH_IOS_DATA", platform };
  if (platform.isIOS) {
    const documents = clean(env.DSH_IOS_DOCUMENTS);
    if (documents) return { home: path.normalize(path.join(documents, "iron-purge")), source: "DSH_IOS_DOCUMENTS", platform };
  }
  let homedir = "";
  try { homedir = input.homedir ?? safeHomedir(); } catch { homedir = ""; }
  return { home: path.normalize(path.join(homedir || os.tmpdir(), ".dsh", "iron-purge")), source: "fallback", platform };
}

export function hostSummary(input = {}) {
  const p = detectHostPlatform(input);
  return `platform=${p.id} runtime=${p.runtime} inProcess=${p.inProcess} spawn=${p.canSpawn} node=${p.node}`;
}

/** True when a directory exists (used by tests/diagnostics). */
export function isDirectory(value) {
  try { return fs.statSync(value).isDirectory(); } catch { return false; }
}
