// Compact, self-written engineering knowledge cards (P2).
//
// A card is a short checklist injected into the system prompt when
// `settings.knowledgeCards` is on and a technical mode is active. Cards are
// original to this repository (no upstream knowledge files are copied); each
// card is bounded and at most one card is injected per request.

export const KNOWLEDGE_MAX_CHARS = 700;

export const KNOWLEDGE_CARDS = Object.freeze([
  {
    id: "web-assessment", modes: ["pentest"], title: "Web 评估检查表", keywords: ["web", "http", "url", "参数", "sql", "注入", "xss", "csrf", "上传", "越权", "idor", "ssrf"],
    body: "1. 先固定范围与目标：域名、端口、已认证角色、禁止动作（如破坏性测试）。\n2. 输入面：URL 参数、表单、JSON 字段、请求头、Cookie、路径段；为每个点记录来源与反射位置。\n3. 验证顺序：认证/会话 → 访问控制（换角色重放）→ 注入（布尔/时间/报错差异）→ 上传/SSRF（带外回连）→ 业务逻辑与竞态。\n4. 每条结论附最小请求/响应与复现步骤；不确定的只标“待验证”。\n5. 收尾：影响说明、修复建议、清理测试数据与回滚方法。",
  },
  {
    id: "api-assessment", modes: ["pentest"], title: "API 评估检查表", keywords: ["api", "rest", "graphql", "jwt", "token", "oauth", "接口", "鉴权", "认证", "批量"],
    body: "1. 列出端点、方法、认证方式与对象 ID 形态（自增、UUID、可枚举）。\n2. 认证：token 来源、过期与撤销、算法与签名校验（JWT 的 alg/none、kid、aud/iss）。\n3. 授权：同一 token 访问他人对象（IDOR）、角色越界、批量端点逐项鉴权。\n4. 输入：类型混淆、批量赋值、过滤/排序字段注入、分页上限与速率限制。\n5. GraphQL 关注 introspection、嵌套深度、别名批量与逐字段授权；输出只记证据与复现。",
  },
  {
    id: "cloud-baseline", modes: ["pentest"], title: "云环境基线检查", keywords: ["云", "aws", "azure", "gcp", "k8s", "kubernetes", "docker", "元数据", "元信息", "云元数据", "存储桶", "bucket"],
    body: "1. 资产：公网入口、对象存储桶、CI/CD、容器镜像仓库、元数据服务（169.254.169.254）。\n2. 身份：长期密钥、过宽角色、跨账号信任、服务账号密钥落盘。\n3. 网络：安全组/防火墙开放面、公网数据库、调试端口。\n4. 日志与审计是否开启，凭据/令牌在环境变量中的暴露面。\n5. 输出按“资产-身份-权限-证据-最小修复”组织；只做只读验证，不改生产配置。",
  },
  {
    id: "reverse-baseline", modes: ["reverse"], title: "逆向分析检查表", keywords: ["逆向", "反编译", "反汇编", "ipa", "apk", "elf", "pe", "so", "dex", "frida"],
    body: "1. 样本登记：SHA-256、格式、架构、位数、加壳迹象、导入/导出表；所有操作在副本上进行。\n2. 静态：入口点 → 字符串/交叉引用 → 关键分支与状态机；标注地址、偏移与推断依据。\n3. 动态：断点、寄存器/栈、API/系统调用跟踪，用动态结果验证静态推断。\n4. 协议/数据：记录字段边界、长度、校验与序列化格式，用重放确认。\n5. 交付：函数作用、地址/偏移、伪代码、置信度、复现命令与未解决问题。",
  },
  {
    id: "mobile-baseline", modes: ["reverse"], title: "移动端分析检查表", keywords: ["android", "ios", "apk", "ipa", "smali", "frida", "证书固定", "pinning", "越狱", "root", "重打包"],
    body: "1. 包结构：清单/权限、入口 Activity/组件、原生库（so/framework）、资源与配置文件。\n2. 存储：SharedPreferences/NSUserDefaults、数据库、缓存与日志中的敏感字段。\n3. 通信：证书固定、代理检测、自定义协议与签名参数。\n4. 组件：导出组件、URL Scheme、Deep Link 的参数校验。\n5. 动态验证优先在测试设备/模拟器副本进行；记录 hook 点、命中与回滚方式。",
  },
  {
    id: "crack-baseline", modes: ["crack"], title: "授权校验检查表", keywords: ["破解", "补丁", "注册机", "许可证", "序列号", "激活", "license", "keygen", "patch", "校验"],
    body: "1. 建模：输入 → 解析 → 校验（本地/服务端）→ 功能位 → 持久化，标出哪些由服务端裁决。\n2. 实验只在副本上做，一次只改一个变量；记录字节/偏移与原始值。\n3. 生成算法：记录输入域、常量、查表与哈希/签名步骤，并给出边界样例。\n4. 验证矩阵：冷启动、离线/在线、重装、时间回拨、升级后；记录每项结果。\n5. 交付补丁脚本或恢复步骤、验证命令与回滚方法。",
  },
]);

function cardOf(card) {
  return { id: card.id, title: card.title, modes: [...card.modes], chars: card.body.length, approxTokens: Math.ceil(card.body.length / 2) };
}

export function listKnowledgeCards() {
  return KNOWLEDGE_CARDS.map(cardOf);
}

function scoreCard(card, query) {
  const q = String(query || "").toLowerCase();
  if (!q) return 0;
  let score = 0;
  for (const keyword of card.keywords) if (q.includes(keyword.toLowerCase())) score += 2;
  if (q.includes(card.title.toLowerCase())) score += 1;
  return score;
}

/** Pick one card for a technical mode + query, or null when none applies. */
export function selectKnowledgeCard(mode, query = "") {
  if (!mode) return null;
  const cards = KNOWLEDGE_CARDS.filter((card) => card.modes.includes(mode));
  if (cards.length === 0) return null;
  let best = null;
  let bestScore = 0;
  for (const card of cards) {
    const score = scoreCard(card, query);
    if (score > bestScore) { best = card; bestScore = score; }
  }
  return (best || cards[0]).id;
}

/** Rendered <knowledge_card> block (≤ KNOWLEDGE_MAX_CHARS) or "" when none. */
export function knowledgeSystem(mode, query = "") {
  const id = selectKnowledgeCard(mode, query);
  if (!id) return "";
  const card = KNOWLEDGE_CARDS.find((c) => c.id === id);
  const body = card.body.length > KNOWLEDGE_MAX_CHARS ? `${card.body.slice(0, KNOWLEDGE_MAX_CHARS - 1)}…` : card.body;
  return `<knowledge_card mode="${mode}" id="${card.id}">\n## ${card.title}\n${body}\n</knowledge_card>`;
}
