# 任务 G6 文档 · 安装、升级、卸载及旧版本残留检查

- 日期：2027-01-01；版本：`0.3.0-fp.15`（待真机验证；已验证基线仍为 `fp.14`）
- 新增：`scripts/install-audit.mjs`（dev-only、只读、本地、无网络）；`test/p18-g6-install-audit.test.mjs`（4 例）。不新增运行期插件依赖、不写设备/宿主。

## 1. 背景

真机安装过程中实际出现过：旧插件目录未清理导致仍加载 fp.4、设备残留 `dsh-iron-purge-fish-pocket 5`（fp.2）与旧 fp.4 目录、配置 link 仍指向旧目录、升级后旧版本目录与新版本并存等问题。G6 提供一个**可在本机对设备目录副本/本地模拟布局运行**的安装审计器，统一检查安装、升级、卸载与旧版本残留。

## 2. 工具用法

```powershell
# 基本用法（--root 为设备 .plugins 目录的本地副本，或任意包含插件的父目录）
node scripts/install-audit.mjs --root <pluginsDir> [--profile <profiles/web/package.json>] [--expect <version>] [--json]

# 在本仓库模拟“干净安装”（当前版本内层目录）
node scripts/install-audit.mjs --root <临时目录> --profile <临时 profile package.json> --expect 0.3.0-fp.15 --json
```

- `--root`（必填）：扫描其下**直接子目录**，名称匹配 `iron-purge`/`iron_purge`/`iron purge`/`dsh-iron-purge-fish-pocket*` 视为插件目录；读取各自 `package.json` 的 name/version、技能 `.md` 数量（不含 THIRD-PARTY-LICENSES）。
- `--profile`（可选）：解析宿主 `profiles/web/package.json` 中 `dsh-iron-purge-fish-pocket` 的 `link:<path>`（也支持 `dependencies` 等形态）→ 规范化路径作为**当前生效安装**（active）；`link` 指向不存在目录即悬空链接。
- 未提供 `--profile` 时：0 个目录 → 视为已卸载；1 个 → 作为生效安装；多个 → `ambiguous`（退出 5，提示提供 `--profile`）。
- `--expect <version>`：要求当前生效安装的 `package.json.version` 精确匹配。
- 输出：人类可读中文摘要（状态/当前链接/候选目录/旧版本残留/问题/诊断/建议）或 `--json`（`{ok, code, root, state, expect, versionOk, installed, activePath, activeVersion, linked, candidates, residues, problems, diagnosis, actions}`）。

### 检查项

| 检查 | 说明 |
|---|---|
| 生效目录必要运行时文件（G6-R1 已补全） | **29 个**：顶层 18 个（`package.json`、`cordis.patch.yml`、`index.mjs`、`host-platform.mjs`、`prompt.mjs`、`settings.mjs`、`status.mjs`、`technical.mjs`、`toggle.mjs`、`combat.mjs`、`telemetry.mjs`、`variants.mjs`、`guards.mjs`、`skills-store.mjs`、`knowledge.mjs`、`default-prompt.md`、`README.md`、`LICENSE`）+ `variants/{base,code,concise}.md` + `vendor/` 8 个 JS（`audit.js`、`capability-protocol.js`、`continue-retry.js`、`refusal-retry.js`、`sensitive-mask.js`、`skill-library.js`、`stream-observation.js`、`zero-refusal.js`）；缺失→`MISSING_FILES`；存在但不是普通文件→`NOT_FILES`；JSON 报告含 `requiredFiles:29` |
| 技能资源完整性 | `skills/` 下技能 `.md`（不含许可）总数必须为 **52**（`SKILLS_COUNT`）；**分类目录计数必须为 reverse 8 / crack 8 / pentest 13 / redteam 23**（`SKILLS_DIR_COUNT`：列出偏差或“目录缺失”，能发现总数仍为 52 但分类目录被挪动/不完整的情况）；5 份第三方许可文本（`LICENSES_COUNT`）；`skills/` 缺失→`SKILLS_DIR_MISSING` |
| 旧版本残留 | 非当前生效的插件目录 → `OLD_VERSION_RESIDUE`（列出名称与版本）并给中文清理建议 |
| 悬空链接 | profile link 指向不存在的目录 → `DANGLING_LINK`（state `uninstalled-with-dangling-link`） |
| 版本匹配 | `--expect` 与实际版本不符 → `VERSION_MISMATCH`；无生效安装 → `NOT_INSTALLED` |
| 多目录歧义 | 多个插件目录且无 `--profile` → `AMBIGUOUS_INSTALL` |

