// Live on/off switch for IronPurge on Fish Pocket.
//
// State lives in `<home>/toggle.json` where `home` is `<DSH_IOS_DATA>/iron-purge`
// (or IRON_PURGE_HOME / a fallback for development). Writes are fsync'd before an
// atomic rename so an app suspension right after a tap cannot lose the choice.
// The file is also polled (`stat` only) so editing it from a terminal or the
// Files app flips the live switch within ~1.2 s without restarting the engine.
import fs from "node:fs";
import path from "node:path";

export const TOGGLE_FILE = "toggle.json";
export const TOGGLE_VERSION = 1;
export const EXTERNAL_POLL_MS = 1200;

export function togglePath(home) {
  const value = typeof home === "string" ? home.trim() : "";
  return value ? path.join(value, TOGGLE_FILE) : null;
}

export function readToggle(home) {
  const file = togglePath(home);
  if (!file) return { exists: false, enabled: null, file: null, error: "", updatedAt: "" };
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return { exists: false, enabled: null, file, error: "", updatedAt: "" };
    return { exists: true, enabled: null, file, error: String(error?.message || error), updatedAt: "" };
  }
  try {
    const parsed = JSON.parse(String(raw).replace(/^\uFEFF/, ""));
    if (!parsed || typeof parsed !== "object" || typeof parsed.enabled !== "boolean") {
      return { exists: true, enabled: null, file, error: "toggle.json 缺少布尔值 enabled", updatedAt: "" };
    }
    return { exists: true, enabled: parsed.enabled, file, updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "", error: "" };
  } catch (error) {
    return { exists: true, enabled: null, file, error: String(error?.message || error), updatedAt: "" };
  }
}

function syncDir(dir) {
  let fd = null;
  try {
    fd = fs.openSync(dir, "r");
    fs.fsyncSync(fd);
  } catch { /* unsupported filesystems */ }
  finally { if (fd !== null) { try { fs.closeSync(fd); } catch { /* ignore */ } } }
}

