// Diagnostics snapshot for IronPurge on Fish Pocket, written to
// `<home>/status.json` and served by GET /api/iron-purge/status.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectHostPlatform } from "./host-platform.mjs";
import { togglePath, readToggle } from "./toggle.mjs";
import { skillLibrarySnapshot } from "./vendor/skill-library.js";

export const STATUS_FILE = "status.json";
const HERE = path.dirname(fileURLToPath(import.meta.url));

export function pluginVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(HERE, "package.json"), "utf8").replace(/^\uFEFF/, "")).version || ""; } catch { return "0.3.0-fp.4"; }
}

export function buildStatus({ home, toggle, platform, settings, routes = [] } = {}) {
  const info = platform || detectHostPlatform();
  let file = "";
  let disk = { exists: false, enabled: null, error: "" };
  if (home) { file = togglePath(home) || ""; disk = readToggle(home); }
  let live = null;
  try { live = typeof toggle?.info === "function" ? toggle.info() : null; } catch { live = null; }
  let skills = null;
  try { const s = skillLibrarySnapshot(); skills = { version: s.version, total: s.total, available: s.available }; } catch { skills = null; }
  return {
    schema: 1,
    plugin: "iron-purge",
    edition: "fish-pocket",
    version: pluginVersion(),
    generatedAt: new Date().toISOString(),
    platform: {
      id: info.id, runtime: info.runtime, inProcess: !!info.inProcess,
      processPlatform: info.processPlatform, node: info.node, hints: [...(info.hints || [])],
    },
    home: home || "",
    toggleFile: file,
    state: {
      enabled: live ? live.enabled : (typeof disk.enabled === "boolean" ? disk.enabled : null),
      persisted: live ? !!live.persisted : false,
      lastError: (live && live.lastError) || "",
      lastErrorCode: (live && live.lastErrorCode) || "",
      updatedAt: (live && live.updatedAt) || "",
    },
    disk: { exists: !!disk.exists, enabled: disk.enabled, error: disk.error || "" },
    settings: settings || null,
    skills,
    surface: { control: "http", routes: [...routes] },
    capabilities: { canSpawn: !!info.canSpawn, hasWebAssembly: !!info.hasWebAssembly },
  };
}

export function writeStatus(home, report) {
  if (!home) return null;
  const file = path.join(home, STATUS_FILE);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    fs.writeFileSync(tmp, `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, file);
    return file;
  } catch {
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    return null;
  }
}

export function formatStatus(report) {
  if (!report) return "";
  const lines = [];
  lines.push(`IronPurge ${report.version} · fish-pocket · ${report.platform.id}/${report.platform.runtime}`);
  lines.push(`状态: ${report.state.enabled ? "已开启" : "已关闭"}${report.state.persisted ? "（已持久化）" : "（默认值）"}${report.state.hostDisabled ? " · 已被鱼口袋停用" : report.state.active === false ? " · 直通中" : ""}`);
  lines.push(`数据目录: ${report.home || "(未解析)"}`);
  lines.push(`开关文件: ${report.toggleFile || "(无)"}`);
  lines.push(`技术模式: ${report.settings?.mode || "auto"} · 拒答重试: ${report.settings?.autoRetry !== false ? "开" : "关"} · 技能库: ${report.settings?.skillLibrary !== false ? "开" : "关"}`);
  lines.push(`技能库: ${report.skills ? `${report.skills.available}/${report.skills.total} v${report.skills.version}` : "未加载"}`);
  lines.push(`接口: ${report.surface.routes.join(", ") || "(无)"}`);
  lines.push(`进程: platform=${report.platform.processPlatform} inProcess=${report.platform.inProcess} spawn=${report.capabilities.canSpawn} wasm=${report.capabilities.hasWebAssembly}`);
  if (report.state.lastError) lines.push(`最近错误: ${report.state.lastError}`);
  return lines.join("\n");
}
