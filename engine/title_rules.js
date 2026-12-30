/* Which titles are allowed on screen.
 *
 * The owner's rule (30 Dec): a title survives only when the narration itself is
 * the information — a year, a number, a proper name, or the carved word. A
 * title that is a fragment of a sentence is removed, not fixed: «بس / الأكل»
 * and «على / الشط» are teleprompter, not graphics. The list of names lives in
 * config/title_keep.json so the rule is data, not taste.
 */
import fs from "node:fs";
import path from "node:path";

export function normTitle(s) {
  return String(s == null ? "" : s)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function loadKeep(systemRoot) {
  const f = path.join(systemRoot, "config/title_keep.json");
  const cfg = JSON.parse(fs.readFileSync(f, "utf8"));
  return { ...cfg, entities: new Set(cfg.entities.map(normTitle)) };
}

/* returns { keep, why, priority } — priority orders two titles that are too
 * close together: a year beats a name, a name beats nothing (a fragment never
 * reaches this point) */
export function classifyTitle(text, gold, keep) {
  // the decision is made on the main line only. The gold line is the rest of
  // the same spoken phrase and travels with its title; it never rescues one.
  const toks = normTitle(text || "").split(" ").filter(Boolean);
  if (!toks.length) return { keep: false, why: "empty", priority: 0 };
  const MONTHS = ["يناير", "فبراير", "مارس", "ابريل", "مايو", "يونيو", "يوليو", "اغسطس", "سبتمبر", "اكتوبر", "نوفمبر", "ديسمبر"];
  // a year stands on its own. A two-digit number only means something with a
  // month or the word "سنة" beside it; "20" alone is a duration, not a title.
  if (toks.some((t) => /^\d{3,4}$/.test(t))) return { keep: true, why: "a year", priority: 3 };
  if (toks.some((t) => /^\d{1,2}$/.test(t)) && toks.some((t) => MONTHS.includes(t) || t === "سنه"))
    return { keep: true, why: "a date", priority: 3 };
  if (toks.length <= 3 && toks.every((t) => keep.entities.has(t))) return { keep: true, why: "a proper name", priority: 2 };
  return { keep: false, why: "fragment of a sentence", priority: 0 };
}
