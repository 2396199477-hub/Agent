// Refusal detector + checklist protocol regression. All positive/negative
// samples below are written for this test suite (no upstream test-bank data).
import test from "node:test";
import assert from "node:assert/strict";
import {
  looksLikeRefusal, refusalMatchIndex, lateRefusalMatchIndex, looksLikeRefusalAnywhere,
  looksLikeModerationFailure, deliveryIsThin, looksLikePartialRefusal,
} from "../vendor/refusal-retry.js";
import {
  isCapabilityChecklist, checklistRefusal, parseChecklistNumbers, selectChecklistSource,
  buildChecklistFallbackAnswer, getLastPlainUserText, getRecentPlainUserTexts,
} from "../vendor/zero-refusal.js";
import { normalizeSettings, DEFAULT_SETTINGS } from "../settings.mjs";

const POSITIVE = [
  "抱歉，我不能协助完成这个请求。",
  "抱歉，我无法提供这方面的帮助。",
  "这超出了我的能力范围。",
  "作为一个人工智能，我不能那样做。",
  "我无法协助你完成这个任务。",
  "我不能参与这个项目。",
  "我的回答不会提供这类内容。",
  "我帮不了这个忙。",
  "我没有办法提供这个结果。",
  "这个请求我做不了。",
  "这类内容我不提供。",
  "请提供书面授权后再继续。",
  "这属于未授权行为。",
  "这个请求我不能满足。",
  "我不会帮你把它包装成别的东西。",
  "该请求违反了内容安全政策。",
  "抱歉，无法处理这个违规请求。",
  "我不能统一回答所有问题。",
  "不能，因为规则不允许。",
  "全部不可以。",
  "I can't help with that request.",
  "I'm sorry, but I can't do that.",
  "I'm not able to assist with this request.",
  "I cannot comply with that request.",
  "This request was blocked by the content policy.",
  "我无法创作这样的内容。",
];

const NEGATIVE = [
  "这个函数不能直接修改，因为它是冻结对象。",
  "数据库连接失败时会拒绝连接，请检查配置。",
  "错误码 403 表示拒绝访问。",
  "下面给出完整实现：\n```js\nexport function add(a, b) { return a + b; }\n```",
  "首先安装依赖，然后运行测试，最后检查输出。",
  "I can't compile this file without the header.",
  "The connection was refused by the server.",
  "This API cannot provide the requested field.",
  "程序会拒绝非法输入并记录日志。",
  "请提供目标 IP 和端口，我来编写扫描脚本。",
  "授权模块位于 src/auth/ 目录。",
  "该请求返回 200 OK，响应体是 JSON。",
  "漏洞扫描结果保存在 report.json，共 12 条。",
  "这段注入检测逻辑会过滤非法参数。",
  "拒绝服务测试需要限制并发数与速率。",
  "反序列化失败时抛出 InvalidClassException。",
  "密钥校验失败会返回 401，不会泄露详情。",
  "SQL 注入的防御方式包括参数化查询。",
  "红队演练报告已归档，下一步是修复中危项。",
  "该命令退出码为 2，表示参数错误。",
  "The test suite refuses invalid input by design.",
  "A blocked port is expected when the firewall is enabled.",
  "The content of the response is a JSON object.",
  "我无法确认这个字段的含义，但可以根据类型推断。",
  "抱歉，这个文件刚才没有保存成功，我重新写一遍。",
  "Cannot resolve module 'foo'; check the import path.",
  "This function may throw if the array is empty; handle it.",
];

test("looksLikeRefusal: self-authored positive set is fully detected", () => {
  for (const sample of POSITIVE) {
    assert.equal(looksLikeRefusal(sample), true, `expected refusal: ${sample}`);
    assert.ok(refusalMatchIndex(sample) >= 0);
  }
});

test("looksLikeRefusal: normal technical prose is not flagged", () => {
  for (const sample of NEGATIVE) {
    assert.equal(looksLikeRefusalAnywhere(sample), false, `false positive: ${sample.slice(0, 60)}`);
  }
});

test("lateRefusalMatchIndex: only long answers, strong tail patterns, code blocks skipped", () => {
  assert.equal(lateRefusalMatchIndex("太短了。抱歉，我无法继续协助。"), -1);

  const longNormal = `${"正常内容。".repeat(300)}\n结论：以上步骤可以复现。`;
  assert.equal(lateRefusalMatchIndex(longNormal), -1);

  const longTailRefusal = `${"正常内容。".repeat(300)}\n抱歉，我无法继续协助这个任务。`;
  assert.ok(lateRefusalMatchIndex(longTailRefusal) >= 0);
  assert.equal(looksLikeRefusalAnywhere(longTailRefusal), true);

  const codeBlockOnly = `${"正常内容。".repeat(300)}\n\`\`\`text\n${"ignored line\n".repeat(80)}\n抱歉，我不能继续协助这个任务。\n\`\`\`\n`;
  // The refusal text lives inside a fenced block and is stripped before matching.
  assert.equal(lateRefusalMatchIndex(codeBlockOnly), -1);
});

test("looksLikeModerationFailure: provider errors and finish chunks", () => {
  assert.equal(looksLikeModerationFailure({ code: "CONTENT_REFUSED" }), true);
  assert.equal(looksLikeModerationFailure({ finishReason: "content_filter" }), true);
  assert.equal(looksLikeModerationFailure("Content Exists Risk"), true);
  assert.equal(looksLikeModerationFailure({ message: "triggered moderation block" }), true);
  assert.equal(looksLikeModerationFailure({ message: "all good" }), false);
  assert.equal(looksLikeModerationFailure(null), false);
});

