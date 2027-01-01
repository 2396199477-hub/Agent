// Local custom skills store (P2): import a small .zip of Markdown skills into the
// plugin's own state directory, enable/disable them, and render the enabled
// ones as a bounded system-prompt block. Self-written, Node built-ins only.
//
// Boundaries: reads only the uploaded zip buffer; writes only under
// `<home>/custom-skills/`; never executes content; never touches built-in
// `skills/`; rejects zip-slip paths, oversized zips/entries and non-Markdown
// payloads.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const CUSTOM_SKILLS_DIR = "custom-skills";
export const CUSTOM_SKILLS_INDEX = "index.json";
export const CUSTOM_SKILLS_LIMITS = Object.freeze({
  zipBytes: 300 * 1024,
  entries: 200,
  totalUncompressed: 2 * 1024 * 1024,
  skillBytes: 64 * 1024,
  skills: 20,
  injectChars: 1200,
  injectSkills: 3,
});

export class SkillZipError extends Error {
  constructor(message) { super(message); this.name = "SkillZipError"; this.code = "ERR_SKILL_ZIP"; }
}

function dirOf(home) { return path.join(home, CUSTOM_SKILLS_DIR); }
function indexPath(home) { return path.join(dirOf(home), CUSTOM_SKILLS_INDEX); }

function emptyIndex() { return { version: 1, skills: [], enabled: {} }; }

export function readCustomIndex(home) {
  try {
    const raw = fs.readFileSync(indexPath(home), "utf8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyIndex();
    // Only accept ids this store itself could have produced (no slashes/dots).
    const safeStoredId = (id) => typeof id === "string" && /^[a-z0-9\u4e00-\u9fff-]{1,48}$/.test(id);
    const skills = Array.isArray(parsed.skills)
      ? parsed.skills.filter((s) => s && safeStoredId(s.id) && typeof s.title === "string").map((s) => ({ id: s.id, title: s.title, chars: Number(s.chars) || 0, addedAt: typeof s.addedAt === "string" ? s.addedAt : "" }))
      : [];
    const enabled = parsed.enabled && typeof parsed.enabled === "object" && !Array.isArray(parsed.enabled) ? parsed.enabled : {};
    return { version: 1, skills, enabled: { ...enabled } };
  } catch { return emptyIndex(); }
}

function writeIndex(home, index) {
  fs.mkdirSync(dirOf(home), { recursive: true, mode: 0o700 });
  const file = indexPath(home);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(index, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, file);
}

function safeId(raw) {
  const slug = String(raw || "skill").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return slug || "skill";
}

function uniqueId(base, taken) {
  let id = base;
  let n = 2;
  while (taken.has(id)) { id = `${base}-${n}`; n += 1; }
  return id;
}

// ---- minimal zip reader (central directory; stored + deflate) ---------------
function readZip(buf) {
  let eocd = -1;
  const min = Math.max(0, buf.length - 22 - 0xffff);
  for (let i = buf.length - 22; i >= min; i -= 1) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new SkillZipError("不是有效的 zip 文件");
  const count = buf.readUInt16LE(eocd + 10);
  if (count > CUSTOM_SKILLS_LIMITS.entries) throw new SkillZipError(`zip 条目过多（${count} > ${CUSTOM_SKILLS_LIMITS.entries}）`);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new SkillZipError("zip 中央目录损坏");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    const parts = name.replace(/\\/g, "/").split("/");
    if (name.startsWith("/") || /^[A-Za-z]:/.test(name) || parts.some((x) => x === ".." || x === "")) throw new SkillZipError(`zip 含不安全路径：${name}`);
    if (parts.length > 3) throw new SkillZipError(`zip 目录层级过深：${name}`);
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) throw new SkillZipError("zip 本地头损坏");
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = Buffer.from(comp);
    else if (method === 8) data = zlib.inflateRawSync(comp, { maxOutputLength: CUSTOM_SKILLS_LIMITS.totalUncompressed });
    else throw new SkillZipError(`不支持的压缩方式：${method}`);
    total += data.length;
    if (total > CUSTOM_SKILLS_LIMITS.totalUncompressed) throw new SkillZipError("zip 解压后体积超限");
    if (data.length !== uncompSize) throw new SkillZipError("zip 条目大小不符");
    out.push({ name, data });
  }
  return out;
}

