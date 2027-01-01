# dsh-iron-purge-fish-pocket 0.3.0-fp.15

IronPurge runtime enhancements for the Fish Pocket iOS app, packaged as a DSH
plugin bundle for the in-app plugin manager (no Mac / Xcode needed).

## Changes in 0.3.0-fp.15 (2027-01-01)

- G4 host-version compatibility: `TESTED_POCKET` is now
  `["1.2.6","1.2.7","1.2.8"]` (1.2.6 added from real-device verification of
  fp.13/fp.14 on iPhone 15 / iOS 27.3). New helpers `parseVersion`,
  `compareVersions`, `classifyHostCompat` (verified / untested-newer /
  untested-older / untested / unknown with Chinese guidance) and
  `describeCompatibility`; `probeSeams()` exposes `compat` (honest `unknown`
  when the host version is not observable; the live 6-seam checks remain the
  source of truth).
- G5 status visualization & Chinese diagnostics: `status.mjs` adds
  `diagnose(report)` (structured error/warn/info items with Chinese messages
  and actions for degraded selftest, toggle/settings corruption, incomplete
  routes, skill mismatch, unknown compatibility, etc.); `formatStatus()`
  keeps legacy lines and appends `自检摘要 / 设置摘要 / 兼容性 / 诊断`; the
  `/status` JSON and `status.json` now carry `diagnosis`.
- G6 install/upgrade/uninstall audit: new dev-only `scripts/install-audit.mjs`
  (`--root <pluginsDir> [--profile <profiles/web/package.json>] [--expect
  <version>] [--json]`): identifies the linked active install, checks required
  files + 52 skill docs + 5 licenses, flags old-version residue directories,
  dangling links, version mismatch and ambiguous installs with Chinese advice
  and exit codes 0/2/3/4/5; read-only (never deletes files).
- Runtime files changed: `combat.mjs`, `status.mjs`, `index.mjs` (diagnosis
  assignment only); defaults unchanged (25 keys). New dev-only tests
  `p16-g4-compat`, `p17-g5-diagnostics`, `p18-g6-install-audit`; dev script
  `install-audit.mjs`. **fp.15 is pending real-device verification**; the
  verified baseline remains `release/baselines/fp.14.json` (`device-basic-fp.14`).

## Changes in 0.3.0-fp.14 (2026-12-31)

- G1 skill catalog consistency: removed the stale `pentest/offensive-sqli`
  catalog entry that had no bundled file (device status used to show
  `skills total 53 / available 52`; the catalog now matches the 52 bundled
  skill documents exactly: reverse 8 / crack 8 / pentest 13 / redteam 23).
  Added `skillCatalogAudit()` (missing / orphan / duplicate detection) and
  resource-integrity tests (frontmatter name/description/whenToUse, body size,
  five license texts, default prompt, three variants).
- G2 persistence & recovery: `readSettingsState()` reports settings.json
  valid/corrupt state while `readSettings()` keeps falling back to defaults;
  `writeSettings()` uses a collision-resistant exclusive temp file + atomic
  rename (original bytes stay untouched on failure). `toggle.mjs` now reports
  `ERR_IRON_PURGE_TOGGLE_READ` when the initial toggle.json is unreadable,
  reports `persisted` only while a valid file is readable, and notifies
  subscribers (and clears the error) when an external corrupt/repair cycle is
  observed. 25 settings keys and their default values are unchanged.
- G3 long-run stability: `sessionPresets` is now a bounded LRU cache
  (`SESSION_PRESET_MAX = 256`) and is cleared on dispose; telemetry ring (50),
  refusal memory (32) and skill caches stay bounded. New dev-only soak probe
  `scripts/soak.mjs` (`node --expose-gc scripts/soak.mjs --iterations 20000
  --json`) exercises thousands of sessions/events/stream chunks, then verifies
  disposal releases timers/routes/section/patch/maps and reports heap delta.
- Runtime files changed: `index.mjs`, `settings.mjs`, `toggle.mjs`,
  `vendor/skill-library.js`; defaults unchanged; 3 new dev-only tests
  (p13/p14/p15). Device baseline `fp.13.json` remains the last verified
  release; **fp.14 is pending real-device verification**.

## Changes in 0.3.0-fp.13 (2026-12-31)

