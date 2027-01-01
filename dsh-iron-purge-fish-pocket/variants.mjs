// Prompt variants for IronPurge on Fish Pocket (P1-1).
//
// A variant is a plain Markdown file under `variants/` that replaces the
// bundled operator prompt when selected through `settings.promptVariant`.
// "base" keeps the historical behaviour (custom prompt-inject.md, else the
// bundled default-prompt.md). All variant texts are original to this
// repository; char budgets are enforced by tests and reported in status.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const VARIANTS_DIR = path.join(HERE, "variants");

export const VARIANT_IDS = Object.freeze(["base", "code", "concise"]);
export const VARIANT_LABELS = Object.freeze({ base: "基础（沿用当前提示词）", code: "代码优先", concise: "精简交付" });
export const VARIANT_LIMITS = Object.freeze({ base: 2000, code: 4000, concise: 2000 });

/** Rough token estimate: CJK chars ≈ 1 token each, other chars ≈ 4 per token. */
export function estimateTokens(text = "") {
  const source = String(text || "");
  let cjk = 0;
  let other = 0;
  for (const ch of source) {
    if (/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch)) cjk += 1;
    else other += 1;
  }
  return Math.ceil(cjk + other / 4);
}

/** Read one variant file; unknown ids fall back to "base". */
export function readVariant(id) {
  const key = VARIANT_IDS.includes(id) ? id : "base";
  try {
    const text = fs.readFileSync(path.join(VARIANTS_DIR, `${key}.md`), "utf8").replace(/^\uFEFF/, "").trim();
    return { id: key, file: `variants/${key}.md`, text, chars: text.length };
  } catch {
    return { id: key, file: `variants/${key}.md`, text: "", chars: 0 };
  }
}

/** Resolve a requested variant id and report whether a fallback happened. */
export function resolveVariant(requested) {
  const id = typeof requested === "string" && VARIANT_IDS.includes(requested) ? requested : "base";
  const base = readVariant(id);
  const fallback = id !== requested;
  return {
    ...base,
    requested: typeof requested === "string" ? requested : "",
    fallback,
    label: VARIANT_LABELS[id] || id,
    budgetChars: VARIANT_LIMITS[id] || VARIANT_LIMITS.base,
    approxTokens: estimateTokens(base.text),
  };
}

/** Metadata for the HTTP route (no prompt bodies in the list). */
export function listVariants() {
  return VARIANT_IDS.map((id) => {
    const variant = resolveVariant(id);
    return {
      id: variant.id,
      label: variant.label,
      file: variant.file,
      chars: variant.chars,
      approxTokens: variant.approxTokens,
      budgetChars: variant.budgetChars,
      withinBudget: variant.chars > 0 && variant.chars <= variant.budgetChars,
    };
  });
}
