// Pure validation helpers for the acceptance orchestrator (E2).
// They turn raw command output into an explicit verdict so a step can never be
// counted as "passed" merely because it exited 0. Tests import this module
// directly (including synthetic "fake pass" outputs).

/** Parse the summary lines printed by Node's test runner (spec reporter or TAP-like "#"). */
export function parseNodeTestSummary(output) {
  const text = String(output || "");
  const grab = (label) => {
    const m = new RegExp(`^\\s*(?:ℹ|#)\\s*${label}\\s+(\\d+)\\s*$`, "m").exec(text);
    return m ? Number(m[1]) : null;
  };
  const tests = grab("tests");
  const pass = grab("pass");
  const fail = grab("fail");
  const skipped = grab("skipped");
  if ([tests, pass, fail, skipped].some((v) => v === null)) return null;
  const cancelled = grab("cancelled") ?? 0;
  const todo = grab("todo") ?? 0;
  return { tests, pass, fail, skipped, cancelled, todo, executed: tests - skipped };
}

/**
 * Validate one acceptance step. `status` is the process exit code, `output` is
 * stdout+stderr. Returns { ok, reason, summary, counts? }.
 */
export function validateStep(id, status, output) {
  const out = String(output || "");
  if (status !== 0) return { ok: false, reason: `non-zero exit: ${status}`, summary: out.trim().split(/\r?\n/).filter(Boolean).pop() || "" };
  const bad = (reason, extra = {}) => ({ ok: false, reason, summary: "", ...extra });

  if (id === "syntax") {
    const m = /syntax-check: (\d+)\/(\d+) files OK/.exec(out);
    if (!m) return bad("syntax-check summary not found");
    if (Number(m[1]) !== Number(m[2]) || Number(m[1]) === 0) return bad(`syntax counts inconsistent: ${m[1]}/${m[2]}`);
    return { ok: true, reason: "", summary: m[0] };
  }
  if (id === "pack") {
    if (!/^(?:packed|verify-build)\s*:/m.test(out)) return bad("pack/verify-build marker missing");
    const m = /^sha256\s*:\s*[0-9a-f]{64}\s*$/m.exec(out);
    if (!m) return bad("sha256 line missing");
    if (!/(?:sums\s*:\s*release\/SHA256SUMS updated|matches immutable release archive)/.test(out)) return bad("immutability result marker missing");
    return { ok: true, reason: "", summary: m[0].trim() };
  }
  if (id === "verify") {
    if (!/verify-release: PASS/.test(out)) return bad("verify-release: PASS missing");
    const m = /repo\s*:\s*(\d+)\/(\d+) archive files byte-identical/.exec(out);
    if (!m) return bad("repo byte-identical line missing");
    if (Number(m[1]) !== Number(m[2]) || Number(m[1]) === 0) return bad(`repo comparison incomplete: ${m[1]}/${m[2]}`);
    return { ok: true, reason: "", summary: m[0].trim() };
  }
  if (id === "verify-negative") {
    if (!/verify-release selftest: all cases passed/.test(out)) return bad("negative selftest pass marker missing");
    const classes = new Set([...out.matchAll(/expected exit (\d+), got (\d+)/g)].filter((m) => m[1] === m[2]).map((m) => m[1]));
    const required = ["0", "2", "3", "4", "5", "6", "7"];
    const missing = required.filter((c) => !classes.has(c));
    if (missing.length) return bad(`negative classes missing: ${missing.join(",")}`);
    return { ok: true, reason: "", summary: `${classes.size} exit-code classes verified (0/2/3/4/5/6/7)` };
  }
  if (id === "smoke") {
    if (!/structure:\s+OK/.test(out) || !/imports\s*:\s+OK/.test(out)) return bad("smoke OK lines missing");
    return { ok: true, reason: "", summary: "structure OK + imports OK" };
  }
  if (id === "privacy") {
    if (!/release-audit: PASS/.test(out)) return bad("release-audit: PASS missing");
    const m = /privacy:\s+scanned\s+(\d+)\s+text files[^\n]*0 local-path or secret-pattern hits/.exec(out);
    return { ok: true, reason: "", summary: m ? `scanned ${m[1]} text files, 0 hits` : "release-audit PASS" };
  }
  if (id === "tests") {
    const counts = parseNodeTestSummary(out);
    if (!counts) return bad("node:test summary not parseable (tests/pass/fail/skipped)");
    if (counts.tests <= 0) return bad("no tests were run (tests=0)");
    if (counts.fail !== 0) return bad(`${counts.fail} test(s) failed`, { counts });
    if (counts.skipped !== 0) return bad(`${counts.skipped} test(s) skipped — expected 0`, { counts });
    if (counts.cancelled > 0) return bad(`${counts.cancelled} test(s) cancelled`, { counts });
    if (counts.todo > 0) return bad(`${counts.todo} todo test(s) present`, { counts });
    if (counts.pass !== counts.tests) return bad(`pass(${counts.pass}) != tests(${counts.tests})`, { counts });
    if (counts.executed !== counts.pass) return bad(`executed(${counts.executed}) != pass(${counts.pass})`, { counts });
    return {
      ok: true, reason: "",
      summary: `declared=${counts.tests} executed=${counts.executed} pass=${counts.pass} fail=${counts.fail} skipped=${counts.skipped}`,
      counts,
    };
  }
  return bad(`unknown step id: ${id}`);
}

