// G1 tests: skill catalog ↔ bundled resource consistency, invalid-entry detection,
// and resource integrity (frontmatter, body size, licenses, prompt resources).
// Regression: the catalog used to list pentest/offensive-sqli (no such file),
// so device status reported total 53 / available 52 while 52 files existed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { skillLibrarySnapshot, skillCatalogAudit } from "../vendor/skill-library.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const SKILLS_DIR = path.join(PLUGIN_DIR, "skills");

function skillFiles() {
  const out = [];
  for (const dir of ["reverse", "crack", "pentest", "redteam"]) {
    for (const file of fs.readdirSync(path.join(SKILLS_DIR, dir)).filter((f) => f.endsWith(".md")).sort()) {
      out.push({ dir, file, full: path.join(SKILLS_DIR, dir, file), rel: `${dir}/${file}` });
    }
  }
  return out;
}

test("G1: catalog audit — catalog entries and bundled files are consistent (52/52, no missing/orphan/duplicate)", () => {
  const audit = skillCatalogAudit();
  assert.equal(audit.ok, true, JSON.stringify(audit));
  assert.equal(audit.total, 52);
  assert.equal(audit.available, 52);
  assert.deepEqual(audit.missing, [], "no catalog entry may point to a missing file");
  assert.deepEqual(audit.orphans, [], "no bundled skill file may be absent from the catalog");
  assert.deepEqual(audit.duplicates, []);
  assert.equal(audit.missing.includes("pentest/offensive-sqli"), false, "the stale catalog entry was removed");

  const snap = skillLibrarySnapshot();
  assert.equal(snap.total, 52);
  assert.equal(snap.available, 52);
  assert.equal(snap.total, snap.available, "total must equal available when every catalog entry exists");

  const byDir = {};
  for (const s of skillFiles()) byDir[s.dir] = (byDir[s.dir] || 0) + 1;
  assert.deepEqual(byDir, { reverse: 8, crack: 8, pentest: 13, redteam: 23 });
  assert.equal(Object.values(byDir).reduce((a, b) => a + b, 0), audit.total);
  for (const mode of snap.modes) {
    for (const name of [...mode.core_skills, ...mode.boost_skills]) {
      assert.ok(fs.existsSync(path.join(SKILLS_DIR, mode.id, `${name}.md`)) || fs.existsSync(path.join(SKILLS_DIR, "redteam", `${name}.md`)), `mode ${mode.id} references existing skill ${name}`);
    }
  }
});

test("G1: every bundled skill resource is complete (frontmatter name/description/whenToUse + non-trivial body)", () => {
  const files = skillFiles();
  assert.equal(files.length, 52);
  for (const { dir, file, full } of files) {
    const raw = fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "");
    const name = file.replace(/\.md$/, "");
    assert.ok(raw.length >= 200, `${dir}/${file} is unexpectedly small (${raw.length} chars)`);
    const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
    assert.ok(fm, `${dir}/${file} must start with YAML frontmatter`);
    const head = fm[1];
    const body = fm[2].trim();
    assert.match(head, new RegExp(`^name:\\s*${name}\\s*$`, "m"), `${dir}/${file}: frontmatter name matches the file`);
    const desc = /^description:\s*(.+)$/m.exec(head);
    const when = /^whenToUse:\s*(.+)$/m.exec(head);
    assert.ok(desc && desc[1].trim().length >= 6, `${dir}/${file}: description present`);
    assert.ok(when && when[1].trim().length >= 6, `${dir}/${file}: whenToUse present`);
    assert.ok(body.length >= 120, `${dir}/${file}: body has substantive content (${body.length} chars)`);
  }
});

test("G1: companion resources are present and non-empty (5 license texts, default prompt, 3 variants, knowledge cards module)", () => {
  const licDir = path.join(SKILLS_DIR, "THIRD-PARTY-LICENSES");
  const lic = fs.readdirSync(licDir).filter((f) => f.endsWith(".txt"));
  assert.equal(lic.length, 5);
  for (const f of lic) assert.ok(fs.readFileSync(path.join(licDir, f), "utf8").trim().length >= 500, `${f} non-trivial`);
  assert.ok(fs.readFileSync(path.join(PLUGIN_DIR, "default-prompt.md"), "utf8").trim().length > 200, "default prompt present");
  for (const v of ["base.md", "code.md", "concise.md"]) {
    assert.ok(fs.statSync(path.join(PLUGIN_DIR, "variants", v)).size > 100, `variant ${v} present and non-empty`);
  }
  assert.ok(fs.statSync(path.join(PLUGIN_DIR, "knowledge.mjs")).size > 1000, "knowledge cards module present");
});
