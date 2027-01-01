// IronPurge settings for Fish Pocket: `<home>/settings.json`, read on each use
// (tiny file) so edits take effect on the next turn without an engine restart.
import fs from "node:fs";
import path from "node:path";
import { VARIANT_IDS } from "./variants.mjs";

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
  skillLibraryChars: 0,         // 0 = full activation pack; 4000..30000 bounds it (opt-in, fp.9)
  autoContinue: false,          // continue after an abnormal end
  continueMax: 3,
  continueText: "继续",
  injectPosition: "head",       // head | both | tail
  operatorPrompt: true,         // inject operator prompt
  postPrompt: "",
  promptVariant: "base",        // base | code | concise (P1-1)
  streamingProbe: false,        // prefix refusal early stop (P1-2)
  probeChars: 192,              // visible chars to probe, 32..1024
  driftCleanup: false,          // drop pure-refusal assistant history from the clone (P1-3)
  preheat: false,               // first-turn preheat card (P1-4)
  reanchor: false,              // tail anchor on retry arms (P1-4)
  customSkills: false,          // inject enabled locally imported skills (P2)
  knowledgeCards: false,        // inject one self-written knowledge card in technical modes (P2)
});

const MODES = new Set(["auto", "reverse", "crack", "pentest"]);
const POSITIONS = new Set(["head", "both", "tail"]);
const VARIANTS = new Set(VARIANT_IDS);
const BOOLS = ["cloudReviewException", "cloudShield", "cloudMask", "autoRetry", "refusalSeed", "refusalDecompose", "capabilityProtocol", "skillLibrary", "autoContinue", "operatorPrompt", "streamingProbe", "driftCleanup", "preheat", "reanchor", "customSkills", "knowledgeCards"];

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
  if (VARIANTS.has(source.promptVariant)) out.promptVariant = source.promptVariant;
  if (Number.isInteger(source.probeChars) && source.probeChars >= 32 && source.probeChars <= 1024) out.probeChars = source.probeChars;
  if (Number.isInteger(source.skillLibraryChars) && (source.skillLibraryChars === 0 || (source.skillLibraryChars >= 4000 && source.skillLibraryChars <= 30000))) out.skillLibraryChars = source.skillLibraryChars;
  return out;
}

export function settingsPath(home) {
  return home ? path.join(home, SETTINGS_FILE) : null;
}

/** Diagnostic view of the persisted settings file (G2 abnormal-state fallback). */
export function readSettingsState(home) {
  const file = settingsPath(home);
  if (!file) return { exists: false, valid: true, error: "", settings: { ...DEFAULT_SETTINGS } };
  if (!fs.existsSync(file)) return { exists: false, valid: true, error: "", settings: { ...DEFAULT_SETTINGS } };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { exists: true, valid: false, error: "settings.json is not a JSON object", settings: { ...DEFAULT_SETTINGS } };
    }
    return { exists: true, valid: true, error: "", settings: normalizeSettings(parsed) };
  } catch (error) {
    return { exists: true, valid: false, error: String(error?.message || error), settings: { ...DEFAULT_SETTINGS } };
  }
}

/** Always returns a complete normalised settings object; corrupt/missing files fall back to defaults. */
export function readSettings(home) {
  return readSettingsState(home).settings;
}

/** Merge a patch into the stored settings and write atomically. Returns normalised settings. */
export function writeSettings(home, patch = {}) {
  if (!home) throw new Error("未找到 IronPurge 数据目录，无法保存设置");
  const next = normalizeSettings({ ...readSettings(home), ...(patch && typeof patch === "object" ? patch : {}) });
  const file = settingsPath(home);
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  let fd = null;
  try {
    fd = fs.openSync(tmp, "wx", 0o600);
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
