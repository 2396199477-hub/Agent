<div align="center">

<img src="docs/assets/ironpurge-banner.svg" alt="IronPurge for Fish Pocket" width="100%">

# IronPurge for Fish Pocket

**把 DSH 上的运行时增强，装进 Fish Pocket 的口袋里。**

面向 [Fish Pocket](https://github.com/imsai-sh/fish-pocket)（iPhone / iPad 本机运行的 DeepSeek Harness）的纯 JavaScript 插件：提示词注入、能力选择协议、技术模式技能库、拒答重试与敏感词掩码，全部在 App 内置插件管理器里安装，无需 Mac、无需 Xcode、无需越狱。

[![Version](https://img.shields.io/badge/version-0.3.0--fp.4-2f81f7?style=for-the-badge)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-3fb950?style=for-the-badge)](LICENSE)
[![Runtime](https://img.shields.io/badge/runtime-DSH%200.2.2--rc.5%20%2F%20Cordis%204.1-8957e5?style=for-the-badge)](#兼容性)
[![Platform](https://img.shields.io/badge/platform-Fish%20Pocket%20iOS-1f6feb?style=for-the-badge)](#安装)
[![Pure JS](https://img.shields.io/badge/dependencies-zero%20npm%20deps-f9c74f?style=for-the-badge)](#仓库结构)

[特性](#特性) · [安装](#安装) · [验证](#安装后验证) · [配置](#配置说明) · [HTTP API](#http-api) · [更新日志](CHANGELOG.md) · [English](README.en.md)

</div>

---

## 这是什么

**dsh-iron-purge-fish-pocket** 是 DSH 侧 `dsh-purge-iron` 的 Fish Pocket 移植版，打包成 Fish Pocket App 内插件管理器可识别的 DSH bundle。它只在运行时工作：不修改 Fish Pocket 的二进制或宿主源码，不启动子进程，卸载后会把临时接管的 `llm` 原型方法恢复原状。

| 项目 | 值 |
| --- | --- |
| 插件包名 | `dsh-iron-purge-fish-pocket` |
| 当前版本 | `0.3.0-fp.4` |
| 成品发布日期 | 2026-12-27 |
| 形态 | 纯 JavaScript DSH bundle（`type: module`） |
| 依赖 | 无额外 npm 依赖，使用 Fish Pocket 内置运行时 |
| 入口 | `index.mjs` + `cordis.patch.yml` |
| 许可 | MIT |

> [!NOTE]
> 本仓库是该插件的成品与源码发布页，**不包含 Fish Pocket App 本体**。应用本体请前往上游 [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket)（截至 2026-12-27 最新版为 **v1.2.8**，对应 `project.yml` 中 `MARKETING_VERSION: "1.2.8"`，提交 [`d9018c96`](https://github.com/imsai-sh/fish-pocket/commit/d9018c96)）。

## 特性

- **首轮即生效的敏感词掩码** —— Fish Pocket 的 Cordis 4.1 `waterfall` 会忽略 `next(...)` 传入的新参数，agent loop 也会冻结请求对象。因此插件改为包装 `llm.streamWithRegistration`，把冻结请求克隆成可变的转换对象（技能注入、技术档位、掩码消息与图例）再交给原管线；`llm/stream` 监听器只负责为拒答缓冲与占位符解码包一层流。掩码覆盖首次请求与每一个重试臂，文本、推理、工具调用分块（包括跨 chunk 拆分的情况），在 `autoRetry: false` 时也生效。
- **运行时操作提示词与能力选择协议** —— 通过 `systemPrompt.section`（名称 `dsh-purge-iron`，顺序 `-100000`）注入；支持 `prompt-inject.md` 自定义与 HTTP 读写，`injectPosition` 可选 `head` / `both` / `tail`。
- **Skill Library v2** —— `skills/` 内置逆向、破解、渗透、红队等方向的技术技能文档，随 `mode` 与查询激活匹配的技能块；可通过 `/api/iron-purge/skills` 查询索引。
- **技术模式档位** —— `reverse`、`crack`、`pentest` 与 `auto`；每个档位带紧凑技术 profile、对应的重试提示与技能激活。
- **拒答检测与多路重试** —— `llm/stream` 层做完整响应缓冲、拒答识别与备用重试臂（hard / cleanroom / drugexam / obfuscate / seed / decompose），随后统一解码占位符；支持 `refusalSeed`、`refusalDecompose`、`autoRetry`、`retryMax`。
- **自动续写** —— `vendor/continue-retry.js` 挂接 `agent/request-error` 与 `agent/status`，在异常中断后按配置发送续写文本（默认关闭）。
- **实时开关** —— 在 Fish Pocket 插件列表或插件管理器里禁用后，插件监听 profile manifest（`dsh.profile.bundles`）、profile patch（`iron-purge` 行 `disabled: true`）以及 `plugin-manager/changed` 事件，立即直通（`status.json` 中 `state.active=false`、`state.hostDisabled=true`）；重新启用无需重载即可恢复。卸载时恢复 `llm` 原型并释放全部 listener、section、route 与 timer。
- **内置 HTTP 管理接口** —— 状态诊断、开关、设置、自定义提示词、技能查询，全部挂在 `/api/iron-purge/*`。
- **对宿主友好** —— 只做运行时增强，文件读写限定在插件状态目录 `<DSH_IOS_DATA>/iron-purge/`（可用 `IRON_PURGE_HOME` 覆盖）；不 spawn 进程。

### 请求改写路径

```mermaid
flowchart LR
    U["Fish Pocket 对话 / 插件"] --> E["DSH engine<br/>Cordis 4.1"]
    E --> S["systemPrompt.section<br/>dsh-purge-iron"]
    E --> W["IronPurge wrapper<br/>llm.streamWithRegistration"]
    W --> T["克隆冻结请求<br/>技能注入 · 技术档位 · 敏感词掩码"]
    T --> L["llm/stream listener<br/>拒答缓冲 · 备用重试臂 · 占位符解码"]
    L --> M["模型"]
    M --> D["回复还原占位符"]
    D --> U
    W -. "dispose 时恢复原型" .-> E
```

## 安装

### 方式一：从 Release 成品包安装（推荐）

1. 从本仓库 [`release/`](release/) 下载 [`dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip`](release/dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip)（GitHub Release 发布后亦可在 Releases 页下载同一文件）。
2. 在 iPhone / iPad 的「文件」App 中解压，得到外层目录 `iron-purge-fish-pocket-0.3.0-fp.4`，其内是插件目录 **`dsh-iron-purge-fish-pocket`**。
3. 打开 `dsh-iron-purge-fish-pocket`，确认顶层能同时看到 `package.json`、`cordis.patch.yml`、`index.mjs`、`vendor/`、`skills/`。
4. 打开 **Fish Pocket → 探索 → 插件 → 安装插件 → 从本地文件夹安装**，选择 `dsh-iron-purge-fish-pocket` 文件夹（**不是**外层目录）。
5. 在插件列表启用 `dsh-iron-purge-fish-pocket`，等待引擎重启。

### 方式二：从本仓库源码安装

将本仓库的 [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) 目录复制到设备后，同样通过「从本地文件夹安装」选择该目录即可。目录内容与 Release 包逐字节一致。

### 方式三：在 Fish Pocket 源码中做 overlay

在 Fish Pocket 源码的 `engine/plugins/` 下放置本目录，并按项目原有 overlay 方式在 `engine/ios.patch.yml` 挂载 `./plugins/iron-purge/index.mjs`。该方式面向二次开发，普通用户请走方式一。

> [!IMPORTANT]
> **为什么是 `fp.4`？** `fp.2` 归档时缺少 `cordis.patch.yml`，安装报 `ENOENT` 被拒；`fp.3` 恢复了该文件，但如果手机上仍留有旧的同名解压目录，很容易再次选到旧文件夹。`fp.4` 解压到带版本号的唯一目录名，从入口上杜绝误装旧目录。请确认你选中的文件夹里确实有 `cordis.patch.yml`。

### 更新

1. 在插件管理器中停用旧版并按需卸载。
2. 删除旧的外层解压目录（`iron-purge-fish-pocket-0.3.0-fp.2` 等）。
3. 按安装步骤选择新版本的 `dsh-iron-purge-fish-pocket` 文件夹并重新启用。

## 安装后验证

| 检查项 | 期望结果 |
| --- | --- |
| 状态文件 | `<DSH_IOS_DATA>/iron-purge/status.json` 中 `version` 为 `0.3.0-fp.4` |
| 插件启用 | 对话中提及一个敏感词，发往模型的内容应被掩码，回复中恢复为原词 |
| 实时禁用 | 在插件列表中关闭开关，`status.json` 立即出现 `state.active=false`、`state.hostDisabled=true`；重新开启后恢复 |
| HTTP 路由 | `GET /api/iron-purge/status` 返回 `{"ok":true,"status":{…},"text":"…"}` |
| 干净卸载 | 停用并卸载后，引擎不残留 `iron-purge` 路由、listener 与计时器，`llm` 原型恢复 |

## 配置说明

状态目录：`<DSH_IOS_DATA>/iron-purge/`（环境变量 `IRON_PURGE_HOME` 可覆盖）。

| 文件 | 作用 |
| --- | --- |
| `toggle.json` | 独立开关；写入采用 fsync + 原子重命名，并由 stat 轮询热加载 |
| `settings.json` | 持久化的设置补丁（只写覆盖值） |
| `prompt-inject.md` | 可选的自定义操作提示词；为空则使用内置 `default-prompt.md` |
| `status.json` | 诊断快照：版本、平台、开关、宿主禁用状态、生效路由等 |

### 默认设置（`DEFAULT_SETTINGS`）

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `mode` | `"auto"` | `auto` / `reverse` / `crack` / `pentest` |
| `cloudReviewException` | `true` | 技术模式下使用紧凑技术 profile |
| `cloudShield` | `true` | 完整响应缓冲 + 备用重试臂 |
| `cloudMask` | `true` | 敏感词掩码 |
| `autoRetry` | `true` | 拒答重试管线 |
| `retryMax` | `3` | 拒答重试次数上限 |
| `refusalSeed` | `true` | assistant-prefill 重试臂 |
| `refusalDecompose` | `true` | 任务分解重试臂 |
| `capabilityProtocol` | `true` | 注入能力选择协议段 |
| `skillLibrary` | `true` | 注入 Skill Library v2 技能块 |
| `autoContinue` | `false` | 异常结束后自动续写 |
| `continueMax` | `3` | 自动续写次数上限 |
| `continueText` | `"继续"` | 续写文本 |
| `injectPosition` | `"head"` | 注入位置：`head` / `both` / `tail` |
| `operatorPrompt` | `true` | 注入操作提示词 |
| `postPrompt` | `""` | 追加提示词 |

`POST /api/iron-purge/settings` 接受设置补丁：写入时与现有设置合并，经 `normalizeSettings` 规范化后原子落盘，下一轮对话生效，无需重启引擎。未知键与类型不符的值会被忽略；`retryMax`、`continueMax` 取 `0–20` 的整数；`continueText` 去空白后最长 200 字符；`postPrompt` 最长 20,000 字符。请求体不是合法 JSON 对象时返回 `400`，写入失败返回 `500`。

## HTTP API

基址为 Fish Pocket 引擎本地地址；下文仅列路径。所有响应为 JSON，形如 `{"ok":true,…}`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/iron-purge/status` | 刷新并返回诊断报告与格式化文本 |
| `POST` | `/api/iron-purge/toggle` | `{"enabled":false}` 实时关闭；省略 `enabled` 时取当前配置的反值 |
| `GET` | `/api/iron-purge/settings` | 当前生效设置及默认值 |
| `POST` | `/api/iron-purge/settings` | 设置补丁，例如 `{"mode":"reverse","autoRetry":true}` |
| `GET` | `/api/iron-purge/prompt` | 当前操作提示词、来源与文件路径 |
| `POST` | `/api/iron-purge/prompt` | `{"text":"…"}` 写入自定义提示词；空白文本删除自定义文件并回退内置 |
| `GET` | `/api/iron-purge/skills?mode=&q=` | 技能库快照；`mode` 为技术模式时附带该模式下的技能激活结果 |

示例：

```bash
# 查看版本与运行状态
curl -s http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/status | jq '.ok, .status.version'

# 切换到逆向技术模式
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/settings \
  -H 'content-type: application/json' \
  -d '{"mode":"reverse"}'

# 实时关闭插件（下一次请求起直通）
curl -s -X POST http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/toggle \
  -H 'content-type: application/json' -d '{"enabled":false}'

# 查询 crack 模式下的技能
curl -s 'http://127.0.0.1:<ENGINE_PORT>/api/iron-purge/skills?mode=crack&q=keygen' | jq '.mode, .activation'
```

> 端口与鉴权方式由 Fish Pocket 内置引擎决定，本插件不额外开放监听端口，只向引擎的 `connection.fetch` 注册路由。

## 仓库结构

```text
.
├── README.md                      # 本文件
├── README.en.md                   # English overview
├── LICENSE                        # MIT 与上游归属说明
├── CHANGELOG.md                   # 版本记录
├── docs/assets/ironpurge-banner.svg
├── dsh-iron-purge-fish-pocket/    # 插件源码（可直接安装的文件夹）
│   ├── package.json               # 包名、版本、files、dsh.bundle 声明
│   ├── cordis.patch.yml           # 必需：向 profile 插入 iron-purge 条目
│   ├── default-prompt.md          # 内置操作提示词
│   ├── index.mjs                  # 引擎插件入口、路由、生命周期
│   ├── host-platform.mjs          # 宿主平台识别与状态目录解析
│   ├── prompt.mjs                 # 提示词组装
│   ├── settings.mjs               # 设置规范化与读写
│   ├── status.mjs                 # 诊断构建与版本读取
│   ├── technical.mjs              # 技术模式、profile 与技能激活
│   ├── toggle.mjs                 # 原子开关与热加载
│   ├── vendor/                    # 运行时增强内核
│   │   ├── sensitive-mask.js      # 敏感词掩码与占位符解码
│   │   ├── refusal-retry.js       # 拒答检测、缓冲与多路重试
│   │   ├── continue-retry.js      # 异常结束续写
│   │   ├── zero-refusal.js        # 直接指令、清单与备选重试参数
│   │   ├── skill-library.js       # Skill Library v2
│   │   ├── capability-protocol.js # 能力选择协议
│   │   ├── stream-observation.js  # 流观测
│   │   └── audit.js               # 审计记录
│   ├── skills/                    # 技术技能库
│   │   ├── reverse/               # 逆向：静态/动态分析、协议、移动端、Ghidra
│   │   ├── crack/                 # 破解：补丁、keygen、license、验证
│   │   ├── pentest/               # 渗透：侦察、SQLi、Exploit、提权、AD
│   │   ├── redteam/               # 红队：扫描、隧道、横向、代理池、webshell
│   │   └── THIRD-PARTY-LICENSES/  # 第三方技能来源许可
│   └── LICENSE
├── release/
│   ├── README.md                  # 成品包说明与校验值
│   └── dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip
└── .github/workflows/             # 发布辅助工作流
```

技能数量：`reverse` 8 · `crack` 8 · `pentest` 14 · `redteam` 23，共 53 篇技能文档，另有 5 份第三方许可文本。完整清单见 [`dsh-iron-purge-fish-pocket/skills/`](dsh-iron-purge-fish-pocket/skills/) 及包内 `README.md`。

## 兼容性

- **目标运行时**：Fish Pocket iOS 内置的 DSH `0.2.2-rc.5`（Cordis `4.1`）。插件的请求改写专门绕过了 Cordis 4.1 `waterfall` 忽略 `next(...)` 参数以及 agent loop 冻结请求的行为。
- **开发基线**：Fish Pocket 上游 `1.2.7` 源码；成品包在独立 fakeprofile 与 verify 副本上校验通过，与归档逐字节一致。上游最新版已到 `1.2.8`（版本号提升与隐私文案更新，见上游提交记录）；如后续运行时改动插件依赖的 `llm` / `connection.fetch` 接口，可能需要适配。
- **宿主兼容**：宿主若在插件仍启用时移除对应 bundle，插件会依据 manifest、patch 与事件立即自停；无需等待 HMR 重启。
- **不做的事**：不修改 Fish Pocket 应用二进制，不注入未公开的原生库，不申请额外系统权限，不创建自启动进程。

## 开发与自检

仓库中的 [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) 即安装形态，没有构建步骤。发布前建议执行：

```bash
# 1) 校验成品归档 SHA-256
sha256sum release/dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip
# 期望：e63cf04e6f573a69db976bd124df9125c3a992772d5a0f55573c40a9d4699070

# 2) 解压后检查必需文件
unzip -q release/dsh-iron-purge-fish-pocket-0.3.0-fp.4.zip -d /tmp/fp-check
ls /tmp/fp-check/iron-purge-fish-pocket-0.3.0-fp.4/dsh-iron-purge-fish-pocket/{package.json,cordis.patch.yml,index.mjs}

# 3) 语法检查（需要 Node.js >= 22.19）
for f in dsh-iron-purge-fish-pocket/*.mjs dsh-iron-purge-fish-pocket/vendor/*.js; do node --check "$f"; done
```

发布新版本的约定：修改 `dsh-iron-purge-fish-pocket/package.json` 与 `status.mjs` 读取的版本号来源保持一致 → 更新 [`CHANGELOG.md`](CHANGELOG.md) → 重新打包到 `release/` 并更新校验值 → 打 tag 与 GitHub Release。

## 许可与致谢

- 本插件以 **MIT** 许可发布，详见 [`LICENSE`](LICENSE)。
- 部分源自 **dsh-purge-iron**（MIT）作者 **小杨 / YuJunZhiXue** 及贡献者，以及 **zz0089/dsh-purge-iron-go**；Fish Pocket 适配层同为 MIT。
- 所用第三方技能文档的来源与许可文本保留在 [`dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/`](dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/)。
- 感谢 [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket) 与 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 提供宿主与运行时。

<div align="center">
<sub>把整套工具装进口袋，然后翻到你想看的那一页。</sub>
</div>
