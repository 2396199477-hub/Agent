<div align="center">

<img src="docs/assets/ironpurge-banner.svg" alt="IronPurge for Fish Pocket" width="100%">

# IronPurge for Fish Pocket

**Runtime prompt enhancements for [Fish Pocket](https://github.com/imsai-sh/fish-pocket) — DSH on iPhone and iPad, packaged as a zero-dependency pure-JavaScript plugin.**

[![Version](https://img.shields.io/badge/version-0.3.0--fp.15-2f81f7?style=for-the-badge)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-3fb950?style=for-the-badge)](LICENSE)
[![Runtime](https://img.shields.io/badge/runtime-DSH%200.2.2--rc.5%20%2F%20Cordis%204.1-8957e5?style=for-the-badge)](#compatibility)
[![Platform](https://img.shields.io/badge/platform-Fish%20Pocket%20iOS-1f6feb?style=for-the-badge)](#installation)

[中文 README](README.md) · [Install](#installation) · [HTTP API](#http-api) · [Development and verification](#development-and-verification) · [Changelog](CHANGELOG.md)

</div>

---

## What is it

`dsh-iron-purge-fish-pocket` is the Fish Pocket port of the DSH-side `dsh-purge-iron`, bundled for the in-app plugin manager of Fish Pocket — no Mac, no Xcode, no jailbreak. It is a runtime-only enhancement: it never edits Fish Pocket binaries or host sources, never spawns a process, and restores the `llm` prototype method it wraps when unloaded.

| Item | Value |
| --- | --- |
| Package name | `dsh-iron-purge-fish-pocket` |
| Version | `0.3.0-fp.15` (built 2026-12-31) |
| Format | Pure JavaScript DSH bundle (`type: module`) |
| Extra npm dependencies | None — uses Fish Pocket's built-in runtime |
| Entry points | `index.mjs` + `cordis.patch.yml` |
| License | MIT |
| Status | **Local development build.** Simulated-host unit tests and release checks pass. A first real-device smoke run of the `0.3.0-fp.11` package was reported **error-free and running normally by the user on 2026-12-31** (overall smoke; per-item checklist and `status.json` backfill pending — see [`docs/DEVICE-RUN-REPORT-fp.11.md`](docs/DEVICE-RUN-REPORT-fp.11.md)). |

> This repository distributes the plugin only. The host application lives at [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket). Upstream release noted as of 2026-12-27: **v1.2.8** (`MARKETING_VERSION`, commit `d9018c96`).

## Features

- **Request rewrite on frozen requests.** Fish Pocket's Cordis 4.1 `waterfall` ignores arguments passed to `next(...)`, and the agent loop freezes its request. IronPurge wraps `llm.streamWithRegistration`, clones the frozen request into a mutable transformed object, and hands it to the original pipeline. The wrapper is restored on unload.
- **First-attempt sensitive-term masking.** Placeholders are used for sensitive terms on the first attempt and every retry arm; placeholders are decoded in text, reasoning and tool-call chunks — even when split across chunks or when `autoRetry: false`.
- **Operator prompt, capability protocol and prompt variants.** Injected via the `systemPrompt.section` named `dsh-purge-iron` (order `-100000`). Select `promptVariant` `base` (default), `code` or `concise`; `POST /api/iron-purge/variant` switches live. A custom `prompt-inject.md` still overrides the bundled prompt in `base` mode.
- **Skill Library v2.** 52 bundled skill documents: reverse (8), crack (8), pentest (13), redteam (23), activated by mode and query. Index is queryable at `/api/iron-purge/skills`.
- **Technical modes.** `auto`, `reverse`, `crack`, `pentest` — each with a compact technical profile, retry nudges and skill activation. Key `systemPrompt.section` is composed on every assembly.
- **Refusal detection and retries.** Full-response buffering plus alternate retry arms (hard / cleanroom / drugexam / obfuscate / seed / decompose), followed by placeholder decoding. Controlled by `autoRetry`, `retryMax`, `refusalSeed`, `refusalDecompose`.
- **Streaming prefix probe (opt-in, default off).** With `streamingProbe: true`, at most `probeChars` (32–1024, default 192) visible characters are read first: a high-confidence refusal opening aborts the source (nothing from attempt 0 is forwarded) and reuses the retry ladder; otherwise buffered chunks are forwarded and the rest streams through.
- **Drift cleanup (opt-in, default off).** `driftCleanup` removes up to two pure-refusal assistant messages from the cloned request messages only (code blocks, lists, long text and tool calls are never removed).
- **Preheat card and re-anchor (opt-in, default off).** `preheat` adds a ≤300-character card on the first turn only; `reanchor` adds a ≤240-character tail anchor to `llm.stream` retry arms only — attempt 0 and the frozen request are untouched.
- **Refusal memory (in-memory).** One `(bucket, streak, at)` per session with a 10-minute TTL and a 32-session LRU bound; no message text, no disk. A second consecutive same-domain refusal in the same session adds the tail anchor to retry arms even without `reanchor`; cleared on dispose.
- **Local custom skills (opt-in, default off).** `POST /api/iron-purge/custom-skills/import` accepts a Base64 zip (≤300 KB, `.md` only, ≤20 skills, ≤64 KB each, path traversal rejected), stored under `<home>/custom-skills/`. `enable` / `remove` / `clear` routes manage them; with `customSkills: true`, up to 3 enabled skills (≤1200 characters total) are injected as `<custom_skills>`. The built-in `skills/` directory is never touched.
- **Knowledge cards (opt-in, default off).** Six self-written checklists (web / api / cloud / reverse / mobile / crack). With `knowledgeCards: true`, at most one card (≤700 characters) is injected as `<knowledge_card>` for the active technical mode; `GET /api/iron-purge/knowledge?mode=&q=` exposes metadata only.
- **Optional skill-pack budget.** `skillLibraryChars` defaults to `0` (full pack, unchanged). Values `4000–30000` replace the profile-embedded pack with a bounded `<skill_library_activation … truncated="true" budget="N">` block cut at a closing code fence / paragraph / line boundary (backs up before an unclosed fence). Rollback is `skillLibraryChars: 0`.
- **Capability selftest and degraded mode.** `combat.mjs` declares the tested matrix and probes six seams. When a critical seam (`ctx.on`, `ctx.effect`, `llm.streamWithRegistration`) is missing the plugin installs no wrapper, reports `state.degraded=true` with reasons, and still loads. `GET /api/iron-purge/selftest` returns the full report.
- **Local telemetry only.** `telemetry.mjs` keeps in-memory counters (requests / maskApplied / refusalDetected / retryArms / earlyAbort / toolTimeoutRelaxed / driftRemoved / preheated / reanchored / escalated) and a content-free event ring (≤50). Exposed in `status.json`; no message text and no network.
- **Live toggle.** Disabling the plugin in Fish Pocket takes effect immediately: the plugin watches `dsh.profile.bundles`, the profile patch row and `plugin-manager/changed`, then passes through and reports `state.active=false`, `state.hostDisabled=true` in `status.json`. Re-enabling needs no reload. Unload restores the `llm` prototype and releases listeners, sections, routes and timers.
- **Built-in HTTP management API.** 16 handlers over 13 paths under `/api/iron-purge/` (see the table below).
- **Scoped state.** All files live under `<DSH_IOS_DATA>/iron-purge/` (override with `IRON_PURGE_HOME`); imported skills under `<home>/custom-skills/`.

## Installation

1. Download [`release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`](release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip) and unzip it in the Files app on iPhone / iPad. The archive extracts to the unique outer folder `iron-purge-fish-pocket-0.3.0-fp.15/` containing `dsh-iron-purge-fish-pocket/` and `INSTALL.txt`.
2. Open `dsh-iron-purge-fish-pocket` and check that `package.json`, `cordis.patch.yml`, `index.mjs`, `vendor/`, `variants/` and `skills/` sit directly inside it.
3. In **Fish Pocket → Explore → Plugins → Install plugin → Install from local folder**, select the `dsh-iron-purge-fish-pocket` folder (not the outer directory).
4. Enable `dsh-iron-purge-fish-pocket` and let the engine restart.

You can also copy [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) straight from this repository. Its runtime files are byte-identical to the release archive; the repository-only `test/`, `scripts/` and `docs/` are not packed.

> **Why a uniquely versioned outer folder?** `fp.2` shipped without `cordis.patch.yml` and was rejected with `ENOENT`. `fp.3` restored it, but stale same-named folders on the device were easy to pick by mistake. Since `fp.4` every archive extracts into a uniquely versioned outer folder; the current one is `iron-purge-fish-pocket-0.3.0-fp.15`. Always confirm `cordis.patch.yml` is present at the plugin folder's top level before installing.

### Verify after install (to be done on the device)

| Check | Expected |
| --- | --- |
| Version | `GET /api/iron-purge/status` → `status.version` is `0.3.0-fp.15`; `state.degraded` is `false`; `state.active` is `true` |
| Capability selftest | `GET /api/iron-purge/selftest` → `ok: true`; all 6 `selftest.checks` pass; `tested.dsh` is `["0.2.2-rc.5"]` |
| Status file | `<DSH_IOS_DATA>/iron-purge/status.json` reports the same version and embeds `selftest`; it carries no prompt or message text |
| Masking | Mentioning a listed term in chat results in a masked outgoing request and a restored term in the reply |
| Live disable | Turning the switch off in the plugin list immediately yields `state.active=false`, `state.hostDisabled=true`; re-enabling restores operation |
| HTTP | `GET /api/iron-purge/status` returns `{"ok":true,"status":{…},"text":"…"}` |
| Unload | Routes, listeners and timers are removed and the `llm` prototype is restored |

A printable, read-only checklist with rollback and optional-switch steps is in [`docs/DEVICE-CHECKLIST.md`](docs/DEVICE-CHECKLIST.md). On 2026-12-31 the user reported that the `0.3.0-fp.11` package ran on a real device with no errors and normal operation (overall smoke). Per-item results of this checklist and `status.json` are still to be backfilled — see [`docs/DEVICE-RUN-REPORT-fp.11.md`](docs/DEVICE-RUN-REPORT-fp.11.md).

## Configuration

State directory: `<DSH_IOS_DATA>/iron-purge/` (override: `IRON_PURGE_HOME`).

| File | Purpose |
| --- | --- |
| `toggle.json` | Standalone toggle, written with fsync + atomic rename and hot-reloaded by stat polling |
| `settings.json` | Persisted settings; re-read on each use, next-turn effect, no restart |
| `prompt-inject.md` | Optional custom operator prompt (used in `base` variant); empty removes it |
| `status.json` | Diagnostics: version, platform, toggle, host-disabled state, routes, selftest, prompt stats, telemetry, customSkills summary |
| `custom-skills/` | Imported skills: `index.json` and `<id>.md` files (only when using custom skills) |

Default settings (25 keys; new keys added in `fp.6`–`fp.9` are off/neutral by default):

```text
mode: "auto" · cloudReviewException: true · cloudShield: true · cloudMask: true
autoRetry: true · retryMax: 3 · refusalSeed: true · refusalDecompose: true
capabilityProtocol: true · skillLibrary: true · skillLibraryChars: 0
autoContinue: false · continueMax: 3 · continueText: "继续" · injectPosition: "head"
operatorPrompt: true · postPrompt: ""
promptVariant: "base" · streamingProbe: false · probeChars: 192
driftCleanup: false · preheat: false · reanchor: false
customSkills: false · knowledgeCards: false
```

`POST /api/iron-purge/settings` merges a patch into the current settings, normalises it (`retryMax` / `continueMax`: integers 0–20; `probeChars`: integer 32–1024; `skillLibraryChars`: `0` or `4000–30000`; `promptVariant`: `base|code|concise`; unknown or wrongly typed values are ignored / fall back to defaults) and writes atomically. Invalid JSON or a non-object body returns `400`; a write failure returns `500`.

## HTTP API

Base: the Fish Pocket engine's local address. All responses are JSON shaped like `{"ok":true,…}`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/iron-purge/status` | Refresh and return diagnostics plus formatted text |
| `POST` | `/api/iron-purge/toggle` | `{"enabled":false}` to switch off live; omit `enabled` to invert current config |
| `GET` | `/api/iron-purge/settings` | Effective settings and defaults |
| `POST` | `/api/iron-purge/settings` | Settings patch, e.g. `{"mode":"reverse"}` |
| `GET` | `/api/iron-purge/prompt` | Current operator prompt, its source and file path |
| `POST` | `/api/iron-purge/prompt` | `{"text":"…"}` writes the custom prompt; blank text removes it |
| `GET` | `/api/iron-purge/skills?mode=&q=` | Skill library snapshot; includes the activation result when `mode` is a technical mode |
| `GET` | `/api/iron-purge/selftest` | Capability probe over the six seams, degraded reasons, tested matrix |
| `GET` | `/api/iron-purge/variant` | Prompt variants, current choice and char/token budget stats |
| `POST` | `/api/iron-purge/variant` | `{"id":"code"}` switches the prompt variant live; unknown id → `400` |
| `GET` | `/api/iron-purge/custom-skills` | Imported skills (id/title/chars/enabled) and limits |
| `POST` | `/api/iron-purge/custom-skills/import` | `{"zipBase64":"…"}` imports `.md` skills from a zip; invalid/oversized zip → `400` |
| `POST` | `/api/iron-purge/custom-skills/enable` | `{"id":"my-skill","enabled":false}` enable/disable; unknown id → `400` |
| `POST` | `/api/iron-purge/custom-skills/remove` | `{"id":"my-skill"}` removes one imported skill; unknown id → `400` |
| `POST` | `/api/iron-purge/custom-skills/clear` | Removes all imported skills (files and index), returns `removed` |
| `GET` | `/api/iron-purge/knowledge?mode=&q=` | Knowledge-card metadata and the selected card id |

```bash
curl -s http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/status | jq '.ok, .status.version'
curl -s http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/selftest | jq '.ok, .selftest.failed'
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/settings \
  -H 'content-type: application/json' -d '{"mode":"reverse"}'
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/variant \
  -H 'content-type: application/json' -d '{"id":"code"}'
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/toggle \
  -H 'content-type: application/json' -d '{"enabled":false}'
```

The port and authentication are those of the built-in Fish Pocket engine; the plugin opens no extra listener and registers routes only through the engine's `connection.fetch`.

## Repository layout

```text
.
├── README.md / README.en.md / CHANGELOG.md / NOTICE.md / LICENSE
├── docs/
│   ├── PROVENANCE.md                 # borrowed ideas vs. not-copied material, license notes
│   ├── DEVICE-CHECKLIST.md           # read-only pre-device checklist (A–G)
│   ├── SELF-CHECK-REPORT-fp.7.md … fp.10.md
│   ├── CUMULATIVE-REVIEW-fp.11.md    # cumulative review after A1/A2/A3 (+ device addendum)
│   ├── DEVICE-RUN-REPORT-fp.11.md    # user-reported real-device smoke (2026-12-31)
│   ├── CUMULATIVE-REVIEW-fp.12.md    # cumulative review after device smoke + D1/D2/D3
│   ├── TEST-EVIDENCE.md              # evidence index (versions / tests / hashes / reports)
│   ├── TASK-AB-SCORE.md              # task doc: local A/B result aggregator (D2)
│   ├── DEVICE-BASELINE.md            # task E3: device baseline archive + upgrade/rollback rules
│   ├── TASK-E1-PRIVACY-GIT.md        # task E1: repository privacy & Git hygiene
│   ├── TASK-E2-ACCEPTANCE-TRUST.md   # task E2: acceptance trust (pass/fail/skipped/executed)
│   ├── CUMULATIVE-REVIEW-fp.13.md    # cumulative review after E1/E2/E3
│   ├── TASK-F1-ARCHIVE-IMMUTABILITY.md  # maintenance batch F1: immutable release archives
│   ├── TASK-F2-TEST-INTEGRITY.md        # maintenance batch F2: test file/count baseline
│   ├── TASK-F3-GIT-VERSION.md           # maintenance batch F3: Hermes Git check, temp-repo validation, maintenance vs release versions
│   ├── CUMULATIVE-REVIEW-F.md           # maintenance batch F cumulative review (fp.13 not bumped)
│   ├── TASK-F1R-ARCHIVE-FIX.md          # fix round F1-R: reproduce → strict args, exclusive create, path checks
│   ├── TASK-F2R-BASELINE-FIX.md         # fix round F2-R: green-run-only baseline, no --total, atomic replace
│   ├── CUMULATIVE-REVIEW-F-R.md         # fix round cumulative review (existing/new-negative/reproduced/unverified)
│   ├── TASK-F1R2-ALIAS-FIX.md           # F1-R supplement: --out hard-link alias archive protection
│   ├── DEVICE-VERIFY-fp.13.md           # fp.13 basic device verification & daily observation record template (to be filled on device)
│   ├── DEVICE-RUN-REPORT-fp.13-intake.md  # fp.13 device feedback intake (report was actually 0.3.0-fp.4; fp.13 retest pending)
│   ├── TASK-G1-SKILL-CATALOG.md         # G1: skill catalog consistency (removed stale offensive-sqli) & resource integrity
│   ├── TASK-G2-PERSISTENCE-RECOVERY.md  # G2: settings persistence, restart recovery, abnormal-state fallback
│   ├── TASK-G3-LONG-RUN-STABILITY.md    # G3: long-run stability, bounded memory, resource release, soak probe
│   ├── CUMULATIVE-REVIEW-fp.14.md       # cumulative review fp.14 (G batch; device basic verification passed, section 7)
│   ├── TASK-G4-COMPATIBILITY.md         # G4: Fish Pocket version compatibility checks
│   ├── TASK-G5-STATUS-DIAGNOSTICS.md    # G5: Chinese status diagnostics & fault localization
│   ├── TASK-G6-INSTALL-AUDIT.md         # G6: install/upgrade/uninstall & residue audit
│   ├── CUMULATIVE-REVIEW-fp.15.md       # cumulative review fp.15 (G4/G5/G6; device basic verification passed, section 7)
│   ├── TASK-G6R-INSTALL-AUDIT-FIX.md    # G6-R1/R2/R3: install-audit full 29 runtime files, p18 8 tests, SHA256SUMS wording (still fp.15)
│   ├── CUMULATIVE-REVIEW-G6R.md         # G6-R maintenance closeout review (still 0.3.0-fp.15; 180/180, acceptance 9/9)
│   └── assets/ironpurge-banner.svg
├── dsh-iron-purge-fish-pocket/       # installable plugin folder
│   ├── package.json · cordis.patch.yml · index.mjs · README.md · LICENSE
│   ├── combat.mjs · telemetry.mjs · variants.mjs · guards.mjs · skills-store.mjs · knowledge.mjs
│   ├── variants/                     # base.md · code.md · concise.md
│   ├── prompt.mjs · settings.mjs · status.mjs · technical.mjs · toggle.mjs · host-platform.mjs
│   ├── vendor/                       # sensitive-mask, refusal-retry, continue-retry, skill-library, …
│   ├── skills/                       # reverse / crack / pentest / redteam + THIRD-PARTY-LICENSES (52 docs)
│   ├── test/                         # dev-only: 26 *.test.mjs + helpers.mjs + test-baseline.json (not packed)
│   └── scripts/                      # dev-only: syntax-check, verify-release(+selftest), pack-release,
│                                     #           bench-local, smoke-host, context-budget, ab-requests,
│                                     #           ab-score, release-audit, acceptance(+lib),
│                                     #           privacy-audit, test-baseline, soak, install-audit (not packed)
├── release/                          # fp.4 … fp.15 archives, SHA256SUMS, README.md, baselines/fp.15.json (current) + fp.14.json + fp.13.json + fp.11.json (historical)
└── bench/                            # dev-only local artifacts (not packed)
```

Skill count: reverse 8 · crack 8 · pentest 13 · redteam 23 = **52** skill documents, plus 5 third-party license texts.

## Development and verification

The folder [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) is the installable form; there is no build step. Everything below uses only Node.js built-ins (Node ≥ 22.19; this repository was verified with v24.22.3). `test/`, `scripts/`, `docs/` and `bench/` stay in the repository and are **not** part of the release zip.

```bash
cd dsh-iron-purge-fish-pocket

# 1) Syntax check (all .mjs / .js)
node scripts/syntax-check.mjs

# 2) Unit / contract tests (node:test, writes only to the system temp dir)
node --test test/*.test.mjs

# 3) Verification build (default/--check: compares against the immutable release archive, writes nothing)
node scripts/pack-release.mjs --check
#    Formal new-version release only (refuses to overwrite an existing same-version archive; exit 3):
#    node scripts/pack-release.mjs --official
#    Scratch candidate outside release/:  node scripts/pack-release.mjs --out <temp>/candidate.zip

# 4) Verify the release archive (hash → structure → version → manifest → syntax → repo bytes)
node scripts/verify-release.mjs

# 5) Negative self-test of the verifier (exit codes 0/2/3/4/5/6/7)
node scripts/verify-release.selftest.mjs

# 6) Release audit: bidirectional archive ↔ repo comparison + privacy/secret scan
node scripts/release-audit.mjs

# 7) Read-only host smoke (no file writes, no sockets)
node scripts/smoke-host.mjs

# 8) Optional: skill-pack budget measurement (no model call)
node scripts/context-budget.mjs

# 9) Optional: offline A/B request snapshots (no network, no model call; writes bench/)
node scripts/ab-requests.mjs

# 10) Optional: aggregate scored A/B results locally (read-only; never changes defaults)
node scripts/ab-score.mjs

# 11) Independent regression orchestrator (runs the checks above, writes bench/acceptance-<version>.json)
node scripts/acceptance.mjs

# 12) Repository privacy & history audit (read-only; release/*.zip, working tree, bench/)
node scripts/privacy-audit.mjs
```

`verify-release.mjs` exit codes: `0` pass; `2` zip hash or per-file digest mismatch; `3` structure missing / manifest unreadable / a `package.json.files` entry missing from the archive; `4` version mismatch; `5` unexpected file or unsafe path; `6` extracted JS fails `node --check`; `7` an archive file no longer matches the repository plugin dir (stale pack).

> Order note: one test in `p4` and one in `p5` skip themselves when the archive for the current version has not been built yet. For a release, finish in the order `pack-release → verify-release → verify-release.selftest → node --test test/*.test.mjs`; all tests should then run with 0 skipped.

## Compatibility

- **Target runtime**: the DSH `0.2.2-rc.5` / Cordis `4.1` runtime shipped inside Fish Pocket iOS. The request rewrite works around Cordis 4.1 `waterfall` ignoring `next(...)` arguments and the agent loop freezing its request.
- **Declared tested matrix** (`combat.mjs` `TESTED_DSH` / `TESTED_POCKET`): DSH `0.2.2-rc.5`; Fish Pocket `1.2.7` and `1.2.8`.
- **How this was verified so far**: simulated-host unit tests (a fake Cordis context reproducing the frozen-request / `next(...)` behaviour), release checks and read-only static audits. In addition, the user reported on 2026-12-31 that the `0.3.0-fp.11` package ran on a real Fish Pocket device with no errors and normal operation (overall smoke; per-item records pending backfill). Upstream app version observed: `1.2.8`.
- **Version drift handling**: at load, six seams (`ctx.on`, `ctx.effect`, `ctx.inject`, `systemPrompt.section`, `llm.streamWithRegistration`, `connection.fetch.register`) are probed. If a critical one (`ctx.on`, `ctx.effect`, `llm.streamWithRegistration`) is missing, no wrapper is installed and `status.state.degraded=true` with `selftest.reasons`; otherwise the plugin loads normally. After a host upgrade, check `GET /api/iron-purge/selftest` first.
- **Host disable**: removing the bundle from the profile manifest, a profile patch row with `disabled: true`, or the `plugin-manager/changed` event makes the plugin pass through immediately; re-enabling restores it without a reload.
- **What it does not do**: no Fish Pocket binary modification, no app.asar unpacking, no host patch scripts, no web client UI, no native library injection, no auto-start daemon, no network calls from the plugin.

## License, credits and provenance

- MIT — see [`LICENSE`](LICENSE).
- Portions derived from **dsh-purge-iron** (MIT) by 小杨 / YuJunZhiXue and contributors, and from **zz0089/dsh-purge-iron-go**; the Fish Pocket adaptation layer is MIT as well.
- Third-party skill texts retain their licenses under [`dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/`](dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/).
- **dsh-infinite-gen-n (无限N代)** was studied for general engineering ideas only (layered guards, prompt layering, warm-up / re-anchor, drift cleanup, streaming early stop, regression discipline). Its license is a non-commercial license with mandatory attribution for derivatives and is not compatible with MIT; **no source code, prompts, knowledge files, word lists, question banks, screenshots or scripts from that project are included, translated, ported or vendored here.** See [`docs/PROVENANCE.md`](docs/PROVENANCE.md) and [`NOTICE.md`](NOTICE.md).
- Thanks to [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket) and [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) for the host and runtime.
