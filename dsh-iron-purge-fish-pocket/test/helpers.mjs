// Shared test helpers: minimal Cordis context, fake LLM, temp dirs, stream tools.
// Everything here is self-written and only touches os.tmpdir().
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import IronPurge from "../index.mjs";

export function makeTempDir(prefix = "iron-purge-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function rmDir(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
}

export function makeLlm() {
  class BaseLlm {
    constructor() {
      this.calls = [];
      this.streamCalls = [];
    }
    // eslint-disable-next-line require-yield
    async *streamWithRegistration(options) {
      this.calls.push(options);
      yield { type: "text-delta", text: "ok" };
    }
    // eslint-disable-next-line require-yield
    async *stream(options) {
      this.streamCalls.push(options);
      yield { type: "text-delta", text: "ok" };
    }
  }
  return new BaseLlm();
}

export function fakeCtx() {
  const state = {
    effects: [],
    listeners: [],
    routes: [],
    warnings: [],
    sectionRegistrations: [],
    llm: null,
    systemPrompt: null,
    disposedEffects: 0,
  };
  const ctx = {
    get systemPrompt() { return state.systemPrompt; },
    get llm() { return state.llm; },
    logger: { warn: (message) => state.warnings.push(String(message)) },
    effect(fn, label = "") {
      const dispose = fn();
      const rec = { label, dispose, done: false };
      state.effects.push(rec);
      return () => { if (!rec.done) { rec.done = true; state.disposedEffects += 1; try { dispose?.(); } catch { /* ignore */ } } };
    },
    on(event, handler, opts) {
      const rec = { event, handler, opts, disposed: false };
      state.listeners.push(rec);
      return () => { rec.disposed = true; };
    },
    inject(_deps, cb) {
      const pctx = {
        llm: state.llm,
        systemPrompt: state.systemPrompt,
        effect: ctx.effect,
        on: ctx.on,
        get: (key) => (key === "llm" ? state.llm : key === "systemPrompt" ? state.systemPrompt : null),
      };
      try { cb(pctx); } catch (error) { state.warnings.push(`inject error: ${String(error?.stack || error)}`); }
    },
    connection: {
      fetch: {
        register(spec) {
          state.routes.push(spec);
          return () => { spec.__disposed = true; };
        },
      },
    },
    tools: { register() { return () => {}; } },
  };
  state.ctx = ctx;
  return state;
}

export function installSystemPrompt(state) {
  state.systemPrompt = {
    section(spec) {
      const rec = { spec, disposed: false };
      state.sectionRegistrations.push(rec);
      return () => { rec.disposed = true; };
    },
  };
}

export function makePlugin({ state = fakeCtx(), home = makeTempDir(), profileDir = "", config = {} } = {}) {
  state.llm = state.llm ?? makeLlm();
  if (!state.systemPrompt) installSystemPrompt(state);
  const plugin = new IronPurge(state.ctx, { home, profileDir, ...config });
  return { state, plugin, home };
}

export function disposePlugin(state) {
  for (const rec of state.effects) {
    if (rec.done) continue;
    rec.done = true;
    state.disposedEffects += 1;
    try { rec.dispose?.(); } catch (error) { state.warnings.push(`dispose error: ${error?.message || error}`); }
  }
}

export async function collect(stream) {
  const out = [];
  for await (const chunk of stream) out.push(chunk);
  return out;
}

export function readStatusFile(home) {
  return JSON.parse(fs.readFileSync(path.join(home, "status.json"), "utf8"));
}

export function findRoute(state, method, pathname) {
  return state.routes.find((route) => route.path === pathname && route.methods.includes(method));
}

export async function callRoute(state, method, urlPath, { body, throwJson = false } = {}) {
  const [pathname] = urlPath.split("?");
  const route = findRoute(state, method, pathname);
  if (!route) throw new Error(`route not found: ${method} ${pathname}`);
  const response = await route.fetch({
    url: `http://localhost${urlPath}`,
    async json() {
      if (throwJson) throw new Error("invalid json");
      return body;
    },
  });
  return { status: response.status, body: await response.json() };
}

// Store-only zip writer for test fixtures (names → string|Buffer).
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

export function makeZip(files) {
  const entries = Object.entries(files).map(([name, content]) => [name, Buffer.isBuffer(content) ? content : Buffer.from(String(content), "utf8")]);
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of entries) {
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
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, cdBuf, eocd]);
}