### 退出码

| 码 | 含义 |
|---|---|
| 0 | 干净（安装完整且无残留）或明确检测为“已卸载”（无链接/无候选目录） |
| 2 | 用法/输入错误（缺 `--root`、root 不可读、profile 坏 JSON） |
| 3 | 生效安装损坏/不完整（缺文件、技能/许可数量异常、悬空链接） |
| 4 | 版本不匹配（`--expect` 不符或未安装却要求版本匹配） |
| 5 | 旧版本残留目录，或多目录歧义（未给 `--profile`） |

## 3. 安装 / 升级 / 卸载建议流程（与审计器对应）

- **全新安装**：解压 fp.15 zip → 用审计器确认内层目录 `skills` 52 篇（或直接核对 `package.json.version=0.3.0-fp.15`）→ 插件管理器选内层 `dsh-iron-purge-fish-pocket` 安装 → 重启 → `GET /status` 检查 `version`、`skills.total/available=52/52`、`diagnosis` 无 error/warn；审计器 `--expect 0.3.0-fp.15` 应退出 0。
- **升级（旧版 → fp.15）**：先备份/保留 `<home>/iron-purge` 用户数据 → 插件管理器卸载旧插件（或停用）→ 删除旧 `.plugins/dsh-iron-purge-fish-pocket*` 残留目录（如 `... 5`）→ 解压 fp.15 选内层安装 → 重启 → `--profile ... --expect 0.3.0-fp.15` 审计应退出 0；若退出 5，按 `residues` 清理旧目录；若退出 4，检查 link 是否仍指旧版本/是否未重启。
- **卸载**：插件管理器移除插件 → 删除其插件目录 → 用户数据目录 `<home>/iron-purge` 可保留（审计器只读，不删文件）；此时 `--profile` 审计若配置仍保留 link → 退出 3 `DANGLING_LINK`，按建议清理残留 link；清掉 link 后审计退出 0、state `uninstalled`。
- **旧版本残留**：`OLD_VERSION_RESIDUE` 退出 5；删除对应旧目录后复查为 0。审计器不会自动删除任何东西（安全只读）。

## 4. 测试（`test/p18-g6-install-audit.test.mjs`，4 例，全部通过）

1. **干净安装 → 升级残留 → 清理**：临时布局（`root/` + profile `link` 指向真实插件副本，`--expect PKG.version`）→ 退出 0、`state=installed`、`activeVersion=PKG.version`、`residues=[]`、无 problems、中文诊断“安装状态正常”；新增残留目录 `dsh-iron-purge-fish-pocket 5`（`0.3.0-fp.2`）→ 退出 5、`OLD_VERSION_RESIDUE`、residues 含 fp.2、actions 含中文“删除上述残留目录”、诊断含“旧版本残留”；删除残留 → 退出 0。
2. **版本不匹配与损坏安装**：`--expect 0.3.0-fp.99` → 退出 4、`VERSION_MISMATCH`、中文诊断指出当前版本与期望不符；删除生效目录 `cordis.patch.yml` → 退出 3、`MISSING_FILES` 含 `cordis.patch.yml`、建议“重新解压”；另一布局删除 1 篇技能文档 → 退出 3、`SKILLS_COUNT` 消息含 51（期望 52）。
3. **卸载检测与多目录歧义**：删除生效目录但 profile link 仍在 → 退出 3、state `uninstalled-with-dangling-link`、`DANGLING_LINK`、诊断“悬空链接”；清空 profile link → 退出 0、`state=uninstalled`、`installed=false`、诊断“未检测到已安装”；两个插件目录且无 `--profile` → 退出 5、`state=ambiguous`、`AMBIGUOUS_INSTALL`、建议提供 `--profile`；带 `--profile` 时正确识别生效目录并把另一个列为 residue（退出 5）。
4. **用法错误**：无参数 → 退出 2 `USAGE`；`--root` 不存在 → 退出 2 `BAD_ROOT`；profile 为坏 JSON → 退出 2 `BAD_PROFILE`。

## 5. 已验证 / 未验证 / 遗留

