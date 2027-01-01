// G4 tests: Fish Pocket host-version compatibility matrix, version comparison,
// compatibility classification and its exposure through probeSeams().
import test from "node:test";
import assert from "node:assert/strict";
import {
  TESTED_DSH, TESTED_POCKET, parseVersion, compareVersions,
  classifyHostCompat, describeCompatibility, probeSeams,
} from "../combat.mjs";

test("G4: compatibility declarations include the real-device verified Fish Pocket 1.2.6 plus declared 1.2.7/1.2.8", () => {
  assert.deepEqual([...TESTED_DSH], ["0.2.2-rc.5"]);
  assert.deepEqual([...TESTED_POCKET], ["1.2.6", "1.2.7", "1.2.8"]);
});

test("G4: version parsing and numeric comparison handle prefixes, suffixes and invalid inputs", () => {
  assert.deepEqual(parseVersion("1.2.6"), [1, 2, 6]);
  assert.deepEqual(parseVersion("v1.2.7-beta.1"), [1, 2, 7]);
  assert.equal(parseVersion("unknown"), null);
  assert.equal(parseVersion(null), null);
  assert.equal(compareVersions("1.2.6", "1.2.7"), -1);
  assert.equal(compareVersions("1.2.10", "1.2.9"), 1);
  assert.equal(compareVersions("1.2.8", "1.2.8"), 0);
  assert.equal(compareVersions("bad", "1.2.8"), null);
});

test("G4: classifyHostCompat distinguishes verified / untested-newer / untested-older / unknown", () => {
  const v126 = classifyHostCompat("pocket", "1.2.6");
  assert.equal(v126.status, "verified");
  assert.match(v126.message, /实测矩阵/);
  const newer = classifyHostCompat("pocket", "1.3.0");
  assert.equal(newer.status, "untested-newer");
  assert.match(newer.message, /高于已验证的最新版本/);
  const older = classifyHostCompat("pocket", "1.2.5");
  assert.equal(older.status, "untested-older");
  assert.match(older.message, /低于实测矩阵/);
  const sameLine = classifyHostCompat("pocket", "1.2.9");
  assert.equal(sameLine.status, "untested-newer");
  for (const missing of [null, undefined, "", "unknown", "未知", "n/a", "not-a-version"]) {
    const unknown = classifyHostCompat("pocket", missing);
    assert.equal(unknown.status, "unknown");
    assert.equal(unknown.observed, null);
    assert.match(unknown.message, /以 selftest/);
  }
  const dshOk = classifyHostCompat("dsh", "0.2.2-rc.5");
  assert.equal(dshOk.status, "verified");
  assert.equal(classifyHostCompat("dsh", "0.2.3").status, "untested-newer");
  // Same numeric triple with a different suffix is not in the matrix and not ordered by the numeric comparator.
  assert.equal(classifyHostCompat("dsh", "0.2.2-rc.4").status, "untested");
});

test("G4: describeCompatibility aggregates overall status and matches the matrix exposed by probeSeams", () => {
  assert.equal(describeCompatibility({}).overall, "unknown");
  assert.equal(describeCompatibility({ dshVersion: "0.2.2-rc.5", pocketVersion: "1.2.6" }).overall, "verified");
  assert.equal(describeCompatibility({ dshVersion: "0.2.2-rc.5", pocketVersion: "1.3.0" }).overall, "untested");
  assert.equal(describeCompatibility({ dshVersion: "0.2.2-rc.5" }).overall, "partial-unknown");
  const compat = describeCompatibility({ dshVersion: "0.2.2-rc.5", pocketVersion: "1.2.6" });
  assert.deepEqual(compat.matrix, { dsh: ["0.2.2-rc.5"], pocket: ["1.2.6", "1.2.7", "1.2.8"] });

  const plain = probeSeams({});
  assert.ok(plain.compat);
  assert.equal(plain.compat.overall, "unknown");
  assert.deepEqual(plain.compat.matrix.pocket, ["1.2.6", "1.2.7", "1.2.8"]);
  assert.deepEqual(plain.tested, { dsh: ["0.2.2-rc.5"], pocket: ["1.2.6", "1.2.7", "1.2.8"] });

  const reported = probeSeams({ ctx: null, dshVersion: "0.2.2-rc.5", pocketVersion: "1.2.6" });
  assert.equal(reported.compat.overall, "verified");
  assert.equal(reported.compat.pocket.status, "verified");
  assert.equal(reported.compat.dsh.status, "verified");
});
