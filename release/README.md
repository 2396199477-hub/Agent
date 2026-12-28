# Release 成品包

| 项目 | 值 |
| --- | --- |
| 文件 | `dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip` |
| 大小 | 274,039 字节 |
| SHA-256 | `e63cf04e6f573a69db976bd124df9125c3a992772d5a0f55573c40a9d4699070` |
| 打包日期 | 2026-12-27 |
| 内容 | 78 个文件（插件源码、`vendor/`、`skills/`、许可文本） |

## 解压后结构

```text
iron-purge-fish-pocket-0.3.0-fp.4/
└── dsh-iron-purge-fish-pocket/
    ├── package.json
    ├── cordis.patch.yml
    ├── index.mjs
    ├── vendor/
    ├── skills/
    └── …
```

## 安装

在 iPhone / iPad 上解压后，打开 Fish Pocket → 探索 → 插件 → 安装插件 → 从本地文件夹安装，选择内层的 **`dsh-iron-purge-fish-pocket`** 文件夹。详细步骤见仓库根目录的 [README](../README.md#安装)。

## 校验

```bash
# Linux / macOS
sha256sum dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip

# Windows PowerShell
Get-FileHash .\dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip -Algorithm SHA256
```

期望值：`E63CF04E6F573A69DB976BD124DF9125C3A992772D5A0F55573C40A9D4699070`（大小写不敏感）。

本归档与仓库内 `dsh-iron-purge-fish-pocket/` 目录逐文件 SHA-256 一致；打包缺陷修复记录见 [CHANGELOG](../CHANGELOG.md)。