- **已验证（模拟布局）**：上述 4 例；对真实插件目录副本（当前 fp.15）的完整文件/52 技能/5 许可校验通过；工具只读不写、无网络。
- **未验证**：在真实 iOS 设备上直接运行该 Node 脚本（nodemobile 环境）——它是 dev-only 工具，设计为把设备 `.plugins` 目录与 `profiles/web/package.json` 拷到本机运行（或本机模拟）；真实设备上可继续用 shell 的 `for f in ...` 检查 version。插件管理器自身的安装失败回滚行为未测试。
- **遗留**：工具不解析宿主 profile 的所有可能 link 形态（支持顶层 `link:` 字符串与常见 dependencies 形态；若实际格式不同会提示 `linked.note`/不判定生效目录，此时用 `--root` + 单目录）；未做自动清理（按只读原则，删除需维护者手动执行）。

## 6. G6-R1 / G6-R2 修复补记（未升级版本，仍 `0.3.0-fp.15`）

- **G6-R1（修复漏报，完整检查运行时必需文件）**：原实现只检查 7 个文件（`package.json`、`cordis.patch.yml`、`index.mjs` + 4 个 vendor），漏掉 `status.mjs`、`combat.mjs`、`telemetry.mjs`、`prompt.mjs`、`technical.mjs`、`toggle.mjs`、`settings.mjs`、`guards.mjs`、`skills-store.mjs`、`knowledge.mjs`、`variants.mjs`、`host-platform.mjs`、`default-prompt.md`、`variants/{base,code,concise}.md`、`vendor/{audit,capability-protocol,stream-observation,zero-refusal}.js`、`README.md`、`LICENSE` 等 22 个文件。现已改为完整的 **29 个**运行时/随包文件清单（与 `verify-release.mjs` 的 `BASE_FILES + variants + vendor` 对齐；`MANIFEST-SHA256.txt` 为完整校验元数据，由 `verify-release` 校验），并用 `statSync().isFile()` 区分“缺失”（`MISSING_FILES`）与“存在但不是普通文件”（`NOT_FILES`）；JSON 报告增加 `requiredFiles: 29`。同时补技能分类目录计数检查 `SKILLS_DIR_COUNT`（reverse 8 / crack 8 / pentest 13 / redteam 23）。
- **G6-R2（异常回归测试）**：`test/p18-g6-install-audit.test.mjs` 由 4 例扩为 **8 例**，新增：① 同时删除 `status.mjs`、`combat.mjs`、`default-prompt.md`、`variants/code.md`、`variants/concise.md`、`vendor/zero-refusal.js`、`vendor/audit.js`、`README.md`、`LICENSE` → 退出 3、`MISSING_FILES` 必须逐项列出全部 9 个且 `requiredFiles=29`（旧版 7 文件子集全部漏报 → 回归失败）；② `telemetry.mjs` 被目录替代 → `NOT_FILES`（非 `MISSING_FILES`）、退出 3；③ 把 1 篇技能从 `reverse` 移到 `pentest`（总数仍 52）→ 仅 `SKILLS_DIR_COUNT` 报 `reverse 7/8、pentest 14/13`、退出 3（旧版只看总数会漏报）；删除整个 `redteam` 目录 → `SKILLS_COUNT 29` + `SKILLS_DIR_COUNT redteam 目录缺失`；④ 删除 `skills/THIRD-PARTY-LICENSES` 目录 → `LICENSES_COUNT 0（期望 5）`；删除 1 份许可文本 → `LICENSES_COUNT 4（期望 5）`；均退出 3。
- **G6-R3（文档口径与验收记录）**：`release/README.md` 修正 `SHA256SUMS` 口径（仅 zip 级 SHA-256，每行一个 zip，不含自身行与包内逐文件哈希；包内逐文件哈希在 `dsh-iron-purge-fish-pocket/MANIFEST-SHA256.txt`）、更新当前/历史版本说明（fp.15 已验证、当前基线 fp.15、历史 fp.14/fp.13/fp.11）；根 `README.md`/`README.en.md` 同步口径注释与已通过状态；`docs/TEST-EVIDENCE.md` 修正过期“fp.15 待真机验证 / 基线 fp.14 / 175 文本”记录并追加 G6-R 收尾记录；总文档更新为 28 轮 / 51 个任务。详见 `docs/TASK-G6R-INSTALL-AUDIT-FIX.md`、`docs/CUMULATIVE-REVIEW-G6R.md`。
