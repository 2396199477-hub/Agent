// Diagnostics snapshot for IronPurge on Fish Pocket, written to
// `<home>/status.json` and served by GET /api/iron-purge/status.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectHostPlatform } from "./host-platform.mjs";
import { togglePath, readToggle } from "./toggle.mjs";
import { skillLibrarySnapshot } from "./vendor/skill-library.js";
import { describeCompatibility, TESTED_DSH, TESTED_POCKET } from "./combat.mjs";

export const STATUS_FILE = "status.json";
const HERE = path.dirname(fileURLToPath(import.meta.url));

export function pluginVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(HERE, "package.json"), "utf8").replace(/^\uFEFF/, "")).version || ""; } catch { return ""; }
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
    compat: describeCompatibility({}),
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
  // G5: Chinese-friendly summary + structured fault-localization advice.
  const s = report.settings || {};
  const okCount = Array.isArray(report.selftest?.checks) ? report.selftest.checks.filter((c) => c.ok).length : 0;
  lines.push(`自检摘要: ${report.selftest ? (report.selftest.ok ? "通过" : "未通过") : "无"} · 降级=${report.selftest ? !!report.selftest.degraded : "未知"} · seam ${okCount}/6`);
  lines.push(`设置摘要: 变体=${s.promptVariant ?? "base"} · 技能预算=${s.skillLibraryChars ?? 0} · 流式早停=${s.streamingProbe ? "开" : "关"} · 自动续写=${s.autoContinue ? "开" : "关"} · 自定义技能=${s.customSkills ? "开" : "关"} · 知识卡=${s.knowledgeCards ? "开" : "关"}`);
  lines.push(`兼容性: 实测矩阵 DSH ${TESTED_DSH.join(" / ")} · Fish Pocket ${TESTED_POCKET.join(" / ")} · 实际宿主版本=${report.compat?.overall && report.compat.overall !== "unknown" ? report.compat.overall : "未暴露（以 selftest seam 结果为准）"}`);
  lines.push("诊断:");
  for (const item of diagnose(report)) {
    lines.push(`- [${item.level === "error" ? "异常" : item.level === "warn" ? "警告" : "提示"}] ${item.code}: ${item.message}`);
    lines.push(`  建议: ${item.action}`);
  }
  return lines.join("\n");
}

/**
 * G5: pure Chinese fault-localization rules. Each item: { code, level, message, action }.
 * No host mutation, no network; derived only from the status report.
 */
export function diagnose(report) {
  const out = [];
  if (!report || typeof report !== "object") {
    return [{ code: "STATUS_MISSING", level: "error", message: "状态报告缺失，无法诊断。", action: "调用 GET /api/iron-purge/status 重新获取；若仍失败，查看插件是否已启用。" }];
  }
  const st = report.state || {};
  const sel = report.selftest || null;
  if (!sel) {
    out.push({ code: "SELFTEST_MISSING", level: "warn", message: "状态中缺少自检结果，无法确认 6 个运行时 seam。", action: "调用 GET /api/iron-purge/selftest 查看逐项检查。" });
  } else if (sel.ok === false || sel.degraded === true || st.degraded === true) {
    const names = [...(Array.isArray(sel.reasons) ? sel.reasons : []), ...(Array.isArray(sel.failed) ? sel.failed : [])];
    out.push({ code: "SELFTEST_DEGRADED", level: "error", message: `自检未通过：关键兼容 seam 缺失或不可用（${[...new Set(names)].join("、") || "见 selftest.checks"}），插件已进入降级直通。`, action: "核对宿主版本与 selftest.failed；必要时回退到上一已验证基线包，并把 selftest 输出发给维护者。" });
  } else if (sel.ok === true && st.degraded === false) {
    out.push({ code: "SELFTEST_OK", level: "info", message: "自检 6/6 通过，未降级。", action: "无需处理。" });
  }
  if (st.lastError || st.lastErrorCode) {
    const isToggle = /TOGGLE/i.test(String(st.lastErrorCode || "")) || /toggle\.json|开关/i.test(String(st.lastError || ""));
    out.push({
      code: isToggle ? "TOGGLE_READ_FAILED" : "STATE_ERROR", level: "error",
      message: `${isToggle ? "开关文件 toggle.json 读取失败" : "运行状态异常"}（${st.lastErrorCode || "无错误码"}：${st.lastError}）；已回退到默认或上次可用状态，损坏内容不会生效。`,
      action: isToggle ? "检查 toggle.json 是否为合法 JSON 且 enabled 为布尔；修复或删除坏文件后重新调用 POST /api/iron-purge/toggle。" : "保留 status/selftest 输出与日志，重启引擎后复现；必要时回退上一基线。",
    });
  }
  if (!st.persisted && report.disk && report.disk.exists === false) {
    out.push({ code: "TOGGLE_DEFAULT", level: "info", message: "开关使用默认启用，toggle.json 尚未落盘（重启后仍取默认值）。", action: "如需持久化开关，调用 POST /api/iron-purge/toggle {enabled:true|false}。" });
  }
  const sk = report.skills;
  if (!sk) {
    out.push({ code: "SKILLS_UNLOADED", level: "warn", message: "技能库未加载或快照不可用。", action: "确认 skills 目录完整（52 篇）并重启插件；检查安装是否完整。" });
  } else if (sk.total !== sk.available) {
    out.push({ code: "SKILLS_MISMATCH", level: "warn", message: `技能库不一致：目录 ${sk.total} 条、可用 ${sk.available} 条（存在失效或缺失的技能文件）。`, action: "重新安装完整包并核对 skills 目录 52 篇；查看 selftest 与版本号，避免旧版本残留目录。" });
  } else if (sk.total === 0) {
    out.push({ code: "SKILLS_EMPTY", level: "warn", message: "技能库条目为 0。", action: "检查安装包是否完整并重启插件。" });
  } else {
    out.push({ code: "SKILLS_OK", level: "info", message: `技能库完整：${sk.available}/${sk.total} 可用（v${sk.version}）。`, action: "无需处理。" });
  }
  const routes = Array.isArray(report.surface?.routes) ? report.surface.routes : [];
  if (routes.length < 13) {
    out.push({ code: "ROUTES_INCOMPLETE", level: "warn", message: `HTTP 路由注册不完整：${routes.length}/13。`, action: "查看 selftest 的 connection.fetch.register 检查项；确认宿主未禁用连接路由并重启引擎。" });
  }
  if (!report.compat || report.compat.overall === "unknown" || report.compat.overall === "partial-unknown") {
    out.push({ code: "COMPAT_UNKNOWN", level: "info", message: `宿主实际版本未暴露；实测矩阵为 DSH ${TESTED_DSH.join(" / ")}、Fish Pocket ${TESTED_POCKET.join(" / ")}，兼容性以 selftest 6 个 seam 为准。`, action: "如需精确判定，在设备上记录实际 Fish Pocket/DSH 版本；出现异常时对照实测矩阵。" });
  }
  if (!out.some((i) => i.level === "error" || i.level === "warn")) {
    out.push({ code: "HEALTHY", level: "info", message: "未发现异常：版本、自检、路由、技能库与设置均正常。", action: "正常使用并进入日常观察。" });
  }
  return out;
}