export function writeToggle(home, enabled, options = {}) {
  if (typeof enabled !== "boolean") throw new TypeError("enabled must be a boolean");
  const file = togglePath(home);
  if (!file) throw new Error("未找到 IronPurge 数据目录，无法保存开关状态");
  const platform = options.platform && typeof options.platform === "object" ? options.platform : {};
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const state = {
    version: TOGGLE_VERSION,
    enabled,
    updatedAt: new Date().toISOString(),
    surface: "fish-pocket",
    platform: platform.id || "unknown",
    runtime: platform.runtime || "node",
  };
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  let fd = null;
  try {
    fd = fs.openSync(tmp, "w", 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(state, null, 2)}\n`, { encoding: "utf8" });
    try { fs.fsyncSync(fd); } catch (error) {
      if (!["EINVAL", "ENOTSUP", "EBADF", "EACCES", "EPERM"].includes(error?.code)) throw error;
    }
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmp, file);
    syncDir(dir);
  } catch (error) {
    if (fd !== null) { try { fs.closeSync(fd); } catch { /* ignore */ } }
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    const wrapped = new Error(String(error?.message || error));
    wrapped.code = error?.code || "ERR_IRON_PURGE_TOGGLE_WRITE";
    wrapped.path = file;
    throw wrapped;
  }
  return state;
}

/**
 * Create the live switch bound to a mutable config object (`config.enabled`).
 * Persisted state wins over the bundle default; a missing/invalid file keeps the default.
 */
export function createToggle({ config, home, platform = {}, watchInterval } = {}) {
  if (!config || typeof config !== "object") throw new TypeError("config must be an object");
  const resolveHome = typeof home === "function" ? home : () => home;
  const interval = Number.isFinite(watchInterval) && watchInterval >= 20 ? watchInterval : EXTERNAL_POLL_MS;
  let lastError = "";
  let lastErrorCode = "";
  let persisted = false;
  let watchTimer = null;
  let lastSignature = "";
  const listeners = new Set();

  const safeHome = () => { try { return resolveHome() || ""; } catch { return ""; } };
  const read = () => {
    try { return readToggle(resolveHome() || ""); }
    catch (error) { lastError = String(error?.message || error); lastErrorCode = error?.code || ""; return { exists: false, enabled: null, file: null, error: lastError, updatedAt: "" }; }
  };

  const initial = read();
  if (typeof initial.enabled === "boolean") { config.enabled = initial.enabled; persisted = true; }
  if (initial.error) { lastError = initial.error; lastErrorCode = "ERR_IRON_PURGE_TOGGLE_READ"; }

  const signature = () => {
    const file = togglePath(safeHome());
    if (!file) return "";
    try { const st = fs.statSync(file); return `${st.mtimeMs}:${st.size}`; } catch { return ""; }
  };

  const snapshot = () => {
    const current = read();
    return {
      enabled: config.enabled !== false,
      // Only report "persisted" while a valid toggle.json is actually readable;
      // a removed/corrupt file means the live switch is running on a fallback.
      persisted: typeof current.enabled === "boolean",
      lastError,
      lastErrorCode,
      platform: platform.id || "unknown",
      runtime: platform.runtime || "node",
      file: current.file || initial.file,
      updatedAt: current.updatedAt || "",
    };
  };

  function notify() {
    const value = snapshot();
    for (const listener of [...listeners]) {
      try { listener(value); } catch (error) { console.warn("[iron-purge] 状态推送失败:", String(error?.message || error)); }
    }
  }

  function setEnabled(enabled) {
    if (typeof enabled !== "boolean") throw new TypeError("enabled must be a boolean");
    try {
      writeToggle(safeHome(), enabled, { platform });
    } catch (error) {
      lastError = String(error?.message || error);
      lastErrorCode = error?.code || "";
      notify();
      throw error;
    }
    config.enabled = enabled;
    persisted = true;
    lastError = "";
    lastErrorCode = "";
    lastSignature = signature();
    notify();
    return snapshot();
  }

  /** Adopt a valid value written externally; invalid JSON is ignored. */
  function pollExternal() {
    const current = read();
    if (current.error) {
      const changed = lastError !== current.error || lastErrorCode !== "ERR_IRON_PURGE_TOGGLE_READ";
      lastError = current.error;
      lastErrorCode = "ERR_IRON_PURGE_TOGGLE_READ";
      if (changed) notify();
      return false;
    }
    if (typeof current.enabled !== "boolean") return false;
    const hadError = !!(lastError || lastErrorCode);
    if (hadError) { lastError = ""; lastErrorCode = ""; }
    if (current.enabled === (config.enabled !== false)) { if (hadError) notify(); return false; }
    config.enabled = current.enabled;
    persisted = true;
    lastError = "";
    lastErrorCode = "";
    notify();
    return true;
  }

  function tick() {
    const next = signature();
    if (!next || next === lastSignature) return false;
    lastSignature = next;
    return pollExternal();
  }
  function startWatch() {
    if (watchTimer || typeof setInterval !== "function") return;
    if (!togglePath(safeHome())) return;
    lastSignature = signature();
    watchTimer = setInterval(() => { try { tick(); } catch { /* polling never throws */ } }, interval);
    if (typeof watchTimer.unref === "function") watchTimer.unref();
  }
  function stopWatch() { if (watchTimer) clearInterval(watchTimer); watchTimer = null; }

  return {
    get enabled() { return config.enabled !== false; },
    platform,
    info: snapshot,
    setEnabled,
    toggle() { return setEnabled(config.enabled === false); },
    pollExternal,
    stopWatch,
    subscribe(listener) {
      if (typeof listener !== "function") return () => {};
      listeners.add(listener);
      startWatch();
      return () => { listeners.delete(listener); if (listeners.size === 0) stopWatch(); };
    },
  };
}