/**
 * Validate the test-file/quantity baseline (F2). `baseline` comes from
 * test/test-baseline.json, `actualFiles` is the sorted list of *.test.mjs
 * basenames currently on disk. Deletions, unregistered additions and missing
 * change-log reasons are rejected; the exact total count is compared to the
 * parsed node:test summary by the acceptance orchestrator.
 */
export function validateTestBaseline(baseline, actualFiles = []) {
  const empty = { missing: [], unexpected: [], summary: "" };
  if (!baseline || typeof baseline !== "object") return { ok: false, reason: "test/test-baseline.json missing or invalid", ...empty };
  if (!Number.isInteger(baseline.totalTests) || baseline.totalTests < 1) return { ok: false, reason: "baseline.totalTests must be a positive integer", ...empty };
  if (!Array.isArray(baseline.testFiles) || baseline.testFiles.length === 0) return { ok: false, reason: "baseline.testFiles missing or empty", ...empty };
  const declared = baseline.testFiles.map(String);
  const actual = new Set((Array.isArray(actualFiles) ? actualFiles : []).map(String));
  const missing = declared.filter((f) => !actual.has(f));
  const unexpected = [...actual].filter((f) => !declared.includes(f));
  if (missing.length) return { ok: false, reason: `test file(s) missing vs baseline: ${missing.join(", ")} — restore them or update test/test-baseline.json with a reason`, missing, unexpected, summary: "" };
  if (unexpected.length) return { ok: false, reason: `unregistered test file(s): ${unexpected.join(", ")} — add them to test/test-baseline.json (with a changeLog reason) after review`, missing, unexpected, summary: "" };
  const log = Array.isArray(baseline.changeLog) ? baseline.changeLog : [];
  if (log.length === 0 || log.some((entry) => !entry || typeof entry.reason !== "string" || !entry.reason.trim())) {
    return { ok: false, reason: "baseline.changeLog must record a non-empty reason for test changes", missing, unexpected, summary: "" };
  }
  return { ok: true, reason: "", missing, unexpected, summary: `${declared.length} test files; baseline totalTests=${baseline.totalTests}; changeLog entries=${log.length}` };
}

/**
 * Compare the parsed node:test total with the recorded baseline (F2).
 * A decrease is an integrity failure; an increase must be recorded explicitly
 * in test/test-baseline.json (with a changeLog reason) before it is accepted.
 */
export function validateTestCount(testCounts, baseline) {
  if (!testCounts || !Number.isInteger(testCounts.tests)) return { ok: false, reason: "no parsed node:test summary to compare with the baseline" };
  if (!baseline || !Number.isInteger(baseline.totalTests)) return { ok: false, reason: "baseline.totalTests missing" };
  if (testCounts.tests < baseline.totalTests) return { ok: false, reason: `test count decreased: ${testCounts.tests} < baseline ${baseline.totalTests}` };
  if (testCounts.tests > baseline.totalTests) return { ok: false, reason: `test count increased to ${testCounts.tests} vs baseline ${baseline.totalTests}; update test/test-baseline.json with a changeLog reason` };
  return { ok: true, reason: "" };
}
