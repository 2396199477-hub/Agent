# dsh-iron-purge-fish-pocket 0.3.0-fp.4

IronPurge runtime enhancements for the Fish Pocket iOS app, packaged as a DSH
plugin bundle for the in-app plugin manager (no Mac / Xcode needed).

INSTALL CHECKLIST (important)
1. Unzip on the iPhone. This archive extracts to a folder named
   `iron-purge-fish-pocket-0.3.0-fp.4` containing the plugin folder `dsh-iron-purge-fish-pocket`.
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
status.json); HTTP: /api/iron-purge/status, /api/iron-purge/toggle, ...
