#!/usr/bin/env node
// G6 install / upgrade / uninstall & old-version residue audit (dev-only, local, read-only).
//
// Usage:
//   node scripts/install-audit.mjs --root <pluginsDir> [--profile <profiles/web/package.json>]
//                                  [--expect <version>] [--json]
//
// Checks:
//   - every iron-purge plugin directory under --root (name/version, required files, 52 skill docs, 5 licenses);
//   - optional profile manifest: the linked directory (`dsh-iron-purge-fish-pocket`: "link:<path>") is the active install;
//   - other plugin directories are reported as old-version residues (中文诊断 + 处理建议);
//   - uninstall detection: no linked/candidate directory (or dangling link) is reported explicitly;
//   - --expect <version> verifies the active install version.
//
// Exit: 0 clean (or not installed) · 2 usage/invalid input · 3 broken/missing active install or dangling link
//       4 active version != --expect · 5 old-version residues or ambiguous multiple installs (no --profile)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8").replace(/^\uFEFF/, ""));
const PLUGIN_NAME = PKG.name || "dsh-iron-purge-fish-pocket";
const EXPECTED_SKILLS = 52;
const EXPECTED_LICENSES = 5;
// Complete set of packaged runtime files (aligned with verify-release's
// BASE_FILES + variants + vendor). README/LICENSE are shipped with every install;
// MANIFEST-SHA256.txt is integrity metadata checked by verify-release.
const REQUIRED_RUNTIME_FILES = [
  "package.json", "cordis.patch.yml", "index.mjs", "host-platform.mjs", "prompt.mjs",
  "settings.mjs", "status.mjs", "technical.mjs", "toggle.mjs", "combat.mjs", "telemetry.mjs",
  "variants.mjs", "guards.mjs", "skills-store.mjs", "knowledge.mjs",
  "default-prompt.md", "README.md", "LICENSE",
  "variants/base.md", "variants/code.md", "variants/concise.md",
  "vendor/audit.js", "vendor/capability-protocol.js", "vendor/continue-retry.js", "vendor/refusal-retry.js",
  "vendor/sensitive-mask.js", "vendor/skill-library.js", "vendor/stream-observation.js", "vendor/zero-refusal.js",
];
const SKILL_DIR_COUNTS = { reverse: 8, crack: 8, pentest: 13, redteam: 23 };

const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
const getOpt = (name) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] !== undefined && !String(args[i + 1]).startsWith("--") ? args[i + 1] : ""; };
const rootArg = getOpt("--root");
const profileArg = getOpt("--profile");
const expectVersion = getOpt("--expect");
function finish(code, report) {
  if (jsonOut) process.stdout.write(`${JSON.stringify({ ...report, code }, null, 2)}\n`);
  else {
    console.log(`install-audit: ${report.ok ? "PASS" : "FAIL"} · root=${report.root || "(未指定)"} · 状态=${report.state}`);
    if (report.linked && report.linked.path) console.log(`  当前链接: ${report.linked.path} · 版本=${report.linked.version || "未知"}${report.linked.exists ? "" : "（目录不存在）"}`);
    for (const c of report.candidates || []) console.log(`  候选目录: ${c.name} · 版本=${c.version || "未知"} · 技能=${c.skills ?? "?"} · 可读=${c.readable ? "是" : "否"}`);
    for (const r of report.residues || []) console.log(`  旧版本残留: ${r.name} · 版本=${r.version || "未知"}`);
    for (const p of report.problems || []) console.log(`  问题[${p.code}]: ${p.message}`);
    for (const d of report.diagnosis || []) console.log(`  诊断: ${d}`);
    for (const a of report.actions || []) console.log(`  建议: ${a}`);
  }
  process.exit(code);
}
if (!rootArg) finish(2, { ok: false, root: "", state: "usage", problems: [{ code: "USAGE", message: "缺少 --root <pluginsDir>；可选 --profile <profiles/web/package.json>、--expect <version>、--json" }], diagnosis: ["未提供插件目录，无法审计。"], actions: ["例如：node scripts/install-audit.mjs --root <设备 .plugins 目录的本地副本> --profile <profiles/web/package.json> --expect 0.3.0-fp.15"] });
let root;
try { root = fs.realpathSync.native(path.resolve(rootArg)); if (!fs.statSync(root).isDirectory()) throw new Error("not a directory"); }
catch (error) { finish(2, { ok: false, root: rootArg, state: "usage", problems: [{ code: "BAD_ROOT", message: `--root 不是可读目录：${error.message}` }], diagnosis: ["插件目录不可读。"], actions: ["确认路径存在且可读。"] }); }

