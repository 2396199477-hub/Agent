# 任务 G4 文档 · Fish Pocket 不同版本兼容性检查

- 日期：2027-01-01（Asia/Shanghai）；版本：`0.3.0-fp.15`（**待真机验证**；已验证真机基线仍为 `fp.14` / `device-basic-fp.14`）
- 改动：`combat.mjs`（运行期，进包）；新增 `test/p16-g4-compat.test.mjs`（dev-only）

## 1. 实测矩阵与证据

- `TESTED_POCKET` 由 `["1.2.7","1.2.8"]` 更新为 **`["1.2.6","1.2.7","1.2.8"]`**：
  - `1.2.6`：来自用户 2026-12-31 / 2027-01-01 两次真机报告（fp.13 报告 `(2)` 与 fp.14 报告 `(3)`，设备 iPhone 15 / iOS 27.3，`selftest` 均 6/6 通过、`degraded:false`）——属于真机已验证观测；
  - `1.2.7` / `1.2.8`：原声明矩阵（上游 1.2.7 源码基线 / 1.2.8 声明兼容），保留。
- `TESTED_DSH` 仍为 `["0.2.2-rc.5"]`。`selftest.tested` 输出随之变为 `{dsh:["0.2.2-rc.5"], pocket:["1.2.6","1.2.7","1.2.8"]}`；报告中的 `tested` 是**声明/实测矩阵**，不是从宿主读出的实际版本。

## 2. 兼容性检查函数（`combat.mjs`）

| 导出 | 行为 |
|---|---|
| `parseVersion(v)` | 解析 `v?major.minor.patch[-\w.]*` → `[major,minor,patch]`；无法解析 → `null` |
| `compareVersions(a,b)` | 数值比较 -1/0/1；不可解析 → `null`（注意数值相同但后缀不同如 `0.2.2-rc.4` vs `0.2.2-rc.5` 比较为 0） |
| `classifyHostCompat(kind, observed, tested)` | 返回 `{kind,observed,status,declared,message}`：`observed` 缺失/`unknown`/不可解析 → `status:"unknown"`、`observed:null`，中文提示“以 selftest 6 seam 为准”；在矩阵内 → `verified`；高于最新已验证 → `untested-newer`；低于矩阵 → `untested-older`；数值同区间不在矩阵 → `untested`；均带中文说明 |
| `describeCompatibility({dshVersion,pocketVersion})` | 聚合 `{overall,dsh,pocket,matrix}`：双 verified → `verified`；含 untested-* → `untested`；一 verified 一 unknown → `partial-unknown`；都 unknown → `unknown` |
| `probeSeams(input)` | 原有 6 seam 检查与 `tested` 不变；新增 `compat: describeCompatibility(input 中的可选 dshVersion/pocketVersion)`（插件运行时不伪造宿主版本，默认 overall `unknown`）并进入 `/selftest` 与 `status.selftest.compat` / `status.compat` |

设计原则：宿主当前未通过 `status` 暴露实际 Fish Pocket/DSH 版本字符串，因此插件**不猜测**版本——`compat` 诚实返回 `unknown` 并提示以 6 个 seam 的实时检查与声明矩阵为准；将来如宿主提供版本接口，可直接传入 `describeCompatibility`。`describeDrift(before, after)` 仍用于报告 seam 漂移（丢失/新增）。

## 3. 测试（`test/p16-g4-compat.test.mjs`，4 例，全部通过）

1. 声明矩阵：`TESTED_DSH=["0.2.2-rc.5"]`；`TESTED_POCKET=["1.2.6","1.2.7","1.2.8"]`。
2. 版本解析/比较：`parseVersion("1.2.6")=[1,2,6]`、`"v1.2.7-beta.1"=[1,2,7]`、非法→null；`1.2.6<1.2.7`、`1.2.10>1.2.9`、`1.2.8==1.2.8`、坏输入 null。
3. 分类：`pocket 1.2.6`→verified；`1.3.0`/`1.2.9`→untested-newer；`1.2.5`→untested-older；`null/undefined/""/"unknown"/"未知"/"n/a"/"not-a-version"`→unknown 且 `observed:null`；`dsh 0.2.2-rc.5`→verified、`0.2.3`→untested-newer、`0.2.2-rc.4`→untested（数值相同后缀不同）。
4. 汇总/暴露：全 unknown→`unknown`；双 verified→`verified`；pocket 1.3.0→`untested`；仅 dsh→`partial-unknown`；`probeSeams({})` 的 `compat.matrix.pocket=["1.2.6","1.2.7","1.2.8"]`、overall `unknown`；传入双 verified 版本时 compat.overall=`verified`。

## 4. 已验证 / 未验证 / 遗留

- **已验证（模拟环境）**：上述 4 例；`/selftest` 与 `/status` 会输出扩展后的 `tested` 与 `compat`（p17 覆盖）。
- **未验证**：Fish Pocket 1.2.6 以外的真实旧/新版本（如 1.2.5、1.2.9、1.3.x）在真机上的实际行为；宿主实际版本字符串的自动采集（目前没有接口，报告中 `tested` 为声明矩阵，实际版本仍待用户记录）；DSH 其他版本与 Cordis 版本差异。
- **遗留**：如未来宿主暴露版本，可在 `probeSeams` 传入真实版本以自动判定；矩阵新增版本必须附真机证据，不得凭推测加入。
