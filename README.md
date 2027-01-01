<div align="center">

<img src="docs/assets/ironpurge-banner.svg" alt="IronPurge for Fish Pocket" width="100%">

# IronPurge for Fish Pocket

**把 DSH 上的运行时增强，装进 Fish Pocket 的口袋里。**

面向 [Fish Pocket](https://github.com/imsai-sh/fish-pocket)（iPhone / iPad 本机运行的 DeepSeek Harness）的纯 JavaScript 插件：提示词注入、能力选择协议、技术模式技能库、拒答重试与敏感词掩码，全部在 App 内置插件管理器里安装，无需 Mac、无需 Xcode、无需越狱。

[![Version](https://img.shields.io/badge/version-0.3.0--fp.15-2f81f7?style=for-the-badge)](CHANGELOG.md)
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
| 当前版本 | `0.3.0-fp.15` |
| 成品发布日期 | 2026-12-31 |
| 形态 | 纯 JavaScript DSH bundle（`type: module`） |
| 依赖 | 无额外 npm 依赖，使用 Fish Pocket 内置运行时 |
| 入口 | `index.mjs` + `cordis.patch.yml` |
| 许可 | MIT |
| 真机冒烟 | 2026-12-31 用户报告：`0.3.0-fp.11` 包在真机 Fish Pocket 运行**无报错、运行正常**（整体冒烟；逐项勾选与 `status.json` 待回填，见 [`docs/DEVICE-RUN-REPORT-fp.11.md`](docs/DEVICE-RUN-REPORT-fp.11.md)） |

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
- **能力探测与自检** —— `combat.mjs` 声明实测基线（DSH `0.2.2-rc.5` / Fish Pocket `1.2.7`、`1.2.8`）并探测 6 个运行时 seam；`GET /api/iron-purge/selftest` 输出检查明细与漂移原因；关键 seam 缺失时进入 `degraded` 直通模式而不是抛错（见下文“版本漂移处理”）。
- **本地遥测** —— `telemetry.mjs` 只在内存里记计数（requests / maskApplied / refusalDetected / retryArms / toolTimeoutRelaxed 等）与不含正文的事件环，随 `status.json` 暴露；不落用户文本、不发网络请求。
- **提示词变体（P1-1）** —— `variants/base|code|concise.md` 自写文本 + `variants.mjs` 预算/估算；`GET/POST /api/iron-purge/variant` 热切换；`status.promptStats` 上报字符数、估算 token 与预算。默认 `base` 完全沿用原提示词路径。
- **流式早停（P1-2，默认关）** —— `streamingProbe` 开启后先读至多 `probeChars` 个可见字符：高置信前缀拒答则中止源流（不转发 arm-0 任何内容）并复用既有重试梯；否则先转发已缓冲块再透传，占位符跨边界照常解码。默认关闭时行为与 fp.5 一致。
- **漂移清洗（P1-3，默认关）** —— `driftCleanup` 只在 `_transformRequest` 的克隆消息上移除“整条即纯拒答”的 assistant 消息（最多 2 条，不碰代码块/列表/长文/工具调用），计数 `driftRemoved`，不改冻结输入。
- **预热重锚（P1-4，默认关）** —— `preheat` 仅首轮在系统文本末尾追加 ≤300 字预热卡（标记去重）；`reanchor` 仅给 `llm.stream` 重试臂追加 ≤240 字尾部锚，arm-0 不加、原请求不改，计数 `preheated` / `reanchored`。
- **同域拒答升档（P1-3 收尾）** —— `guards.createRefusalMemory()`：内存保存每会话 `(bucket, streak, at)`，TTL 10 分钟、LRU 上限 32，不存正文、不落盘；同一会话同一域的连续第 2 次拒答自动把尾部锚加到重试臂（无需手动开 `reanchor`），计数 `escalated`；`dispose` 清空。
- **本地自定义技能（P2，默认关）** —— `skills-store.mjs`：`POST /api/iron-purge/custom-skills/import` 上传 Base64 zip（≤300 KB，只取 `.md`，拒绝路径穿越/超限/非 zip，单包 ≤20 篇、单篇 ≤64 KB），落到 `<home>/custom-skills/`；`enable` 热启停；`settings.customSkills` 开启后最多 3 篇、总计 ≤1200 字符以 `<custom_skills>` 注入，不影响内置 `skills/`。
- **知识卡（P2，默认关）** —— `knowledge.mjs`：6 张自写工程检查表（Web / API / 云 / 逆向 / 移动端 / 授权校验），按技术模式 + 查询关键词择优；`settings.knowledgeCards` 开启后每次请求至多注入 1 张（≤700 字符）`<knowledge_card>`；`GET /api/iron-purge/knowledge?mode=&q=` 只返回元数据与选中 id。
- **自定义技能清理与状态摘要（P2）** —— `POST /api/iron-purge/custom-skills/remove {"id":…}` 删除单篇、`POST /api/iron-purge/custom-skills/clear` 清空全部导入（含索引文件，返回 `removed`）；`status.json` 新增 `customSkills:{total,enabled,chars}` 摘要，只含计数与字符数，不含任何正文；`readCustomIndex` 只接受本仓库生成的 id 形态，防止手工改索引造成路径越界。
- **只读宿主冒烟脚本（P3）** —— `scripts/smoke-host.mjs`：不写文件、不开 socket；检查 18 个必需运行时文件 / `vendor` / 52 篇技能、静态 import 审计（仅 `node:` 白名单 + 相对路径，禁止 http/https/net/tls/dns/dgram 与第三方包）、可选读取 `<home>/status.json` 校验版本与 selftest。退出码：`0` 通过、`2` 结构缺失、`3` status 缺失/过期、`4` selftest 失败或降级、`5` 非法 import。可 `--home`、`--root`、`--json`。
- **技能包体积上限（可选，P4）** —— `settings.skillLibraryChars`：默认 `0` 保持全量激活包；设为 `4000–30000` 时，技术 profile 不再内嵌技能包，改为注入等长裁剪的 `<skill_library_activation … truncated="true" budget="N">`（内容为原包前缀、标签闭合、显式截断标记），首轮系统文本可降到约 5–8k 字符。`skillLibrary:false` 优先于该预算。`scripts/context-budget.mjs` 可测不同预算下的系统字符与估算 token；默认设置下输出与 fp.8 逐字节相同（`skillLibraryChars:0` 回滚）。
- **包=仓库一致性校验（P4）** —— `verify-release.mjs` 新增第 7 步：归档内每个插件文件必须与当前仓库插件目录逐字节相同（`--plugin-dir` 可指定对照目录），不一致退出码 `7`，防止“改了仓库忘重新打包”；同时校验 `package.json.files` 声明的每个条目都在归档中存在。
- **真机前检查单（P4）** —— [`docs/DEVICE-CHECKLIST.md`](docs/DEVICE-CHECKLIST.md)：打包前、安装、默认只读验收、可选开关逐项、回退/卸载、结果记录；只读/可打印。真机整体冒烟已由用户于 2026-12-31 报告通过（无报错、运行正常），逐项结果待回填（见 [`docs/DEVICE-RUN-REPORT-fp.11.md`](docs/DEVICE-RUN-REPORT-fp.11.md)）。
- **技能包截断按块边界（P5，仍 opt-in）** —— `boundedSkillActivation` 现在优先在 Markdown 段落/闭合代码围栏/整行边界截断；若预算落在未闭合代码块内，则回退到该代码块之前，保证围栏成对、不会给模型半个代码块。`skillLibraryChars:0` 默认行为不变。
- **离线 A/B 请求生成器（P5）** —— `scripts/ab-requests.mjs`（npm `ab:requests`）：不联网、不调模型、不读密钥，仅把 `skillLibraryChars=0 / 4000 / 8000` 的完整请求（system + 非 system 消息）与判定规则写到 `bench/ab-requests-<version>.json`，留给有 API 的环境手工跑并回填 `bench/results/`；判定标准见检查单附录 G。
- **负例自测覆盖 exit 7（P5）** —— `verify-release.selftest.mjs` 新增“归档与仓库插件目录不一致”场景，现为 7 类（退出码 0/2/3/4/5/6/7）。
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

1. 从本仓库 [`release/`](release/) 下载 [`dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip`](release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip)（GitHub Release 发布后亦可在 Releases 页下载同一文件）。
2. 在 iPhone / iPad 的「文件」App 中解压，得到外层目录 `iron-purge-fish-pocket-0.3.0-fp.15`，其内是插件目录 **`dsh-iron-purge-fish-pocket`**。
3. 打开 `dsh-iron-purge-fish-pocket`，确认顶层能同时看到 `package.json`、`cordis.patch.yml`、`index.mjs`、`vendor/`、`skills/`。
4. 打开 **Fish Pocket → 探索 → 插件 → 安装插件 → 从本地文件夹安装**，选择 `dsh-iron-purge-fish-pocket` 文件夹（**不是**外层目录）。
5. 在插件列表启用 `dsh-iron-purge-fish-pocket`，等待引擎重启。

### 方式二：从本仓库源码安装

将本仓库的 [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) 目录复制到设备后，同样通过「从本地文件夹安装」选择该目录即可。仓库里的 `test/`、`scripts/` 仅供本地开发，**不会打进 Release 包**；成品包内的文件与插件目录中除这两者外的内容逐字节一致。

### 方式三：在 Fish Pocket 源码中做 overlay

在 Fish Pocket 源码的 `engine/plugins/` 下放置本目录，并按项目原有 overlay 方式在 `engine/ios.patch.yml` 挂载 `./plugins/iron-purge/index.mjs`。该方式面向二次开发，普通用户请走方式一。

> [!IMPORTANT]
> **为什么外层目录带版本号（当前 `fp.12`）？** 自 fp.4 起每个归档都解压到唯一命名的版本目录，避免设备上遗留的旧解压目录被误选。`fp.12` 的内容见 [`CHANGELOG.md`](CHANGELOG.md) 顶部与 [`docs/CUMULATIVE-REVIEW-fp.12.md`](docs/CUMULATIVE-REVIEW-fp.12.md)；所有新增代码为自写、零第三方依赖。请确认选中的文件夹顶层同时有 `package.json` 与 `cordis.patch.yml`。

### 更新

1. 在插件管理器中停用旧版并按需卸载。
2. 删除旧的外层解压目录（`iron-purge-fish-pocket-0.3.0-fp.11` 等）。
3. 按安装步骤选择新版本的 `dsh-iron-purge-fish-pocket` 文件夹并重新启用。

## 安装后验证

| 检查项 | 期望结果 |
| --- | --- |
| 状态文件 | `<DSH_IOS_DATA>/iron-purge/status.json` 中 `version` 为 `0.3.0-fp.15` |
| 能力自检 | `GET /api/iron-purge/selftest` 返回 `{"ok":true,…}`，6 项 seam 全部通过；缺 seam 时 `status.state.degraded=true` 并列出原因 |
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
| `skillLibraryChars` | `0` | 技能激活包字符上限（按脱敏前计；脱敏占位符会略微放大）：`0` = 全量（默认）；`4000–30000` = 截断为原包前缀并标 `truncated="true"`，优先在代码围栏/段落边界截断（P4/P5，可选） |
| `autoContinue` | `false` | 异常结束后自动续写 |
| `continueMax` | `3` | 自动续写次数上限 |
| `continueText` | `"继续"` | 续写文本 |
| `injectPosition` | `"head"` | 注入位置：`head` / `both` / `tail` |
| `operatorPrompt` | `true` | 注入操作提示词 |
| `postPrompt` | `""` | 追加提示词 |
| `promptVariant` | `"base"` | 提示词变体：`base` / `code` / `concise`（P1-1） |
| `streamingProbe` | `false` | 流式前缀探测早停（P1-2，需 `autoRetry` 开启） |
| `probeChars` | `192` | 前缀探测读取的可见字符数（32–1024） |
| `driftCleanup` | `false` | 请求副本中移除纯拒答 assistant 历史（最多 2 条，P1-3） |
| `preheat` | `false` | 首轮追加预热卡（≤300 字符，P1-4） |
| `reanchor` | `false` | 重试臂追加尾部锚（≤240 字符，P1-4） |
| `customSkills` | `false` | 注入已启用的本地导入技能（≤3 篇 / ≤1200 字符，P2） |
| `knowledgeCards` | `false` | 技术模式下注入 1 张自写知识卡（≤700 字符，P2） |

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
| `GET` | `/api/iron-purge/selftest` | 能力探测报告：6 个 seam 的通过情况、`degraded` 原因、实测版本矩阵 |
| `GET` | `/api/iron-purge/variant` | 提示词变体列表、当前选择与字符/token 预算统计 |
| `POST` | `/api/iron-purge/variant` | `{"id":"code"}` 热切换提示词变体；未知 id 返回 `400` |
| `GET` | `/api/iron-purge/custom-skills` | 已导入技能列表（id/title/chars/enabled）与上限 |
| `POST` | `/api/iron-purge/custom-skills/import` | `{"zipBase64":"…"}` 导入 zip 内的 `.md` 技能；无效 zip/超限返回 `400` |
| `POST` | `/api/iron-purge/custom-skills/enable` | `{"id":"my-skill","enabled":false}` 热启停；未知 id 返回 `400` |
| `POST` | `/api/iron-purge/custom-skills/remove` | `{"id":"my-skill"}` 删除单篇导入技能；未知 id 返回 `400` |
| `POST` | `/api/iron-purge/custom-skills/clear` | 清空全部导入技能（文件与索引），返回 `removed` 数量 |
| `GET` | `/api/iron-purge/knowledge?mode=&q=` | 知识卡清单元数据与当前选中的卡片 id |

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
│   ├── combat.mjs                 # 兼容性声明与 seam 能力探测（纯函数）
│   ├── telemetry.mjs              # 内存计数器与事件环（无正文、无落盘）
│   ├── variants.mjs               # 提示词变体注册、预算与 token 估算（P1-1）
│   ├── guards.mjs                 # 前缀拒答/漂移清洗/首轮判定 + 预热卡与尾部锚文本（P1-2..4）
│   ├── variants/                  # base.md / code.md / concise.md（全部自写）
│   ├── skills-store.mjs           # 本地自定义技能 zip 导入/启停/有界注入（P2）
│   ├── knowledge.mjs              # 6 张自写知识卡的选择与有界注入（P2）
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
│   ├── test/                      # 自写测试（node:test，26 个 .test.mjs + helpers.mjs + test-baseline.json 基线）
│   ├── scripts/                   # syntax-check / verify-release(+selftest) / pack-release / bench-local / smoke-host / context-budget / ab-requests / ab-score / release-audit / acceptance(+lib) / privacy-audit / test-baseline / soak / install-audit
│   └── LICENSE
├── release/
│   ├── README.md                  # 成品包说明与校验值
│   ├── SHA256SUMS                 # zip 级 SHA-256 清单（verify-release 输入；不含自身行/包内逐文件哈希，包内逐文件见 MANIFEST-SHA256.txt）
│   ├── baselines/fp.15.json       # 当前真机基线（device-basic-fp.15，2027-01-01 13:59:50 +08 基础验证通过）
│   ├── baselines/fp.14.json       # 历史已验证基线（device-basic-fp.14）
│   ├── baselines/fp.13.json       # 历史已验证基线（device-basic-fp.13）
│   ├── baselines/fp.11.json       # 历史真机基线（device-smoke-fp.11，整体冒烟）
│   └── dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip
├── docs/PROVENANCE.md             # 借鉴边界与许可出处记录
├── docs/DEVICE-CHECKLIST.md       # 真机前只读检查单
├── docs/SELF-CHECK-REPORT-fp.7.md … fp.10.md   # 每 3 个任务后的阶段自检报告
├── docs/CUMULATIVE-REVIEW-fp.11.md             # 累计审查报告（A1/A2/A3 后；含 2026-12-31 真机补记）
├── docs/DEVICE-RUN-REPORT-fp.11.md             # 真机冒烟记录（用户报告，2026-12-31）
├── docs/CUMULATIVE-REVIEW-fp.12.md             # 累计审查报告（真机冒烟 + D1/D2/D3 后）
├── docs/TEST-EVIDENCE.md                       # 证据索引（版本/测试/哈希/报告）
├── docs/TASK-AB-SCORE.md                       # 任务文档：A/B 结果汇总器（D2）
├── docs/DEVICE-BASELINE.md                     # 任务 E3：真机基线归档与版本升级/回滚规则
├── docs/TASK-E1-PRIVACY-GIT.md                 # 任务 E1：仓库隐私与 Git 管理
├── docs/TASK-E2-ACCEPTANCE-TRUST.md            # 任务 E2：验收可信（通过/失败/跳过/实际执行数）
├── docs/CUMULATIVE-REVIEW-fp.13.md             # 累计审查（E1/E2/E3 后）
├── docs/TASK-F1-ARCHIVE-IMMUTABILITY.md        # 维护批次 F1：发布归档不可变性
├── docs/TASK-F2-TEST-INTEGRITY.md              # 维护批次 F2：测试文件/数量基线与防异常减少
├── docs/TASK-F3-GIT-VERSION.md                 # 维护批次 F3：Hermes Git 核实、临时仓库验证、维护批次 vs 发布版本
├── docs/CUMULATIVE-REVIEW-F.md                 # 维护批次 F 累计审查（未升级 fp.13）
├── docs/TASK-F1R-ARCHIVE-FIX.md                # 修复轮 F1-R：独立复现→严格参数/排他创建/大小写路径→回归
├── docs/TASK-F2R-BASELINE-FIX.md               # 修复轮 F2-R：真实全绿才更新基线、拒绝 --total、原子替换、负例
├── docs/CUMULATIVE-REVIEW-F-R.md               # 修复轮累计审查（原有测试/新增负例/独立复现/仍未验证、历史 ZIP 哈希表）
├── docs/TASK-F1R2-ALIAS-FIX.md                 # F1-R 补充收尾：--out 硬链接别名归档保护（先复现→独占创建/拒绝已存在→p12 5 例）
├── docs/DEVICE-VERIFY-fp.13.md                 # fp.13 真机基础验证（已通过）与日常观察记录
├── docs/DEVICE-RUN-REPORT-fp.13-intake.md      # fp.13 真机反馈审核（报告实际为 0.3.0-fp.4，fp.13 待重测）
├── docs/DEVICE-VERIFY-fp.14.md                 # fp.14 真机基础验证（已通过：selftest 6/6、skills 52/52、13 路由、25 设置键）
├── docs/DEVICE-VERIFY-fp.15.md                 # fp.15 真机基础验证（已通过：selftest 6/6、compat 矩阵、diagnosis 5 条全 info、skills 52/52）
├── docs/TASK-G1-SKILL-CATALOG.md               # G1：技能目录一致性（删除失效 offensive-sqli）/资源完整
├── docs/TASK-G2-PERSISTENCE-RECOVERY.md        # G2：设置持久化、重启恢复、异常状态回退
├── docs/TASK-G3-LONG-RUN-STABILITY.md          # G3：长时间稳定性、内存上限、资源释放、soak 探针
├── docs/CUMULATIVE-REVIEW-fp.14.md             # 累计审查（fp.14，G批次，已真机基础验证通过，第 7 节）
├── docs/TASK-G4-COMPATIBILITY.md               # G4：Fish Pocket 版本兼容性（矩阵/解析/分类/中文说明）
├── docs/TASK-G5-STATUS-DIAGNOSTICS.md          # G5：状态可视化、中文诊断、故障定位（diagnose）
├── docs/TASK-G6-INSTALL-AUDIT.md               # G6：安装/升级/卸载/旧版残留检查（install-audit.mjs）
├── docs/CUMULATIVE-REVIEW-fp.15.md             # 累计审查（fp.15，G4/G5/G6，已真机基础验证通过，第 7 节；G6-R 收尾见 TASK-G6R/CUMULATIVE-G6R）
├── docs/TASK-G6R-INSTALL-AUDIT-FIX.md          # G6-R1/R2/R3：install-audit 完整 29 文件检查、p18 8 例异常回归、SHA256SUMS 口径与验收记录（未升 fp.16）
├── docs/CUMULATIVE-REVIEW-G6R.md               # G6-R 维护收尾累计审查（仍 0.3.0-fp.15；180/180、acceptance 9/9）
└── .github/workflows/             # 发布辅助工作流
```

技能数量：`reverse` 8 · `crack` 8 · `pentest` 13 · `redteam` 23，共 52 篇技能文档，另有 5 份第三方许可文本。完整清单见 [`dsh-iron-purge-fish-pocket/skills/`](dsh-iron-purge-fish-pocket/skills/) 及包内 `README.md`。

## 兼容性

- **目标运行时**：Fish Pocket iOS 内置的 DSH `0.2.2-rc.5`（Cordis `4.1`）。插件的请求改写专门绕过了 Cordis 4.1 `waterfall` 忽略 `next(...)` 参数以及 agent loop 冻结请求的行为。
- **声明实测矩阵**：`combat.mjs` 的 `TESTED_DSH = ["0.2.2-rc.5"]`、`TESTED_POCKET = ["1.2.7", "1.2.8"]`（与 README.en、`/selftest` 输出一致）。
- **开发基线**：Fish Pocket 上游 `1.2.7` 源码；本地单测用假 Cordis 上下文模拟 `waterfall` 忽略 `next(...)` 参数与请求冻结。**真机冒烟**：用户于 2026-12-31 报告 `0.3.0-fp.11` 包在真机运行无报错、运行正常（整体冒烟；逐项勾选与 `status.json` 待回填，见 [`docs/DEVICE-RUN-REPORT-fp.11.md`](docs/DEVICE-RUN-REPORT-fp.11.md)）。上游最新版为 `1.2.8`；如后续运行时改动插件依赖的 `llm` / `connection.fetch` 接口，以 `GET /api/iron-purge/selftest` 的 `failed` / `reasons` 为准。
- **宿主兼容**：宿主若在插件仍启用时移除对应 bundle，插件会依据 manifest、patch 与事件立即自停；无需等待 HMR 重启。
- **版本漂移处理**：`apply` 时探测 6 个 seam（`ctx.on`、`ctx.effect`、`ctx.inject`、`systemPrompt.section`、`llm.streamWithRegistration`、`connection.fetch.register`）；关键 seam（`ctx.on` / `ctx.effect` / `llm.streamWithRegistration`）缺失时插件不安装包装、不抛错，`status.state.degraded=true` 并在 `selftest.reasons` 给出原因，其余能力照常加载。升级 Fish Pocket 后先看 `/api/iron-purge/selftest`。
- **不做的事**：不修改 Fish Pocket 应用二进制，不注入未公开的原生库，不申请额外系统权限，不创建自启动进程。

## 开发与自检

仓库中的 [`dsh-iron-purge-fish-pocket/`](dsh-iron-purge-fish-pocket/) 即安装形态，没有构建步骤。测试与校验脚本全部自写、零第三方依赖（Node ≥ 22.19，本机验证用 v24.22.3）。发布前执行：

```bash
# 进入插件目录
cd dsh-iron-purge-fish-pocket

# 1) 单元测试（node:test，全部用例，只写系统临时目录）
node --test test/*.test.mjs

# 2) 语法检查（全部 .mjs / .js）
node scripts/syntax-check.mjs

# 3) 构建验证（默认/--check：在内存中构建并与已发布归档逐字节比较，不写 release/）
node scripts/pack-release.mjs --check
#    正式发布新版本时（同版本归档已存在会被拒绝，exit 3；每版本只允许一次）：
#    node scripts/pack-release.mjs --official
#    本地实验候选可写到临时路径（不触碰 release/）：
#    node scripts/pack-release.mjs --out "<系统临时目录>/candidate.zip"

# 4) 校验成品包（哈希 → 结构 → 版本一致 → 逐文件摘要 → node --check）
node scripts/verify-release.mjs
# 或指定文件 / 机器可读输出
node scripts/verify-release.mjs ../release/dsh-iron-purge-fish-pocket-0.3.0-fp.15.zip --json

# 5) 校验脚本自身的负例自测（期望退出码：0 良品 / 2 损坏 / 3 缺文件 / 4 版本漂移 / 5 多余文件 / 6 语法错 / 7 包≠仓库）
node scripts/verify-release.selftest.mjs

# 6) 可选：本地纯函数微基准（结果写入仓库根 bench/，不入包）
node scripts/bench-local.mjs --runs 200

# 7) 只读宿主冒烟（不改文件、不开 socket；可选 --home 读取 status.json，--json 机器可读）
node scripts/smoke-host.mjs
node scripts/smoke-host.mjs --home "<IRON_PURGE_HOME>" --json

# 8) 可选：技能包预算上下文测量（skillLibraryChars=0/4000/8000/…）
node scripts/context-budget.mjs

# 9) 真机前按 docs/DEVICE-CHECKLIST.md 逐项执行（只读验收）

# 10) 可选：离线 A/B 请求快照（不联网、不调模型；写入 bench/ab-requests-<version>.json）
node scripts/ab-requests.mjs

# 11) 发布完整性与隐私双向审计（归档 ↔ 仓库插件目录；排除 test/scripts/docs/bench 等开发材料；扫描绝对路径/密钥样式）
node scripts/release-audit.mjs

# 12) 独立回归编排（语法 → 测试 → 校验 → 负例自测 → 冒烟 → 隐私审计；写 bench/acceptance-<version>.json）
node scripts/acceptance.mjs

# 13) 可选：A/B 结果汇总（本地只读；无结果时返回 no-results；不会自动改默认值；说明见 docs/TASK-AB-SCORE.md）
node scripts/ab-score.mjs

# 14) 仓库隐私与历史产物审计（只读；扫描 release/*.zip、工作区文本与 bench/；见 docs/TASK-E1-PRIVACY-GIT.md）
node scripts/privacy-audit.mjs
```

`verify-release.mjs` 退出码：`0` 通过；`2` 哈希/逐文件摘要不符；`3` 结构缺失或清单不可读；`4` 版本不一致；`5` 出现白名单外文件或路径穿越；`6` 解压文件语法错误；`7` 归档内文件与仓库插件目录不一致（改了仓库未重新打包）。

> 顺序提示：`p4` / `p5` 各有一个用例在“当前版本 zip 尚未生成”时会自动 skip；发布前请按 `pack-release → verify-release → verify-release.selftest → node --test test/*.test.mjs` 顺序收尾，此时应 0 skipped（fp.11 全量数字见 `docs/CUMULATIVE-REVIEW-fp.11.md`）。

> 证据索引：各版本测试数、zip SHA-256、模拟/真机状态与报告路径集中在 [`docs/TEST-EVIDENCE.md`](docs/TEST-EVIDENCE.md)；真机运行记录见 [`docs/DEVICE-RUN-REPORT-fp.11.md`](docs/DEVICE-RUN-REPORT-fp.11.md)，本批累计审查见 [`docs/CUMULATIVE-REVIEW-fp.12.md`](docs/CUMULATIVE-REVIEW-fp.12.md)。

发布新版本的约定：只改 `dsh-iron-purge-fish-pocket/package.json` 的 `version`（`combat.mjs` / `status.mjs` 都从它读取）→ 更新插件 README 首行、根 README badge 与 [`CHANGELOG.md`](CHANGELOG.md) → `node scripts/pack-release.mjs --official`（每个版本只允许写一次，已有同版本归档会拒绝覆盖）→ `node scripts/verify-release.mjs` 退出 0 → 打 tag 与 GitHub Release。`release/README.md` 的成品说明随包更新。**工程维护批次**（只改 `scripts/`、`test/`、`docs/`、根文档而不改发布包内文件）不递增 `fp.N`、不重打 zip、不改 `SHA256SUMS`，见 [`docs/DEVICE-BASELINE.md`](docs/DEVICE-BASELINE.md) §2.6；改动测试文件/数量后需 `node scripts/test-baseline.mjs --reason "…"` 更新 [`test/test-baseline.json`](dsh-iron-purge-fish-pocket/test/test-baseline.json)（见 [`docs/TASK-F2-TEST-INTEGRITY.md`](docs/TASK-F2-TEST-INTEGRITY.md)）。

## 许可与致谢

- 本插件以 **MIT** 许可发布，详见 [`LICENSE`](LICENSE)。
- 部分源自 **dsh-purge-iron**（MIT）作者 **小杨 / YuJunZhiXue** 及贡献者，以及 **zz0089/dsh-purge-iron-go**；Fish Pocket 适配层同为 MIT。
- 所用第三方技能文档的来源与许可文本保留在 [`dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/`](dsh-iron-purge-fish-pocket/skills/THIRD-PARTY-LICENSES/)。
- 本版本借鉴了无限N代的通用工程**思路**（分层守卫、预热/重锚、漂移清洗、流式早停、回归门禁），未复制其源码、提示词、词库、题库或截图；其许可为非商业 + 强制署名，与本仓库 MIT 不兼容，详见 [`docs/PROVENANCE.md`](docs/PROVENANCE.md)。
- 感谢 [imsai-sh/fish-pocket](https://github.com/imsai-sh/fish-pocket) 与 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 提供宿主与运行时。

<div align="center">
<sub>把整套工具装进口袋，然后翻到你想看的那一页。</sub>
</div>