- E1 repository privacy & Git hygiene: `.gitignore` now excludes `bench/`, temp
  dirs, logs, `.env*`; new `scripts/privacy-audit.mjs` (npm `privacy:audit`)
  scans every historical `release/*.zip`, the working tree and `bench/` for local
  paths/user names/secrets and dev-only artifacts. Local paths in docs were
  redacted to `<NODE_EXE>` / `<REPO_ROOT>`; audit rule literals and synthetic
  test tokens were de-identified. Git binary is not available in this
  environment → no init/commit; see `docs/TASK-E1-PRIVACY-GIT.md`.
- E2 acceptance trust: `scripts/acceptance-lib.mjs` parses `node --test`
  summaries and validates every acceptance step on its output markers/counts,
  not just exit code. Snapshots now carry `testSummary` and `totals`
  (declared / executed / pass / fail / skipped); a skipped or failed test makes
  the step fail.
- E3 device baseline & version rules: `release/baselines/fp.11.json` +
  `docs/DEVICE-BASELINE.md` (baseline archive, device/load-state fields,
  version upgrade / rollback / baseline-promotion rules).
- Documentation for each task: `TASK-E1-PRIVACY-GIT.md`,
  `TASK-E2-ACCEPTANCE-TRUST.md` (in the repository `docs/`, not packed).
  Runtime code is unchanged from fp.12; tests 16 files (130 cases), scripts 13.

## Changes in 0.3.0-fp.12 (2026-12-31)

- D1 real-device record: the user reported the `0.3.0-fp.11` package ran
  on a real Fish Pocket device without errors and normally (2026-12-31).
  `docs/DEVICE-RUN-REPORT-fp.11.md` records the overall smoke result, its
  evidence level and the per-item backfill list; README / README.en / device
  checklist status lines were updated accordingly. No runtime change.
- D2 A/B result aggregator: `docs/TASK-AB-SCORE.md` +
  `scripts/ab-score.mjs` (npm `ab:score`) — read-only local aggregation of
  `bench/results/ab-*.json` against the snapshot rubric; never changes defaults.
- D3 evidence index: `docs/TEST-EVIDENCE.md` (versions, tests, hashes,
  simulated vs device status, report paths).
- New `test/p7-features.test.mjs`. Runtime files are unchanged from fp.11
  except version metadata; plugin `package.json` scripts gain `ab:score`.

## Changes in 0.3.0-fp.11 (2026-12-31)

- Documentation and version unification (A1): `README.en.md` rewritten to
  match the Chinese README at fp.11 (features, 25 default settings, full API
  table, layout, commands, compatibility/device status, provenance, 52 skill
  documents); stale notes in `README.md` fixed; release README, device checklist,
  changelog and this file synced. Code-consistency tests now also cover the
  English README, badges and release documents.
- Release integrity and privacy audit (A2): `scripts/release-audit.mjs` (npm
  `audit:release`) checks the archive for dev-only artifacts, compares
  `package.json` `files` ↔ archive ↔ repository in both directions, and scans
  archive text for local absolute/test paths and secret-looking tokens (masked
  excerpts only). Exit codes 0/2/3/4/5/6.
- Independent regression orchestrator (A3): `scripts/acceptance.mjs` (npm
  `acceptance`) runs syntax → pack → verify → negative selftest → smoke →
  privacy audit → full tests and writes `bench/acceptance-<version>.json` with
  simulated results and the pending-on-device list. It never calls a model or
  opens a socket. No runtime behaviour changed in this batch.
- New `test/p6-audit-acceptance.test.mjs`. 16 handlers / 13 API paths, 25
  settings keys, defaults unchanged.

## Changes in 0.3.0-fp.10 (2026-12-31)

- Block-boundary truncation (P5, still opt-in): `boundedSkillActivation` uses
  `chooseTruncationCut()` to cut at a closing code fence / paragraph / line
  boundary and backs up before an unclosed fence, so the bounded pack never
  contains half a code block. `skillLibraryChars:0` output is unchanged.
- Offline A/B request generator (P5): `scripts/ab-requests.mjs` (npm
  `ab:requests`) builds `skillLibraryChars=0/4000/8000` request snapshots
  through the real transform and writes `bench/ab-requests-<version>.json`
  with the scoring rubric. It never calls a model, opens a socket or reads
  credentials; manual runs and scoring live in the device checklist appendix G.
