# Changelog

本项目的版本号沿用上游 DSH 增强线 `0.3.0`，后缀 `fp.N` 表示面向 Fish Pocket 的打包迭代。
格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [0.3.0-fp.4] — 2026-12-27

### 打包

- 归档解压到唯一命名的外层目录 `iron-purge-fish-pocket-0.3.0-fp.4/`，内部仍为可直接安装的 `dsh-iron-purge-fish-pocket/`，避免设备上遗留的旧解压目录被误选。
- 归档内保留必需的 `cordis.patch.yml`（位于插件目录顶层，紧邻 `package.json`），并包含全部 `vendor/` 与 `skills/` 文件，共 78 个文件。
- 插件运行时行为与 `0.3.0-fp.3` 一致，本版为交付包结构与安装可靠性修复。

## [0.3.0-fp.3] — 2026-12-27

### 修复

- 恢复 `cordis.patch.yml`：`fp.2` 打包时缺少该文件，插件管理器安装时报 `ENOENT` 并拒绝安装。
- 保留 `dsh.bundle.patch` 指向 `./cordis.patch.yml`，安装后由 Fish Pocket 写入 profile 的 `iron-purge` 条目。

## [0.3.0-fp.2] — 2026-12-27

### 新增 / 改进

- **敏感词掩码首轮生效**：Cordis 4.1 的 `waterfall` 会忽略 `next(...)` 传入的新参数，agent loop 还会冻结请求；插件改为包装 `llm.streamWithRegistration`，把克隆后的可变请求交给原始管线，使首次请求与每一个重试臂都经过掩码。
- 掩码覆盖文本、推理与工具调用分块，包括占位符被拆分到多个 chunk 的情况；`autoRetry: false` 时同样解码。
- 实时停用：监听 profile manifest（`dsh.profile.bundles`）、profile patch（`iron-purge` 行 `disabled: true`）与 `plugin-manager/changed`，宿主禁用后立即直通，`status.json` 更新为 `state.active=false`、`state.hostDisabled=true`；重新启用无需重载。
- 卸载时恢复 `llm` 原型并清理 listeners、routes、timers。

## 更早的迭代

- `0.3.0-fp.1` 及之前的内部迭代未随成品包提供，本记录不追溯其内容。当前源码注释标明：`index.mjs` 是 DSH 侧 `dsh-purge-iron 0.3.0-go.1` 的 Fish Pocket 移植；`fp.2` 起修复了请求改写与实时停用。
