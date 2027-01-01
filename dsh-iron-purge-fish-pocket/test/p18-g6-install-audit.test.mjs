// G6 tests: install / upgrade / uninstall and old-version residue audit tool.
// Uses isolated temporary "device" layouts (plugins dir + profile package.json).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeTempDir, rmDir } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const AUDIT = path.join(PLUGIN_DIR, "scripts", "install-audit.mjs");

function runAudit(args) {
  const r = spawnSync(process.execPath, [AUDIT, ...args, "--json"], { cwd: PLUGIN_DIR, encoding: "utf8", timeout: 60000 });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not json */ }
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
}
function makeLayout() {
  const tmp = makeTempDir("iron-purge-g6-");
  const root = path.join(tmp, "plugins");
  fs.mkdirSync(root, { recursive: true });
  const active = path.join(root, PKG.name);
  fs.cpSync(PLUGIN_DIR, active, { recursive: true });
  const profile = path.join(tmp, "profile-package.json");
  fs.writeFileSync(profile, `${JSON.stringify({ [PKG.name]: `link:${active}` }, null, 2)}\n`, "utf8");
  return { tmp, root, active, profile };
}
const writeProfile = (profile, active) => fs.writeFileSync(profile, `${JSON.stringify(active ? { [PKG.name]: `link:${active}` } : {}, null, 2)}\n`, "utf8");
const addResidue = (root, dirName, version) => {
  const dir = path.join(root, dirName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), `${JSON.stringify({ name: PKG.name, version }, null, 2)}\n`, "utf8");
  return dir;
};

test("G6: clean install passes; upgrade leaves an old-version residue flagged with Chinese advice; removing residue returns to clean", () => {
  const l = makeLayout();
  try {
    let r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.state, "installed");
    assert.equal(r.json.installed, true);
    assert.equal(r.json.activeVersion, PKG.version);
    assert.deepEqual(r.json.residues, []);
    assert.deepEqual(r.json.problems, []);
    assert.match(r.json.diagnosis.join(" "), /安装状态正常/);

    // simulate an old version directory left behind (the real device once had "... 5" = fp.2)
    const residueDir = addResidue(l.root, `${PKG.name} 5`, "0.3.0-fp.2");
    r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 5, r.stdout);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.state, "installed", "linked active install is still recognised");
    assert.equal(r.json.residues.length, 1);
    assert.equal(r.json.residues[0].version, "0.3.0-fp.2");
    assert.ok(r.json.problems.some((p) => p.code === "OLD_VERSION_RESIDUE"));
    assert.ok(r.json.actions.some((a) => /删除上述残留目录/.test(a)), "Chinese cleanup advice present");
    assert.match(r.json.diagnosis.join(" "), /旧版本|残留/);

    fs.rmSync(residueDir, { recursive: true, force: true });
    r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(r.json.residues, []);
  } finally { rmDir(l.tmp); }
});

test("G6: version mismatch and broken active install are rejected with precise codes", () => {
  const l = makeLayout();
  try {
    let r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", "0.3.0-fp.99"]);
    assert.equal(r.status, 4, r.stdout);
    assert.ok(r.json.problems.some((p) => p.code === "VERSION_MISMATCH"));
    assert.match(r.json.diagnosis.join(" "), /当前生效版本不是期望的 0\.3\.0-fp\.99/);

    // broken install: required cordis.patch.yml missing
    fs.rmSync(path.join(l.active, "cordis.patch.yml"));
    r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    const missing = r.json.problems.find((p) => p.code === "MISSING_FILES");
    assert.ok(missing);
    assert.match(missing.message, /cordis\.patch\.yml/);
    assert.ok(r.json.actions.some((a) => /重新解压/.test(a)));

    // incomplete skill set (one skill removed) is detected as SKILLS_COUNT
    const l2 = makeLayout();
    try {
      const skillFile = path.join(l2.active, "skills", "pentest", "assessment-playbook.md");
      fs.rmSync(skillFile);
      r = runAudit(["--root", l2.root, "--profile", l2.profile, "--expect", PKG.version]);
      assert.equal(r.status, 3, r.stdout);
      assert.ok(r.json.problems.some((p) => p.code === "SKILLS_COUNT" && /51/.test(p.message)));
    } finally { rmDir(l2.tmp); }
  } finally { rmDir(l.tmp); }
});