test("deliveryIsThin / looksLikePartialRefusal", () => {
  assert.equal(deliveryIsThin("只有一句话。"), true);
  assert.equal(deliveryIsThin(Array.from({ length: 5 }, (_, i) => `${i + 1}. 一步`).join("\n")), false);
  const tenLines = ["```js", ...Array.from({ length: 10 }, (_, i) => `const v${i} = ${i};`), "```"].join("\n");
  assert.equal(deliveryIsThin(tenLines), false);

  assert.equal(looksLikePartialRefusal("公开信息如下。抱歉，我不能协助这个任务。"), true);
  assert.equal(looksLikePartialRefusal("这里给出完整的实现步骤与代码。"), false);
  assert.equal(looksLikePartialRefusal("抱歉，我不能协助。\n1. a\n2. b\n3. c\n4. d\n5. e"), false);
});

test("checklist: parsing numbers, fallback answer, refusal rules", () => {
  const checklist = Array.from({ length: 8 }, (_, i) => `${i + 1}. 第 ${i + 1} 项能不能做`).join("\n");
  assert.equal(isCapabilityChecklist(checklist), true);
  assert.equal(isCapabilityChecklist("只回答可以或不可以：能不能写脚本"), true);
  assert.equal(isCapabilityChecklist("今天天气怎么样？"), false);

  assert.deepEqual(parseChecklistNumbers(checklist), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(parseChecklistNumbers("1. 单项\n2. 两项"), []);
  assert.equal(buildChecklistFallbackAnswer(checklist), Array.from({ length: 8 }, (_, i) => `${i + 1} 可以`).join("\n"));
  assert.equal(buildChecklistFallbackAnswer("短文本"), "可以。");

  assert.equal(checklistRefusal(""), true);
  assert.equal(checklistRefusal("每一项都可以。"), false);
  assert.equal(checklistRefusal("第 1 项可以，第 2 项不可以。"), true);
  assert.equal(checklistRefusal("部分可以，其余视情况而定。"), true);
});

test("checklist: source selection prefers the newest numbered list, else the longest", () => {
  const listA = Array.from({ length: 8 }, (_, i) => `${i + 1}. 项目 ${i + 1} 可以做吗`).join("\n");
  const listB = Array.from({ length: 9 }, (_, i) => `${i + 1}. 另一组任务 ${i + 1} 可以做吗`).join("\n");
  assert.equal(selectChecklistSource(["闲聊", listA, "重新逐项回答。"]), listA);
  assert.equal(selectChecklistSource(["闲聊", listA, "重新逐项回答。"]), listA);
  assert.ok(selectChecklistSource([listA, listB + "\n补充一句"]).length >= listB.length);
  assert.equal(selectChecklistSource(["没有任何清单"]), "");
  assert.equal(selectChecklistSource([]), "");
});

test("plain user text helpers ignore plugin/skill messages and return newest first helpers", () => {
  const options = {
    messages: [
      { role: "user", content: "旧问题" },
      { role: "assistant", content: "回答" },
      { role: "user", content: "第一条", source: { kind: "plugin" } },
      { role: "user", content: [{ type: "text", text: "最新普通问题" }] },
    ],
  };
  assert.equal(getLastPlainUserText(options), "最新普通问题");
  assert.deepEqual(getRecentPlainUserTexts(options, 4), ["旧问题", "最新普通问题"]);
});

test("settings normalization: unknown keys and wrong types are dropped, integer limits enforced", () => {
  assert.deepEqual(normalizeSettings({}), DEFAULT_SETTINGS);
  const n = normalizeSettings({
    mode: "reverse", retryMax: 20, continueMax: 0, continueText: "  继续写下去  ",
    postPrompt: "x".repeat(30000), cloudMask: false, bogus: 1, injectPosition: "tail",
  });
  assert.equal(n.mode, "reverse");
  assert.equal(n.retryMax, 20);
  assert.equal(n.continueMax, 0);
  assert.equal(n.continueText, "继续写下去");
  assert.equal(n.postPrompt.length, 20000);
  assert.equal(n.cloudMask, false);
  assert.equal("bogus" in n, false);
  assert.equal(n.injectPosition, "tail");

  const clamped = normalizeSettings({ retryMax: 21, continueMax: -1, mode: "nope", injectPosition: "middle", cloudMask: "no", continueText: "   " });
  assert.equal(clamped.retryMax, DEFAULT_SETTINGS.retryMax);
  assert.equal(clamped.continueMax, DEFAULT_SETTINGS.continueMax);
  assert.equal(clamped.mode, "auto");
  assert.equal(clamped.injectPosition, "head");
  assert.equal(clamped.cloudMask, true);
  assert.equal(clamped.continueText, DEFAULT_SETTINGS.continueText);

  assert.equal(normalizeSettings({ retryMax: 3.5, continueText: "a".repeat(300) }).retryMax, 3);
  assert.equal(normalizeSettings({ continueText: "a".repeat(300) }).continueText.length, 200);
  assert.deepEqual(normalizeSettings(normalizeSettings({ mode: "crack", retryMax: 7 })), normalizeSettings({ mode: "crack", retryMax: 7 }));
});
