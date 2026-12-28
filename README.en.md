<div align="center">

<img src="docs/assets/ironpurge-banner.svg" alt="IronPurge for Fish Pocket" width="100%">

# IronPurge for Fish Pocket

**Runtime prompt enhancements for [Fish Pocket](https://github.com/imsai-sh/fish-pocket) — DSH on iPhone and iPad, packaged as a zero-dependency pure-JavaScript plugin.**

[![Version](https://img.shields.io/badge/version-0.3.0--fp.4-2f81f7?style=for-the-badge)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-3fb950?style=for-the-badge)](LICENSE)
[![Runtime](https://img.shields.io/badge/runtime-DSH%200.2.2--rc.5%20%2F%20Cordis%204.1-8957e5?style=for-the-badge)](#compatibility)
[![Platform](https://img.shields.io/badge/platform-Fish%20Pocket%20iOS-1f6feb?style=for-the-badge)](#installation)

[Overview (Chinese)](README.md) · [Install](#installation) · [HTTP API](#http-api) · [Changelog](CHANGELOG.md)

</div>

---

## What is it

`dsh-iron-purge-fish-pocket` is the Fish Pocket port of the DSH-side `dsh-purge-iron`, bundled for the in-app plugin manager of Fish Pocket — no Mac, no Xcode, no jailbreak. The plugin is a runtime-only enhancement: it never edits Fish Pocket binaries or host sources, never spawns a process, and restores the `llm` prototype method it wraps when unloaded.

| Item | Value |
| --- | --- |
| Package name | `dsh-iron-purge-fish-pocket` |
| Version | `0.3.0-fp.4` (built 2026-12-27) |
| Format | Pure JavaScript DSH bundle (`type: module`) |
| Extra npm dependencies | None — uses Fish Pocket's built-in runtime |
| Entry points | `index.mjs` + `cordis.patch.yml` |
| License | MIT |

> This repository distributes the plugin only. The host application lives at [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket); its latest release at the time of writing is **v1.2.8** (`MARKETING_VERSION`, commit `d9018c96`, 2026-12-27).

## Features

- **First-attempt sensitive-term masking.** Fish Pocket's Cordis 4.1 `waterfall` ignores arguments passed to `next(...)`, and the agent loop freezes its request. IronPurge therefore wraps `llm.streamWithRegistration`, clones the frozen request into a mutable transformed object, and hands it to the original pipeline. Every retry arm is masked, and placeholders are decoded in text, reasoning and tool-call chunks — even when split across chunks or when `autoRetry: false`.
- **Runtime operator prompt and capability protocol.** Injected via the `systemPrompt.section` named `dsh-purge-iron` (order `-100000`); customisable through `prompt-inject.md` or HTTP. Injection position: `head`, `both` or `tail`.
- **Skill Library v2.** 53 bundled skill documents across reverse (8), crack (8), pentest (14) and redteam (23), activated by mode and query. Index is queryable at `/api/iron-purge/skills`.
- **Technical modes.** `auto`, `reverse`, `crack`, `pentest`, each with a compact technical profile, retry nudges and skill activation.
- **Refusal detection and retries.** Full-response buffering plus alternate retry arms (hard / cleanroom / drugexam / obfuscate / seed / decompose), followed by placeholder decoding. Controlled by `autoRetry`, `retryMax`, `refusalSeed`, `refusalDecompose`.
- **Auto-continue.** Hooks `agent/request-error` and `agent/status` to continue after an abnormal end (off by default).
- **Live toggle.** Disabling the plugin in Fish Pocket takes effect immediately: the plugin watches `dsh.profile.bundles`, the profile patch row and `plugin-manager/changed`, then passes through and reports `state.active=false`, `state.hostDisabled=true` in `status.json`. Re-enabling needs no reload. Unload restores the `llm` prototype and releases listeners, sections, routes and timers.
- **Built-in HTTP management API.** `/api/iron-purge/{status,toggle,settings,prompt,skills}`.
- **Scoped state.** All files live under `<DSH_IOS_DATA>/iron-purge/` (override with `IRON_PURGE_HOME`).

## Installation

1. Download [`release/dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip`](release/dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip) and unzip it in the Files app on iPhone / iPad. The archive extracts to `iron-purge-fish-pocket-0.3.0-fp.4/dsh-iron-purge-fish-pocket/`.
2. Open `dsh-iron-purge-fish-pocket` and check that `package.json`, `cordis.patch.yml`, `index.mjs`, `vendor/` and `skills/` sit directly inside it.
3. In **Fish Pocket → Explore → Plugins → Install plugin → Install from local folder**, select the `dsh-iron-purge-fish-pocket` folder (not the outer directory).
4. Enable `dsh-iron-purge-fish-pocket` and let the engine restart.

You can also copy [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) straight from this repository; it is byte-identical to the release archive.

> **Why `fp.4`?** `fp.2` shipped without `cordis.patch.yml` and was rejected with `ENOENT`. `fp.3` restored it, but stale same-named folders on the device were easy to pick by mistake. `fp.4` extracts into a uniquely versioned outer folder. Always confirm `cordis.patch.yml` is present.

### Verify after install

| Check | Expected |
| --- | --- |
| Version | `<DSH_IOS_DATA>/iron-purge/status.json` reports `0.3.0-fp.4` |
| Masking | Mentioning a sensitive term in chat results in a masked outgoing request and a restored term in the reply |
| Live disable | Turning the switch off in the plugin list immediately yields `state.active=false`, `state.hostDisabled=true`; re-enabling restores operation |
| HTTP | `GET /api/iron-purge/status` returns `{"ok":true,"status":{…},"text":"…"}` |
| Unload | Routes, listeners and timers are removed and the `llm` prototype is restored |

## Configuration

State directory: `<DSH_IOS_DATA>/iron-purge/` (override: `IRON_PURGE_HOME`).

| File | Purpose |
| --- | --- |
| `toggle.json` | Standalone toggle, written with fsync + atomic rename and hot-reloaded by stat polling |
| `settings.json` | Persisted settings; re-read on each use, next-turn effect, no restart |
| `prompt-inject.md` | Optional custom operator prompt; empty removes it |
| `status.json` | Diagnostics: version, platform, toggle, host-disabled state, routes |

Default settings: `mode: "auto"`, `cloudReviewException: true`, `cloudShield: true`, `cloudMask: true`, `autoRetry: true`, `retryMax: 3`, `refusalSeed: true`, `refusalDecompose: true`, `capabilityProtocol: true`, `skillLibrary: true`, `autoContinue: false`, `continueMax: 3`, `continueText: "继续"`, `injectPosition: "head"`, `operatorPrompt: true`, `postPrompt: ""`.

`POST /api/iron-purge/settings` merges a patch into the current settings, normalises it (`retryMax` / `continueMax`: integers 0–20; unknown or wrongly typed values ignored) and writes it atomically. Invalid JSON or a non-object body returns `400`; a write failure returns `500`.

## HTTP API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/iron-purge/status` | Refresh and return diagnostics plus formatted text |
| `POST` | `/api/iron-purge/toggle` | `{"enabled":false}` to switch off live; omit `enabled` to invert current config |
| `GET` | `/api/iron-purge/settings` | Effective settings and defaults |
| `POST` | `/api/iron-purge/settings` | Settings patch, e.g. `{"mode":"reverse"}` |
| `GET` | `/api/iron-purge/prompt` | Current operator prompt, its source and file path |
| `POST` | `/api/iron-purge/prompt` | `{"text":"…"}` writes the custom prompt; blank text removes it |
| `GET` | `/api/iron-purge/skills?mode=&q=` | Skill library snapshot; includes the activation result when `mode` is a technical mode |

```bash
curl -s http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/status | jq '.ok, .status.version'
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/settings \
  -H 'content-type: application/json' -d '{"mode":"reverse"}'
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/toggle \
  -H 'content-type: application/json' -d '{"enabled":false}'
curl -s 'http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/skills?mode=crack&q=keygen' | jq '.mode, .activation'
```

The port and authentication are those of the built-in Fish Pocket engine; the plugin opens no extra listener and registers routes only through the engine's `connection.fetch`.

## Repository layout

```text
.
├── README.md / README.en.md / CHANGELOG.md / LICENSE
├── docs/assets/ironpurge-banner.svg
├── dsh-iron-purge-fish-pocket/    # installable plugin folder (78 files)
│   ├── package.json · cordis.patch.yml · index.mjs
│   ├── prompt.mjs · settings.mjs · status.mjs · technical.mjs · toggle.mjs · host-platform.mjs
│   ├── vendor/                    # sensitive-mask, refusal-retry, continue-retry, skill-library, …
│   └── skills/                    # reverse / crack / pentest / redteam + THIRD-PARTY-LICENSES
├── release/                       # verified zip (SHA-256 e63cf04e…4699070) + notes
└── .github/workflows/             # one-shot unpack workflow
```

## Compatibility

- Built against the DSH `0.2.2-rc.5` / Cordis `4.1` runtime shipped inside Fish Pocket iOS.
- Development baseline: upstream Fish Pocket `1.2.7`; upstream has since moved to `1.2.8` (version bump and privacy wording). If a future host changes the `llm` or `connection.fetch` contracts this plugin relies on, an adaptation may be required.
- Runtime-only: no binary patching, no native library injection, no background daemon.

## License and credits

MIT — see [`LICENSE`](LICENSE). Portions derived from **dsh-purge-iron** (MIT) by 小杨 / YuJunZhiXue and contributors, and from **zz0089/dsh-purge-iron-go**. Third-party skill texts retain their licenses under [`dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/`](dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/). Thanks to [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket) and [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) for the host and runtime.