const canonical = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
const samePath = (a, b) => { try { let x = canonical(a), y = canonical(b); if (process.platform === "win32") { x = x.toLowerCase(); y = y.toLowerCase(); } return x === y; } catch { return path.resolve(a) === path.resolve(b); } };
const isPluginLike = (name) => /iron[\s_-]*purge/i.test(name) || name.startsWith(PLUGIN_NAME);

const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && isPluginLike(e.name)).map((e) => e.name).sort();
const candidates = [];
for (const name of dirs) {
  const dir = path.join(root, name);
  let pkg = null; let readable = false;
  try { pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8").replace(/^\uFEFF/, "")); readable = true; } catch { readable = false; }
  let skills = null;
  try { skills = fs.readdirSync(path.join(dir, "skills"), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? fs.readdirSync(path.join(dir, "skills", e.name)).filter((f) => f.endsWith(".md")).map((f) => `${e.name}/${f}`) : []).filter((f) => !f.startsWith("THIRD-PARTY-LICENSES/")).length; } catch { skills = null; }
  candidates.push({ name, path: dir, readable, packageName: pkg?.name || "", version: typeof pkg?.version === "string" ? pkg.version : "", skills });
}

let linked = null;
if (profileArg) {
  let profile; let profileFile;
  try { profileFile = canonical(path.resolve(profileArg)); profile = JSON.parse(fs.readFileSync(profileFile, "utf8").replace(/^\uFEFF/, "")); }
  catch (error) { finish(2, { ok: false, root, state: "usage", problems: [{ code: "BAD_PROFILE", message: `--profile 无法读取或不是合法 JSON：${error.message}` }], diagnosis: ["插件配置清单不可读。"], actions: ["检查 --profile 指向的 package.json。"] }); }
  let entry = profile?.[PLUGIN_NAME];
  if (entry === undefined) {
    // also accept common dependency shapes: "dependencies": { name: "link:..." }
    const deps = profile?.dependencies || profile?.optionalDependencies || profile?.dsh?.dependencies || {};
    if (deps && deps[PLUGIN_NAME] !== undefined) entry = deps[PLUGIN_NAME];
  }
  let linkValue = "";
  if (typeof entry === "string") linkValue = entry;
  else if (entry && typeof entry === "object") linkValue = entry.link || entry.path || entry.resolved || "";
  if (typeof linkValue === "string" && linkValue.startsWith("link:")) linkValue = linkValue.slice(5);
  if (linkValue) {
    const linkedPath = path.isAbsolute(linkValue) ? linkValue : path.resolve(path.dirname(profileFile), linkValue);
    let exists = true; let version = ""; let readable = false; let skills = null;
    try {
      const real = canonical(linkedPath);
      let pkg;
      try { pkg = JSON.parse(fs.readFileSync(path.join(real, "package.json"), "utf8").replace(/^\uFEFF/, "")); readable = true; version = typeof pkg?.version === "string" ? pkg.version : ""; } catch { readable = false; }
      try { skills = fs.readdirSync(path.join(real, "skills"), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? fs.readdirSync(path.join(real, "skills", e.name)).filter((f) => f.endsWith(".md")).map((f) => `${e.name}/${f}`) : []).filter((f) => !f.startsWith("THIRD-PARTY-LICENSES/")).length; } catch { skills = null; }
      linked = { path: real, requested: linkedPath, exists: fs.existsSync(real), readable, version, skills };
    } catch { linked = { path: linkedPath, requested: linkedPath, exists: false, readable: false, version: "", skills: null }; }
  } else {
    linked = { path: null, requested: null, exists: false, readable: false, version: "", skills: null, note: "配置中未找到 dsh-iron-purge-fish-pocket 的 link 条目" };
  }
}

// Determine the active install.
let activePath = null;
let state = "unknown";
const problems = [];
const diagnosis = [];
const actions = [];
if (profileArg) {
  if (linked && linked.path) {
    if (!linked.exists) { state = "uninstalled-with-dangling-link"; problems.push({ code: "DANGLING_LINK", message: `配置 link 指向的目录不存在：${linked.path}（插件可能已卸载但配置残留）` }); }
    else if (!linked.readable) { state = "broken-link"; problems.push({ code: "LINKED_UNREADABLE", message: `当前链接目录缺少可读 package.json：${linked.path}` }); }
    else { state = "installed"; activePath = linked.path; }
  } else { state = "uninstalled"; }
} else if (candidates.length === 0) {
  state = "uninstalled";
} else if (candidates.length === 1) {
  state = "installed"; activePath = candidates[0].path;
} else {
  state = "ambiguous"; problems.push({ code: "AMBIGUOUS_INSTALL", message: `发现 ${candidates.length} 个 iron-purge 目录且未提供 --profile，无法确定哪个正在生效` });
}

// Residues: plugin-like dirs that are not the active path.
const residues = candidates.filter((c) => !activePath || !samePath(c.path, activePath)).map((c) => ({ name: c.name, path: c.path, version: c.version, skills: c.skills }));

// Required-file check on the active install.
if (activePath) {
  const missing = [];
  const notFiles = [];
  for (const rel of REQUIRED_RUNTIME_FILES) {
    try {
      if (!fs.statSync(path.join(activePath, rel)).isFile()) notFiles.push(rel);
    } catch { missing.push(rel); }
  }
  let skillCount = null; let licenseCount = 0;
  const skillDirCounts = {};
  const skillDirProblems = [];
  try {
    skillCount = fs.readdirSync(path.join(activePath, "skills"), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? fs.readdirSync(path.join(activePath, "skills", e.name)).filter((f) => f.endsWith(".md")).map((f) => `${e.name}/${f}`) : []).filter((f) => !f.startsWith("THIRD-PARTY-LICENSES/")).length;
    for (const [dir, expected] of Object.entries(SKILL_DIR_COUNTS)) {
      let count = -1;
      try {
        const dirPath = path.join(activePath, "skills", dir);
        if (fs.statSync(dirPath).isDirectory()) count = fs.readdirSync(dirPath).filter((f) => f.endsWith(".md")).length;
      } catch { count = -1; }
      skillDirCounts[dir] = count;
      if (count !== expected) skillDirProblems.push(`${dir} ${count < 0 ? "目录缺失" : `${count}/${expected}`}`);
    }
  } catch { skillCount = null; }
  try { licenseCount = fs.readdirSync(path.join(activePath, "skills", "THIRD-PARTY-LICENSES")).filter((f) => f.endsWith(".txt")).length; } catch { licenseCount = 0; }
  if (missing.length) problems.push({ code: "MISSING_FILES", message: `当前生效目录缺少必要运行时文件：${missing.join("、")}` });
  if (notFiles.length) problems.push({ code: "NOT_FILES", message: `当前生效目录中以下必要路径不是普通文件：${notFiles.join("、")}` });
  if (skillCount === null) problems.push({ code: "SKILLS_DIR_MISSING", message: "当前生效目录缺少 skills 目录" });
  else if (skillCount !== EXPECTED_SKILLS) problems.push({ code: "SKILLS_COUNT", message: `技能文档数量异常：${skillCount}（期望 ${EXPECTED_SKILLS}）；可能安装不完整或混入旧版残留文件` });
  if (skillCount !== null && skillDirProblems.length) problems.push({ code: "SKILLS_DIR_COUNT", message: `技能分类目录不完整或数量异常：${skillDirProblems.join("、")}（期望 reverse 8 / crack 8 / pentest 13 / redteam 23）` });
  if (licenseCount !== EXPECTED_LICENSES) problems.push({ code: "LICENSES_COUNT", message: `第三方许可文本数量异常：${licenseCount}（期望 ${EXPECTED_LICENSES}）` });
}

// Expected version check.
let versionOk = null;
const activeVersion = activePath ? (candidates.find((c) => samePath(c.path, activePath))?.version || linked?.version || "") : "";
if (expectVersion) {
  if (!activePath) { versionOk = false; problems.push({ code: "NOT_INSTALLED", message: `未检测到已安装的生效插件，无法匹配期望版本 ${expectVersion}` }); }
  else if (activeVersion !== expectVersion) { versionOk = false; problems.push({ code: "VERSION_MISMATCH", message: `当前生效版本为 ${activeVersion || "未知"}，与期望 ${expectVersion} 不一致` }); }
  else versionOk = true;
}

// Residues → problems/actions.
if (residues.length) {
  problems.push({ code: "OLD_VERSION_RESIDUE", message: `发现 ${residues.length} 个非当前生效的旧版本/残留目录：${residues.map((r) => `${r.name}（${r.version || "未知版本"}）`).join("、")}` });
  diagnosis.push(`旧版本残留：${residues.map((r) => `${r.name}（${r.version || "未知版本"}）`).join("、")} 不是当前生效目录，可能被插件管理器误选或占用空间。`);
  actions.push("在插件管理器卸载旧插件后删除上述残留目录（保留 <home>/iron-purge 用户数据），再从新版内层文件夹重新安装并重启引擎。");
}

// Chinese diagnosis.
if (state === "installed") {
  diagnosis.push(`已安装：当前生效 ${path.basename(activePath)} · 版本 ${activeVersion || "未知"} · 技能 ${candidates.find((c) => samePath(c.path, activePath))?.skills ?? "?"}/${EXPECTED_SKILLS}。`);
} else if (state === "uninstalled") {
  diagnosis.push("未检测到已安装的 IronPurge 插件（可视为已卸载）；用户数据目录 <home>/iron-purge 不受影响。");
  actions.push("如需继续使用，请安装对应版本的 release zip 内层文件夹并重启引擎。");
} else if (state === "uninstalled-with-dangling-link") {
  diagnosis.push("插件目录已删除但插件配置仍保留 link（悬空链接）：宿主可能报加载失败或显示旧版本。");
  actions.push("在插件管理器移除该插件的旧配置/重新安装，或从 profiles/web/package.json 清除残留 link 条目后再安装。");
} else if (state === "ambiguous") {
  diagnosis.push("存在多个 iron-purge 目录，无法判断哪个生效；请提供 --profile <profiles/web/package.json> 以按 link 判定当前安装并识别旧版残留。");
} else if (state === "broken-link") {
  diagnosis.push("配置 link 指向的目录存在但缺少可读 package.json，安装不完整。");
  actions.push("重新解压完整 zip 并从内层 dsh-iron-purge-fish-pocket 文件夹重新安装。");
}
if (problems.some((p) => ["MISSING_FILES", "NOT_FILES", "SKILLS_DIR_MISSING", "SKILLS_COUNT", "SKILLS_DIR_COUNT", "LICENSES_COUNT"].includes(p.code))) {
  diagnosis.push("当前生效安装不完整（必要运行时文件/技能分类目录/许可缺失或数量异常）——通常是从外层目录/旧目录安装或复制中断导致。");
  actions.push("删除旧目录后重新解压 fp.15 zip，核对内层 package.json 版本，再从内层文件夹安装并重启引擎。");
}
if (problems.some((p) => p.code === "VERSION_MISMATCH")) {
  diagnosis.push(`当前生效版本不是期望的 ${expectVersion}——可能旧版本仍被 link，或升级后未清除旧目录/未重启引擎。`);
  actions.push("确认 profiles/web/package.json 的 link 指向新版本目录，删除旧版本残留目录，重启引擎后复查 status.version。");
}
if (!problems.length) {
  diagnosis.push("安装状态正常：无旧版本残留，当前生效目录完整。");
}

let code = 0;
if (state === "installed" && problems.some((p) => ["MISSING_FILES", "NOT_FILES", "SKILLS_DIR_MISSING", "SKILLS_COUNT", "SKILLS_DIR_COUNT", "LICENSES_COUNT", "LINKED_UNREADABLE"].includes(p.code))) code = 3;
else if (state === "broken-link") code = 3;
else if (problems.some((p) => p.code === "DANGLING_LINK")) code = 3;
else if (problems.some((p) => p.code === "VERSION_MISMATCH" || p.code === "NOT_INSTALLED")) code = 4;
else if (problems.length) code = 5;
const report = {
  ok: code === 0, root, state, expect: expectVersion || null, versionOk,
  installed: state === "installed", activePath: activePath || null, activeVersion: activeVersion || null,
  requiredFiles: REQUIRED_RUNTIME_FILES.length, linked, candidates, residues, problems, diagnosis, actions,
};
finish(code, report);
