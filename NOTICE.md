# NOTICE

## IronPurge for Fish Pocket

Copyright (c) 2026 dsh-iron-purge-fish-pocket contributors.

The root [`LICENSE`](LICENSE) contains the standard MIT License for this repository.
The notices below are retained for attribution and do not modify the MIT grant.

### Upstream projects

- **dsh-purge-iron** (MIT) — by 小杨 / YuJunZhiXue and contributors. Portions of the runtime enhancement, operator prompt, capability protocol and retry pipeline are derived from it. See the upstream repository for its LICENSE, NOTICE.md and CONTRIBUTORS.md.
- **zz0089/dsh-purge-iron-go** — portions derived from the DSH Go `0.3.0-go.1` line carried into the Fish Pocket adaptation.
- **dsh-iron-purge-fish-pocket** — the Fish Pocket adaptation layer, released under MIT. The bundled plugin folder keeps its own [`LICENSE`](dsh-iron-purge-fish-pocket/LICENSE) with the same attribution.
- **[imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket)** hosts the iOS app and its DSH runtime; this repository does not redistribute the app binary.

### Bundled skill documents

Documents under [`dsh-iron-purge-fish-pocket/skills/`](dsh-iron-purge-fish-pocket/skills/) include or adapt third-party skill material. The corresponding license texts are kept under [`skills/THIRD-PARTY-LICENSES/`](dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/):

- SnailSploit/Claude-Red
- dslsdzc/rev-skills
- mukul975/Anthropic-Cybersecurity-Skills
- transilienceai/communitytools
- zhaoxuya520/reverse-skill

Each bundled skill document remains subject to its own upstream license; the MIT license of this repository covers the original plugin code and its Fish Pocket adaptation.

### Provenance of 0.3.0-fp.5

- `combat.mjs`, `telemetry.mjs`, `test/`, `scripts/` and the `docs/PROVENANCE.md` notes were written for this repository and are covered by the same MIT license.
- The architecture of **dsh-infinite-gen-n (无限N代)** was studied for general engineering ideas only (layered guards, prompt layering, warm-up/re-anchor, drift cleanup, streaming early stop, regression discipline). Its license is a non-commercial license with mandatory attribution for derivatives and is **not** compatible with MIT; therefore no source code, prompts, knowledge files, word lists, question banks, screenshots or scripts from that project are included, translated, ported or vendored here. See [`docs/PROVENANCE.md`](docs/PROVENANCE.md) for the full boundary.