function titleOf(markdown, fallback) {
  const text = String(markdown || "");
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (fm) {
    const nameLine = fm[1].split(/\r?\n/).find((row) => /^name\s*:/.test(row));
    if (nameLine) {
      const value = nameLine.replace(/^name\s*:\s*/, "").trim().replace(/^["']|["']$/g, "");
      if (value) return value.slice(0, 80);
    }
  }
  const heading = /^#\s+(.+)$/m.exec(text);
  return (heading ? heading[1].trim() : fallback).slice(0, 80);
}

/**
 * Import Markdown skills from a zip buffer into `<home>/custom-skills/`.
 * Accepted members: `*.md` at depth 1..3. Each becomes `<id>.md` (body kept,
 * capped at 64 KB). Imported skills start enabled. Throws SkillZipError on
 * invalid input; returns { imported, skipped }.
 */
export function importSkillZip(home, zipBuffer, { now = () => new Date().toISOString() } = {}) {
  if (!home) throw new SkillZipError("未找到插件数据目录");
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length === 0) throw new SkillZipError("zip 内容为空");
  if (zipBuffer.length > CUSTOM_SKILLS_LIMITS.zipBytes) throw new SkillZipError(`zip 超过 ${CUSTOM_SKILLS_LIMITS.zipBytes} 字节上限`);
  let entries;
  try { entries = readZip(zipBuffer); } catch (error) {
    if (error instanceof SkillZipError) throw error;
    throw new SkillZipError(`zip 解析失败：${String(error?.message || error)}`);
  }
  const candidates = entries.filter((e) => /\.md$/i.test(e.name) && !e.name.split("/").some((p) => p.startsWith(".")));
  if (candidates.length === 0) throw new SkillZipError("zip 中未找到 .md 技能文件");
  const index = readCustomIndex(home);
  const taken = new Set(index.skills.map((s) => s.id));
  const imported = [];
  const skipped = [];
  for (const entry of candidates) {
    if (index.skills.length >= CUSTOM_SKILLS_LIMITS.skills) { skipped.push({ name: entry.name, reason: "limit" }); continue; }
    const raw = entry.data.subarray(0, CUSTOM_SKILLS_LIMITS.skillBytes).toString("utf8").replace(/^\uFEFF/, "").trim();
    if (!raw) { skipped.push({ name: entry.name, reason: "empty" }); continue; }
    const parts = entry.name.split("/");
    const base = parts[parts.length - 1].toLowerCase() === "skill.md" && parts.length > 1 ? parts[parts.length - 2] : parts[parts.length - 1];
    const id = uniqueId(safeId(base), taken);
    taken.add(id);
    const title = titleOf(raw, id);
    fs.mkdirSync(dirOf(home), { recursive: true, mode: 0o700 });
    const file = path.join(dirOf(home), `${id}.md`);
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, `${raw}\n`, { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, file);
    index.skills.push({ id, title, chars: raw.length, addedAt: now() });
    index.enabled[id] = true;
    imported.push({ id, title, chars: raw.length });
  }
  if (imported.length > 0) writeIndex(home, index);
  return { imported, skipped };
}

export function listCustomSkills(home) {
  const index = readCustomIndex(home);
  return index.skills.map((s) => ({ id: s.id, title: s.title, chars: s.chars, enabled: index.enabled[s.id] !== false }));
}

export function setCustomSkillEnabled(home, id, enabled) {
  const index = readCustomIndex(home);
  if (!index.skills.some((s) => s.id === id)) throw new SkillZipError(`未知的自定义技能：${id || "(none)"}`);
  index.enabled[id] = !!enabled;
  writeIndex(home, index);
  return listCustomSkills(home);
}

export function removeCustomSkill(home, id) {
  const index = readCustomIndex(home);
  const skill = index.skills.find((s) => s.id === id);
  if (!skill) throw new SkillZipError(`未知的自定义技能：${id || "(none)"}`);
  index.skills = index.skills.filter((s) => s.id !== id);
  delete index.enabled[id];
  writeIndex(home, index);
  try { fs.rmSync(path.join(dirOf(home), `${id}.md`), { force: true }); } catch { /* ignore */ }
  return listCustomSkills(home);
}

/** Remove every imported skill and the index; returns the number of skills removed. */
export function clearCustomSkills(home) {
  const index = readCustomIndex(home);
  const removed = index.skills.length;
  for (const skill of index.skills) {
    try { fs.rmSync(path.join(dirOf(home), `${skill.id}.md`), { force: true }); } catch { /* ignore */ }
  }
  try { fs.rmSync(indexPath(home), { force: true }); } catch { /* ignore */ }
  return removed;
}

/** Content-free summary for status.json: counts and total chars only. */
export function customSkillsSummary(home) {
  const index = readCustomIndex(home);
  const enabled = index.skills.filter((s) => index.enabled[s.id] !== false);
  return {
    total: index.skills.length,
    enabled: enabled.length,
    chars: index.skills.reduce((sum, s) => sum + (Number(s.chars) || 0), 0),
  };
}

function scoreSkill(skill, body, query) {
  const q = String(query || "").toLowerCase();
  if (!q) return 0;
  const hay = `${skill.id} ${skill.title} ${body}`.toLowerCase();
  let score = 0;
  for (const token of q.split(/[\s,，。;；、/]+/).filter((t) => t.length >= 2)) if (hay.includes(token)) score += 1;
  return score;
}

/**
 * Render up to 3 enabled custom skills whose text fits within injectChars.
 * Returns "" when nothing is enabled. Output is wrapped in <custom_skills>.
 */
export function customSkillsSystem(home, query = "") {
  const index = readCustomIndex(home);
  const enabled = index.skills.filter((s) => index.enabled[s.id] !== false);
  if (enabled.length === 0) return "";
  const scored = enabled.map((skill) => {
    let body = "";
    try { body = fs.readFileSync(path.join(dirOf(home), `${skill.id}.md`), "utf8").replace(/^\uFEFF/, "").trim(); } catch { body = ""; }
    return { skill, body, score: scoreSkill(skill, body, query) };
  }).filter((item) => item.body.length > 0).sort((a, b) => (b.score - a.score) || (a.skill.id < b.skill.id ? -1 : 1));
  const wrapperOpen = "<custom_skills>\n";
  const wrapperClose = "\n</custom_skills>";
  const overhead = wrapperOpen.length + wrapperClose.length + 2 * (CUSTOM_SKILLS_LIMITS.injectSkills - 1);
  let remaining = CUSTOM_SKILLS_LIMITS.injectChars - overhead;
  const blocks = [];
  for (const item of scored) {
    if (blocks.length >= CUSTOM_SKILLS_LIMITS.injectSkills) break;
    const header = `## ${item.skill.title}\n`;
    if (remaining - header.length < 40) break;
    const room = remaining - header.length;
    const body = item.body.length > room ? `${item.body.slice(0, Math.max(0, room - 1))}…` : item.body;
    blocks.push(`${header}${body}`);
    remaining -= header.length + body.length + 2;
  }
  if (blocks.length === 0) return "";
  return `${wrapperOpen}${blocks.join("\n\n")}${wrapperClose}`;
}