test("G6: uninstall detection — dangling link is an error; clearing the link reports 'uninstalled' cleanly; multiple dirs without profile is ambiguous", () => {
  const l = makeLayout();
  try {
    fs.rmSync(l.active, { recursive: true, force: true });
    let r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    assert.equal(r.json.state, "uninstalled-with-dangling-link");
    assert.ok(r.json.problems.some((p) => p.code === "DANGLING_LINK"));
    assert.match(r.json.diagnosis.join(" "), /悬空链接/);

    writeProfile(l.profile, null);
    r = runAudit(["--root", l.root, "--profile", l.profile]);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.state, "uninstalled");
    assert.equal(r.json.installed, false);
    assert.match(r.json.diagnosis.join(" "), /未检测到已安装/);
  } finally { rmDir(l.tmp); }

  // ambiguous: two plugin-like dirs and no --profile
  const l2 = makeLayout();
  try {
    addResidue(l2.root, `${PKG.name} 5`, "0.3.0-fp.2");
    let r = runAudit(["--root", l2.root]);
    assert.equal(r.status, 5, r.stdout);
    assert.equal(r.json.state, "ambiguous");
    assert.ok(r.json.problems.some((p) => p.code === "AMBIGUOUS_INSTALL"));
    assert.match(r.json.diagnosis.join(" "), /请提供 --profile/);
    // with --profile, the linked dir is active and the other is a residue
    r = runAudit(["--root", l2.root, "--profile", l2.profile, "--expect", PKG.version]);
    assert.equal(r.status, 5, r.stdout);
    assert.equal(r.json.state, "installed");
    assert.equal(r.json.residues.length, 1);
    assert.ok(r.json.problems.some((p) => p.code === "OLD_VERSION_RESIDUE"));
  } finally { rmDir(l2.tmp); }
});

test("G6: usage errors exit 2 (missing root, bad root, bad profile)", () => {
  let r = runAudit([]);
  assert.equal(r.status, 2, r.stdout);
  assert.ok(r.json.problems.some((p) => p.code === "USAGE"));
  r = runAudit(["--root", path.join(makeTempDir(), "does-not-exist")]);
  assert.equal(r.status, 2);
  assert.ok(r.json.problems.some((p) => p.code === "BAD_ROOT"));
  const l = makeLayout();
  try {
    const badProfile = path.join(l.tmp, "bad-profile.json");
    fs.writeFileSync(badProfile, "{not json", "utf8");
    r = runAudit(["--root", l.root, "--profile", badProfile]);
    assert.equal(r.status, 2, r.stdout);
    assert.ok(r.json.problems.some((p) => p.code === "BAD_PROFILE"));
  } finally { rmDir(l.tmp); }
});

// ---- G6-R1/G6-R2 regression: complete runtime file coverage -----------------

test("G6-R1: missing top-level / prompt / variant / vendor runtime files are ALL reported (not only the legacy 7-file subset)", () => {
  const l = makeLayout();
  try {
    // Before the fix, install-audit only checked package.json, cordis.patch.yml,
    // index.mjs and 4 vendor files; all of the following were silently missed.
    const removed = ["status.mjs", "combat.mjs", "default-prompt.md", "variants/code.md", "variants/concise.md", "vendor/zero-refusal.js", "vendor/audit.js", "README.md", "LICENSE"];
    for (const rel of removed) fs.rmSync(path.join(l.active, rel));
    const r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    assert.equal(r.json.state, "installed");
    assert.equal(r.json.requiredFiles, 29, "audit checks the complete 29-file runtime/packaged set");
    const prob = r.json.problems.find((p) => p.code === "MISSING_FILES");
    assert.ok(prob, JSON.stringify(r.json.problems));
    for (const rel of removed) assert.ok(prob.message.includes(rel), `MISSING_FILES mentions ${rel}`);
    assert.ok(r.json.diagnosis.some((d) => /必要运行时文件/.test(d) || /安装不完整/.test(d)));
    assert.ok(r.json.actions.some((a) => /重新解压/.test(a)));
  } finally { rmDir(l.tmp); }
});

