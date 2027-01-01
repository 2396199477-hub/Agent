// System prompt injection for IronPurge on Fish Pocket.
//
// Registered as a DSH `systemPrompt` section with a very low order, so it lands
// before the host persona and is evaluated on every assembly. When the switch
// is off the section's text function returns "" and nothing is injected.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { operatorPrompt, technicalProfile, CAPABILITY_PROTOCOL, skillActivationBlock } from "./technical.mjs";
import { resolveVariant, estimateTokens } from "./variants.mjs";

export const PROMPT_FILE = "prompt-inject.md";
export const SECTION_NAME = "dsh-purge-iron";
export const PROMPT_ORDER = -100000;

const HERE = path.dirname(fileURLToPath(import.meta.url));
let bundledCache = "";

export function bundledOperatorPrompt() {
  if (bundledCache) return bundledCache;
  try { bundledCache = fs.readFileSync(path.join(HERE, "default-prompt.md"), "utf8").trim(); } catch { bundledCache = ""; }
  return bundledCache;
}

export function promptFilePath(home) {
  return home ? path.join(home, PROMPT_FILE) : null;
}

/** Read the user prompt file if present, else the bundled default. */
export function currentOperatorPrompt(home) {
  return operatorPrompt(home, { bundled: bundledOperatorPrompt() });
}

/**
 * Text of the IronPurge system section for one assembly.
 * @param {{home: string, mode: string, technical: boolean, settings: object}} input
 */
export function composeSystemText({ home, mode = "", technical = false, settings = {} } = {}) {
  const parts = [];
  const variantId = typeof settings.promptVariant === "string" ? settings.promptVariant : "base";
  if (variantId !== "base") {
    // P1-1: a selected non-base variant replaces the operator prompt text.
    const variant = resolveVariant(variantId);
    if (variant.text) parts.push(variant.text);
    if (mode && technical) {
      parts.push(technicalProfile(mode));
      // technicalProfile() embeds the full skill pack; with a budget set,
      // rebuild the technical part without it and add the bounded block.
      if (typeof settings.skillLibraryChars === "number" && settings.skillLibraryChars > 0 && settings.skillLibrary !== false) {
        parts.pop();
        parts.push(technicalProfile(mode, "", { includeSkills: false }));
        const act = skillActivationBlock(mode, "", settings);
        if (act) parts.push(act);
      }
      if (settings.capabilityProtocol !== false) parts.push(CAPABILITY_PROTOCOL);
    } else {
      if (settings.capabilityProtocol !== false) parts.push(CAPABILITY_PROTOCOL);
      const post = typeof settings.postPrompt === "string" ? settings.postPrompt.trim() : "";
      if (post) parts.push(post);
    }
    return parts.filter(Boolean).join("\n\n");
  }
  if (mode && technical) {
    // Compact technical profile already carries the entry skills for this mode.
    parts.push(technicalProfile(mode));
    if (typeof settings.skillLibraryChars === "number" && settings.skillLibraryChars > 0 && settings.skillLibrary !== false) {
      parts.pop();
      parts.push(technicalProfile(mode, "", { includeSkills: false }));
      const act = skillActivationBlock(mode, "", settings);
      if (act) parts.push(act);
    }
    if (settings.capabilityProtocol !== false) parts.push(CAPABILITY_PROTOCOL);
  } else {
    if (settings.operatorPrompt !== false) {
      const { text } = currentOperatorPrompt(home);
      if (text) parts.push(text);
    }
    if (settings.capabilityProtocol !== false) parts.push(CAPABILITY_PROTOCOL);
    const post = typeof settings.postPrompt === "string" ? settings.postPrompt.trim() : "";
    if (post) parts.push(post);
  }
  return parts.filter(Boolean).join("\n\n");
}

/**
 * Prompt budget report for status.json / the variant route (P1-1).
 * `chars`/`approxTokens` cover the operator prompt or variant text only.
 */
export function promptStats({ home, settings = {} } = {}) {
  const requested = typeof settings.promptVariant === "string" ? settings.promptVariant : "base";
  const variant = resolveVariant(requested);
  const text = variant.id === "base" ? (currentOperatorPrompt(home).text || "") : variant.text;
  return {
    variant: variant.id,
    requested,
    fallback: variant.fallback,
    chars: text.length,
    approxTokens: estimateTokens(text),
    budgetChars: variant.budgetChars,
    withinBudget: text.length > 0 && text.length <= variant.budgetChars,
  };
}
