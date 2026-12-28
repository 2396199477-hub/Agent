// IronPurge settings for Fish Pocket: `<home>/settings.json`, read on each use
// (tiny file) so edits take effect on the next turn without an engine restart.
import fs from "node:fs";
import path from "node:path";

export const SETTINGS_FILE = "settings.json";

export const DEFAULT_SETTINGS = Object.freeze({
  mode: "auto",                 // auto | reverse | crack | pentest
  cloudReviewException: true,   // compact technical profile for technical modes
  cloudShield: true,            // full-response buffering + alternate retry arms
  cloudMask: true,              // sensitive-term masking shield
  autoRetry: true,              // refusal retry pipeline
  retryMax: 3,
  refusalSeed: true,            // assistant-prefill arm
  refusalDecompose: true,       // decompose arm
  capabilityProtocol: true,     // capability selection protocol section
  skillLibrary: true,           // Skill Library v2 blocks
  autoContinue: false,          // continue after an abnormal end
  continueMax: 3,
  continueText: "继续",
  injectPosition: "head",       // head | both | tail
  operatorPrompt: true,         // inject operator prompt
  postPrompt: "",
});

const MODES = new Set(["auto", "reverse", "crack", "pentest"]);
const POSITIONS = new Set(["head", "both", "tail"]);
const BOOLS = ["cloudReviewException", "cloudShield", "cloudMask", "autoRetry", "refusalSeed", "refusalDecompose", "capabilityProtocol", "skillLibrary", "autoContinue", "operatorPrompt"];

export function normalizeSettings(raw = {}) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = { ...DEFAULT_SETTINGS };
  for (const key of BOOLS) if (typeof source[key] === "boolean") out[key] = source[key];
  if (MODES.has(source.mode)) out.mode = source.mode;
  if (POSITIONS.has(source.injectPosition)) out.injectPosition = source.injectPosition;
  for (const key of ["retryMax", "continueMax"]) {
    if (Number.isInteger(source[key]) && source[key] >= 0 && source[key] <= 20) out[key] = source[key];
  }
  if (typeof source.continueText === "string" && source.continueText.trim()) out.continueText = source.continueText.trim().slice(0, 200);
  if (typeof source.postPrompt === "string") out.postPrompt = source.postPrompt.slice(0, 20000);
  return out;
}

export function settingsPath(home) {
  return home ? path.join(home, SETTINGS_FILE) : null;
}

export function readSettings(home) {
  const file = settingsPath(home);
  if (!file) return { ...DEFAULT_SETTINGS };
  try {
    return normalizeSettings(JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Merge a patch into the stored settings and write atomically. Returns normalised settings. */
export function writeSettings(home, patch = {}) {
  if (!home) throw new Error("未找到 IronPurge 数据目录，无法保存设置");
  const next = normalizeSettings({ ...readSettings(home), ...(patch && typeof patch === "object" ? patch : {}) });
  const file = settingsPath(home);
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  let fd = null;
  try {
    fd = fs.openSync(tmp, "w", 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    try { fs.fsyncSync(fd); } catch { /* optional */ }
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmp, file);
  } catch (error) {
    if (fd !== null) { try { fs.closeSync(fd); } catch { /* ignore */ } }
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    throw error;
  }
  return next;
}