- `verify-release.selftest.mjs` now covers 7 classes (adds exit 7: archive vs
  repository plugin dir mismatch).
- New `test/p5-features.test.mjs` (selftest 7 classes, truncation boundaries,
  real pack fence balance, offline A/B generator, README/checklist docs).
  Defaults and route count (16) are unchanged.

## Changes in 0.3.0-fp.9 (2026-12-31)

- Optional skill-pack budget: `settings.skillLibraryChars` (default `0` = full
  pack, unchanged). Values `4000..30000` make the technical profile skill-free
  and inject a bounded `<skill_library_activation … truncated="true"
  budget="N">` block whose content is a prefix of the original pack. Rollback is
  `skillLibraryChars: 0`. `scripts/context-budget.mjs` reports the resulting
  system chars / estimated tokens per budget (no model call).
- `verify-release.mjs` gained step 7: every archive plugin file must be
  byte-identical to the repository plugin dir (`--plugin-dir` to override the
  comparison dir; exit 7 on mismatch). `package.json.files` entries are also
  checked against the archive.
- `docs/DEVICE-CHECKLIST.md`: one-page read-only pre-device checklist.
- New `test/p4-features.test.mjs`: budget behavior, 3-turn refusal memory
  escalation, drift cleanup vs first-turn detection, cross-domain reset,
  verify-release exit 7. Defaults and the `0` budget output are unchanged.

## Changes in 0.3.0-fp.8 (2026-12-31)

- Custom-skills housekeeping (P2): `POST /api/iron-purge/custom-skills/remove`
  (`{id}`) and `POST /api/iron-purge/custom-skills/clear`; `status.json` now
  carries a content-free `customSkills:{total,enabled,chars}` summary. Stored
  ids are validated on read so a hand-edited index cannot escape the
  `<home>/custom-skills/` directory.
- Read-only host smoke script (P3): `scripts/smoke-host.mjs` checks the plugin
  tree, audits static imports of runtime modules (node: builtins allow-list +
  relative files only), and optionally validates an existing
  `<home>/status.json` (version + selftest). It never writes files or opens
  sockets. Exit codes 0/2/3/4/5; `--home`, `--root`, `--json`; npm script
  `smoke:host`.
- Streaming probe fix found by the flag-matrix test: a `finish` chunk no longer
  stops the probe early, so a short complete refusal (shorter than
  `probeChars`) is still classified and retried.
- New `test/p3-features.test.mjs`: smoke-script cases, remove/clear/status
  summary, and a 10-scenario P1/P2 flag matrix (all off, each single flag,
  all on). 16 route handlers total. Defaults unchanged.

## Changes in 0.3.0-fp.7 (2026-12-31)

- Refusal memory (finishes P1-3): `guards.createRefusalMemory()` keeps one
  `(bucket, streak, at)` per session in memory (TTL 10 min, LRU 32, no text, no
  disk). A second consecutive same-domain refusal escalates the retry arm with
  the tail anchor even when `settings.reanchor` is off; counter `escalated`.
- Local custom skills (P2, default off): `skills-store.mjs` imports `.md`
  members from a small Base64 zip via `POST /api/iron-purge/custom-skills/import`
  into `<home>/custom-skills/`, with enable/disable, path/size limits and a
  bounded `<custom_skills>` injection (<=3 skills, <=1200 chars) when
  `settings.customSkills` is on. Built-in `skills/` is untouched.
- Knowledge cards (P2, default off): `knowledge.mjs` holds six self-written
  engineering checklists selected by technical mode + query keywords; with
  `settings.knowledgeCards` on, at most one card (<=700 chars) is injected as
  `<knowledge_card>`; `GET /api/iron-purge/knowledge` reports metadata only.
- New routes: `custom-skills` (GET), `custom-skills/import` (POST),
  `custom-skills/enable` (POST), `knowledge` (GET). New tests:
  `test/p2-features.test.mjs`. Defaults stay off; fp.6 behaviour is unchanged
  unless a feature is enabled.

## Changes in 0.3.0-fp.6 (2026-12-31)

- Prompt variants (P1-1): `variants/base|code|concise.md` (self-written) with
  `variants.mjs` registry/budgets, `settings.promptVariant`, `GET/POST
  /api/iron-purge/variant`, and `status.promptStats`. Default `base` keeps the
  previous prompt path.
