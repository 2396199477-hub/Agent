#!/usr/bin/env node
// Negative/positive self-test for scripts/verify-release.mjs.
// Builds mutated copies of the current release archive in os.tmpdir() (store
// method only, zero third-party deps) and asserts the documented exit codes:
//   0 good · 2 corrupt hash · 3 missing file · 4 version/folder drift ·
//   5 unexpected file · 6 syntax error · 7 archive differs from repo plugin dir
// Usage: node scripts/verify-release.selftest.mjs [zipPath]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, "..");
const REPO_DIR = path.resolve(PLUGIN_DIR, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const zipArg = process.argv[2];
const zipPath = zipArg ? path.resolve(zipArg) : path.join(REPO_DIR, "release", `${pkg.name}-${pkg.version}.zip`);
const verifyScript = path.join(HERE, "verify-release.mjs");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compSize);
    entries.set(name, method === 8 ? zlib.inflateRawSync(compressed) : Buffer.from(compressed));
  }
  return entries;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Store-only writer: enough for test fixtures, no compression differences.
function writeZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of [...entries.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); local.writeUInt16LE(0, 10); local.writeUInt16LE(0x5a21, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(0x031e, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(0, 10); cd.writeUInt16LE(0, 12); cd.writeUInt16LE(0x5a21, 14);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28); cd.writeUInt16LE(0, 30); cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34); cd.writeUInt16LE(0, 36); cd.writeUInt32LE(0, 38); cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE([...entries.keys()].length, 8); eocd.writeUInt16LE([...entries.keys()].length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, cdBuf, eocd]);
}

const goodEntries = readZip(fs.readFileSync(zipPath));
const outer = `iron-purge-fish-pocket-${pkg.version}`;
const pluginPrefix = `${outer}/${pkg.name}/`;
const clone = () => new Map([...goodEntries.entries()].map(([k, v]) => [k, Buffer.from(v)]));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iron-purge-verify-selftest-"));
const sumsLines = [];
let failed = 0;

function runCase(name, zipName, bytes, expectedCode, { sumsBytes } = {}) {
  const file = path.join(tmp, zipName);
  fs.writeFileSync(file, bytes);
  const sums = sumsBytes ?? `${sha256(bytes)}  ${zipName}\n`;
  const sumsFile = path.join(tmp, `${zipName}.sums`);
  fs.writeFileSync(sumsFile, sums, "utf8");
  const result = spawnSync(process.execPath, [verifyScript, file, "--sums", sumsFile, "--json"], { encoding: "utf8" });
  const ok = result.status === expectedCode;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: expected exit ${expectedCode}, got ${result.status}`);
  if (!ok) {
    failed += 1;
    console.log(String(result.stdout || "").slice(0, 400));
    console.log(String(result.stderr || "").slice(0, 400));
  }
}

try {
  const good = fs.readFileSync(zipPath);
  runCase("good archive", "good.zip", good, 0);

  const corrupt = Buffer.from(good);
  corrupt[Math.floor(corrupt.length / 2)] ^= 0xff;
  runCase("corrupt byte", "corrupt.zip", corrupt, 2, { sumsBytes: `${sha256(good)}  corrupt.zip\n` });

  {
    const entries = clone();
    entries.delete(`${pluginPrefix}cordis.patch.yml`);
    runCase("missing cordis.patch.yml", "missing.zip", writeZip(entries), 3);
  }
  {
    const entries = new Map();
    for (const [name, data] of clone()) entries.set(name.replace(outer, "iron-purge-fish-pocket-0.0.0"), data);
    runCase("folder/version drift", "drift.zip", writeZip(entries), 4);
  }
  {
    const entries = clone();
    entries.set(`${pluginPrefix}evil.txt`, Buffer.from("unexpected"));
    runCase("unexpected file", "extra.zip", writeZip(entries), 5);
  }
  {
    const entries = clone();
    const broken = Buffer.from("export const = ;\n", "utf8");
    entries.set(`${pluginPrefix}index.mjs`, broken);
    const manifest = entries.get(`${pluginPrefix}MANIFEST-SHA256.txt`).toString("utf8")
      .replace(/^[0-9a-f]{64}  index\.mjs$/m, `${sha256(broken)}  index.mjs`);
    entries.set(`${pluginPrefix}MANIFEST-SHA256.txt`, Buffer.from(manifest, "utf8"));
    runCase("syntax error with matching manifest", "syntax.zip", writeZip(entries), 6);
  }
  {
    // exit 7: good archive, but the plugin dir it is compared against drifted.
    const copy = path.join(tmp, "repo-drift");
    fs.cpSync(PLUGIN_DIR, copy, { recursive: true });
    fs.appendFileSync(path.join(copy, "knowledge.mjs"), "\n// drift after packing (selftest)\n");
    const goodCopy = path.join(tmp, "good-repo.zip");
    fs.writeFileSync(goodCopy, good);
    const sums7 = path.join(tmp, "good-repo.zip.sums");
    fs.writeFileSync(sums7, `${sha256(good)}  good-repo.zip\n`, "utf8");
    const result = spawnSync(process.execPath, [verifyScript, goodCopy, "--sums", sums7, "--plugin-dir", copy, "--json"], { encoding: "utf8" });
    const ok = result.status === 7;
    console.log(`${ok ? "PASS" : "FAIL"} archive differs from repo plugin dir: expected exit 7, got ${result.status}`);
    if (!ok) {
      failed += 1;
      console.log(String(result.stdout || "").slice(0, 400));
      console.log(String(result.stderr || "").slice(0, 400));
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failed === 0 ? "verify-release selftest: all cases passed" : `verify-release selftest: ${failed} case(s) FAILED`);
process.exit(failed === 0 ? 0 : 1);
