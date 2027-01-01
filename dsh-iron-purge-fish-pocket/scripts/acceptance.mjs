#!/usr/bin/env node
// Independent regression orchestrator (A3 + E2 + F1/F2). Runs the existing
// self-written checks end to end and records a machine-readable snapshot.
// It does NOT call a model, does not open a socket, and never modifies release/:
//   - the "pack" step is a verification build (pack-release --check): it must
//     match the immutable release archive byte-for-byte and writes nothing;
//   - release/*.zip and release/SHA256SUMS are hashed before and after; any
//     change fails the run (release-integrity step);
//   - test files and the node:test summary are validated against
//     test/test-baseline.json (test-baseline step);
//   - only os.tmpdir() scratch and bench/acceptance-<version>.json are written.
//
// Usage: node scripts/acceptance.mjs [--json] [--no-write]
// Exit: 0 all checks pass · 1 at least one check failed.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateStep, validateTestBaseline, validateTestCount } from "./acceptance-lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.dirname(PLUGIN_DIR);
const RELEASE_DIR = path.join(REPO_DIR, "release");
const TEST_DIR = path.join(PLUGIN_DIR, "test");
const BASELINE_FILE = path.join(TEST_DIR, "test-baseline.json");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8").replace(/^\uFEFF/, ""));
const args = process.argv.slice(2);
const jsonOut = args.includes("--json");
const noWrite = args.includes("--no-write");
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function snapshotRelease() {
  const out = { zips: {}, sumsSha256: null, sumsLines: 0 };
  try {
    for (const name of fs.readdirSync(RELEASE_DIR).filter((f) => f.endsWith(".zip")).sort()) {
      out.zips[name] = sha256(fs.readFileSync(path.join(RELEASE_DIR, name)));
    }
    const sumsPath = path.join(RELEASE_DIR, "SHA256SUMS");
    if (fs.existsSync(sumsPath)) {
      const buf = fs.readFileSync(sumsPath);
      out.sumsSha256 = sha256(buf);
      out.sumsLines = buf.toString("utf8").split(/\r?\n/).filter((l) => l.trim()).length;
    }
  } catch { /* reported as empty snapshot */ }
  return out;
}