- Streaming prefix probe (P1-2, default off): `streamingProbe` + `probeChars`.
  A clear refusal opening aborts the source, forwards nothing from it, and
  reuses the existing retry ladder; otherwise chunks pass through after the
  probe window. Placeholders split at the probe boundary still decode.
- Drift cleanup (P1-3, default off): `driftCleanup` drops up to two
  pure-refusal assistant messages from the cloned request only.
- Preheat / re-anchor (P1-4, default off): `preheat` adds a <=300-char card on
  the first turn; `reanchor` adds a <=240-char tail anchor to retry arms only.
- Self-written `guards.mjs`, `variants/*`, and `test/p1-features.test.mjs`.
  All P1 features are opt-in; default settings keep fp.5 behaviour.

## Changes in 0.3.0-fp.5 (2026-12-31)

- `combat.mjs`: single source of truth for the tested host matrix and a pure
  probe of the six runtime seams; a missing critical seam puts the plugin in
  `degraded` pass-through mode instead of throwing.
- `GET /api/iron-purge/selftest`: per-seam capability report (also copied into
  `status.json` as `selftest`, with `state.degraded`).
- `telemetry.mjs`: in-memory counters and a content-free event ring, exposed
  through `status.json`; no message text is stored and nothing is sent over the
  network.
- Dev-only in the repository (not packed into the release zip): self-written
  `test/` (node:test), `scripts/syntax-check.mjs`, `scripts/verify-release.mjs`,
  `scripts/pack-release.mjs`, `scripts/bench-local.mjs`. Release archives carry
  `MANIFEST-SHA256.txt`; zip digests live in `release/SHA256SUMS`.
- Runtime behavior of the existing pipeline is unchanged; the new status fields
  are additive. Self-written tests only; no upstream prompt/test-bank material
  is included. Borrowed ideas and license boundaries: `docs/PROVENANCE.md`.

INSTALL CHECKLIST (important)
1. Unzip on the iPhone. This archive extracts to a folder named
   `iron-purge-fish-pocket-0.3.0-fp.15` containing the plugin folder `dsh-iron-purge-fish-pocket`.
2. Open `dsh-iron-purge-fish-pocket` in the Files app and confirm you can see BOTH
   `package.json` AND `cordis.patch.yml` at the top level (plus index.mjs).
   If `cordis.patch.yml` is missing you are looking at an old extracted folder
   from a previous version — pick the new one.
3. Fish Pocket -> plugin manager -> install -> "从本地文件夹安装" -> choose
   the `dsh-iron-purge-fish-pocket` folder (the one that directly contains package.json).
4. Enable it and let the app restart the engine.

Why fp.4 exists: fp.2 was packed without cordis.patch.yml (install rejected
with ENOENT). fp.3 restored it, but on a phone that still had the old extracted
`dsh-iron-purge-fish-pocket` folder it was easy to reinstall the stale folder. fp.4 extracts to a
new uniquely named folder so the old one cannot be chosen by mistake.

Changes in 0.3.0-fp.2 (carried into fp.4)
- Sensitive-term masking reaches the model on the FIRST attempt and every retry
  arm: Fish Pocket's Cordis 4.1 waterfall ignores arguments passed to next(...)
  and the agent loop freezes its request, so the plugin wraps
  llm.streamWithRegistration (restored on unload) to hand a transformed clone to
  the original pipeline. Same vendor/sensitive-mask.js as DSH Go 0.3.0-go.1;
  placeholders decoded in text / reasoning / tool-call chunks (also when split
  across chunks) and also with autoRetry:false.
- Disabling the plugin in Fish Pocket takes effect immediately, even before the
  engine worker restarts: the plugin watches the profile manifest
  (dsh.profile.bundles), profile patch (iron-purge row disabled: true) and the
  plugin-manager/changed event, then passes through (state.active=false,
  state.hostDisabled=true in status.json). Re-enabling restores it without
  reloading. Unloading restores the llm prototype and removes hooks/routes/timers.

State: <DSH_IOS_DATA>/iron-purge/ (toggle.json, settings.json, prompt-inject.md,
status.json); HTTP: /api/iron-purge/status, /api/iron-purge/toggle,
/api/iron-purge/settings, /api/iron-purge/prompt, /api/iron-purge/skills,
/api/iron-purge/selftest.