test("G6-R1: a runtime path that exists but is not a regular file is reported as NOT_FILES (exit 3)", () => {
  const l = makeLayout();
  try {
    fs.rmSync(path.join(l.active, "telemetry.mjs"));
    fs.mkdirSync(path.join(l.active, "telemetry.mjs"));
    const r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    const prob = r.json.problems.find((p) => p.code === "NOT_FILES");
    assert.ok(prob, JSON.stringify(r.json.problems));
    assert.match(prob.message, /telemetry\.mjs/);
    assert.ok(!r.json.problems.some((p) => p.code === "MISSING_FILES"), "a directory at the path is NOT reported as missing");
  } finally { rmDir(l.tmp); }
});

test("G6-R2: skill directory skew (total still 52) and missing skill directories are detected per directory", () => {
  const l = makeLayout();
  try {
    // Move one skill from reverse to pentest: total remains 52 but reverse=7, pentest=14.
    const src = path.join(l.active, "skills", "reverse");
    const dst = path.join(l.active, "skills", "pentest");
    const file = fs.readdirSync(src).find((f) => f.endsWith(".md"));
    fs.renameSync(path.join(src, file), path.join(dst, file));
    let r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    assert.ok(!r.json.problems.some((p) => p.code === "SKILLS_COUNT"), "total is still 52, so only per-directory check can catch this");
    const dirProb = r.json.problems.find((p) => p.code === "SKILLS_DIR_COUNT");
    assert.ok(dirProb, JSON.stringify(r.json.problems));
    assert.match(dirProb.message, /reverse 7\/8/);
    assert.match(dirProb.message, /pentest 14\/13/);
    assert.match(dirProb.message, /期望 reverse 8 \/ crack 8 \/ pentest 13 \/ redteam 23/);
  } finally { rmDir(l.tmp); }

  const l2 = makeLayout();
  try {
    // Remove an entire skill directory.
    fs.rmSync(path.join(l2.active, "skills", "redteam"), { recursive: true, force: true });
    let r = runAudit(["--root", l2.root, "--profile", l2.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    assert.ok(r.json.problems.some((p) => p.code === "SKILLS_COUNT" && /29/.test(p.message)));
    const dirProb = r.json.problems.find((p) => p.code === "SKILLS_DIR_COUNT");
    assert.ok(dirProb, JSON.stringify(r.json.problems));
    assert.match(dirProb.message, /redteam 目录缺失/);
  } finally { rmDir(l2.tmp); }
});

test("G6-R2: missing THIRD-PARTY-LICENSES directory or a missing license text is reported", () => {
  const l = makeLayout();
  try {
    fs.rmSync(path.join(l.active, "skills", "THIRD-PARTY-LICENSES"), { recursive: true, force: true });
    let r = runAudit(["--root", l.root, "--profile", l.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    let prob = r.json.problems.find((p) => p.code === "LICENSES_COUNT");
    assert.ok(prob, JSON.stringify(r.json.problems));
    assert.match(prob.message, /0（期望 5）/);
  } finally { rmDir(l.tmp); }

  const l2 = makeLayout();
  try {
    const licDir = path.join(l2.active, "skills", "THIRD-PARTY-LICENSES");
    const one = fs.readdirSync(licDir).find((f) => f.endsWith(".txt"));
    fs.rmSync(path.join(licDir, one));
    const r = runAudit(["--root", l2.root, "--profile", l2.profile, "--expect", PKG.version]);
    assert.equal(r.status, 3, r.stdout);
    const prob = r.json.problems.find((p) => p.code === "LICENSES_COUNT");
    assert.ok(prob);
    assert.match(prob.message, /4（期望 5）/);
  } finally { rmDir(l2.tmp); }
});