const testFilesWithExt = fs.readdirSync(TEST_DIR).filter((f) => f.endsWith(".test.mjs")).sort();
const testFiles = testFilesWithExt.map((f) => path.join("test", f));
let baseline = null;
try { baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8").replace(/^\uFEFF/, "")); } catch { baseline = null; }

const steps = [
  { id: "syntax", title: "语法检查（全部 .mjs/.js）", cmd: ["scripts/syntax-check.mjs"] },
  { id: "pack", title: "确定性构建验证（--check，不写 release/，必须与不可变归档逐字节一致）", cmd: ["scripts/pack-release.mjs", "--check"] },
  { id: "verify", title: "成品校验（哈希/结构/版本/摘要/语法/包=仓库）", cmd: ["scripts/verify-release.mjs"] },
  { id: "verify-negative", title: "校验器负例自测（7 类退出码 0/2/3/4/5/6/7）", cmd: ["scripts/verify-release.selftest.mjs"] },
  { id: "smoke", title: "只读宿主冒烟（结构 + import 白名单 + 静态边界）", cmd: ["scripts/smoke-host.mjs"] },
  { id: "privacy", title: "发布完整性与隐私双向审计", cmd: ["scripts/release-audit.mjs"] },
  { id: "tests", title: `全量单元/契约测试（${testFiles.length} 个文件）`, cmd: ["--test", ...testFiles] },
];

const PENDING_ON_DEVICE = [
  "插件管理器识别、安装与引擎重启",
  "真实 Cordis 4.1 环境的 6 个 seam 探测（/selftest.ok、tested.dsh 版本字符串）",
  "真实宿主 systemPrompt 组装下 promptVariant / skillLibraryChars 的实际生效与字符数",
  "真实 SSE/流式分块下占位符跨 chunk 还原、streamingProbe 的前缀中止与透传行为",
  "agent/pre-step、tools/execute、continue-retry 的真实事件载荷形状",
  "宿主禁用/启用（profile manifest、patch 行、plugin-manager/changed）与无重启恢复",
  "toggle/settings/status/custom-skills 在 DSH_IOS_DATA 的写入与重启持久性",
  "首 token 延迟、内存占用、长会话稳定性",
  "模型交付质量（skillLibraryChars 0 vs 4000/8000 的离线 A/B 尚未执行与评分）",
  "卸载后 llm 原型、listener、route、timer 的真实清理",
];

const releaseBefore = snapshotRelease();
const results = [];
let testCounts = null;

for (const step of steps) {
  const started = Date.now();
  const cmdArgs = step.cmd[0] === "--test" ? [step.cmd[0], ...step.cmd.slice(1)] : [path.join(PLUGIN_DIR, step.cmd[0]), ...step.cmd.slice(1)];
  const run = spawnSync(process.execPath, cmdArgs, {
    cwd: PLUGIN_DIR,
    encoding: "utf8",
    env: { ...process.env, IRON_PURGE_ACCEPTANCE_CHILD: "1" },
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${run.stdout || ""}\n${run.stderr || ""}`;
  const lines = output.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // E2: exit code 0 alone is NOT a pass. Output markers and consistent counts
  // are required by validateStep (see acceptance-lib.mjs).
  const verdict = validateStep(step.id, run.status === null ? -1 : run.status, output);
  const summary = (verdict.summary || lines[lines.length - 1] || "").slice(0, 160);
  results.push({ id: step.id, title: step.title, pass: verdict.ok, exit: run.status === null ? -1 : run.status, ms: Date.now() - started, summary, reason: verdict.reason || "", counts: verdict.counts || null });
  if (step.id === "tests") testCounts = verdict.counts || null;
}

// ---- F2: test-file baseline -------------------------------------------------
const baselineCheck = validateTestBaseline(baseline, testFilesWithExt);
results.push({
  id: "test-baseline",
  title: "测试基线（文件存在 / 无未登记文件 / 变更记录有原因）",
  pass: baselineCheck.ok,
  exit: baselineCheck.ok ? 0 : 1,
  ms: 0,
  summary: baselineCheck.ok ? baselineCheck.summary : baselineCheck.reason,
  reason: baselineCheck.reason || "",
  counts: null,
});

// ---- F2: parsed test count must equal the recorded baseline ------------------
if (testCounts && baseline && Number.isInteger(baseline.totalTests)) {
  const testsResult = results.find((r) => r.id === "tests");
  const countVerdict = validateTestCount(testCounts, baseline);
  if (!countVerdict.ok && testsResult) {
    testsResult.pass = false;
    testsResult.reason = countVerdict.reason;
  }
}

// ---- F1: release artifacts must be identical before and after ----------------
const releaseAfter = snapshotRelease();
const releaseUnchanged = JSON.stringify(releaseBefore) === JSON.stringify(releaseAfter);
results.push({
  id: "release-integrity",
  title: "发布归档不可变性（acceptance 前后 release/*.zip 与 SHA256SUMS 不变）",
  pass: releaseUnchanged,
  exit: releaseUnchanged ? 0 : 1,
  ms: 0,
  summary: releaseUnchanged ? `${Object.keys(releaseBefore.zips).length} release archives + SHA256SUMS unchanged (sha256 ${(releaseBefore.sumsSha256 || "").slice(0, 12)}…)` : "release artifacts changed during acceptance run",
  reason: releaseUnchanged ? "" : "release/ changed during acceptance; refusing to treat this run as valid",
  counts: null,
});

const failed = results.filter((r) => !r.pass).length;
const testSummary = testCounts
  ? {
      declared: testCounts.tests, executed: testCounts.executed, pass: testCounts.pass, fail: testCounts.fail,
      skipped: testCounts.skipped, cancelled: testCounts.cancelled, todo: testCounts.todo,
      baselineTotalTests: baseline && Number.isInteger(baseline.totalTests) ? baseline.totalTests : null,
      baselineMatch: !!(baseline && Number.isInteger(baseline.totalTests) && testCounts.tests === baseline.totalTests),
      verdict: "derived from node:test summary; a pass requires fail=0, skipped=0, cancelled=0, todo=0, pass=tests=executed, and tests === baseline.totalTests",
    }
  : { declared: null, executed: 0, pass: 0, fail: 0, skipped: 0, cancelled: 0, todo: 0, baselineTotalTests: baseline?.totalTests ?? null, baselineMatch: false, verdict: "tests step produced no parseable summary — counted as failure" };

const report = {
  schema: 2,
  generatedAt: new Date().toISOString(),
  pluginVersion: PKG.version,
  node: process.version,
  environment: "simulated-host (fake Cordis context) + static checks; no real Fish Pocket device, no model call, no network",
  simulatedRegression: { total: results.length, passed: results.length - failed, failed, steps: results },
  testSummary,
  testBaseline: {
    file: "test/test-baseline.json",
    totalTests: baseline && Number.isInteger(baseline.totalTests) ? baseline.totalTests : null,
    testFiles: testFilesWithExt.length,
    ok: baselineCheck.ok,
    missing: baselineCheck.missing,
    unexpected: baselineCheck.unexpected,
    changeLogEntries: Array.isArray(baseline?.changeLog) ? baseline.changeLog.length : 0,
  },
  releaseIntegrity: { before: releaseBefore, after: releaseAfter, unchanged: releaseUnchanged },
  totals: { stepsPlanned: steps.length + 2, stepsExecuted: results.length, stepsPassed: results.length - failed, stepsFailed: failed, tests: testSummary },
  pendingOnDevice: PENDING_ON_DEVICE,
  realDeviceVerdict: failed === 0 ? "simulated regression passed; real-device verification still pending (see docs/DEVICE-CHECKLIST.md)" : "simulated regression has failures; do not proceed to real device yet",
};
const outFile = path.join(REPO_DIR, "bench", `acceptance-${PKG.version}.json`);
if (!noWrite) {
  try { fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`, "utf8"); } catch { /* best effort */ }
}

if (jsonOut) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  console.log(`acceptance · ${PKG.version} · ${report.environment}`);
  for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(18)} ${String(r.ms).padStart(6)} ms  ${r.summary}`);
  console.log(`tests: declared ${testSummary.declared} | executed ${testSummary.executed} | pass ${testSummary.pass} | fail ${testSummary.fail} | skipped ${testSummary.skipped} | baseline ${testSummary.baselineTotalTests} | match ${testSummary.baselineMatch}`);
  console.log(`release: archives ${Object.keys(releaseBefore.zips).length}, unchanged=${releaseUnchanged}`);
  console.log(`steps: ${results.length - failed}/${results.length} passed; pending-on-device items: ${PENDING_ON_DEVICE.length}`);
  if (!noWrite) console.log(`written: ${outFile.replace(/\\/g, "/")}`);
}
process.exit(failed === 0 ? 0 : 1);
