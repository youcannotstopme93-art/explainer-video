import fs from "node:fs";
import path from "node:path";
/* Why a title is on screen.
 *
 * The owner's rule (1 Jan 2027): every title has a purpose — it clarifies a
 * fact, it highlights a name or a date, it carries a narrative turn, or it
 * confirms a point. A title that is merely in sync is not yet justified: sync
 * says WHEN, purpose says WHY. A title with no purpose is a defect, and so is a
 * title that repeats what is already written on the screen beside it.
 */
/* the list is the constitution's TITLE_PURPOSE threshold when it states one: a rule that
 * names four purposes and a module that names its own four are two lists that can drift */
export const PURPOSES = (() => {
  try {
    const doc = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "config", "constitution.json"), "utf8"));
    const t = ((doc.rules || []).find((r) => r.id === "TITLE_PURPOSE") || {}).threshold || {};
    return Array.isArray(t.purposes) && t.purposes.length ? t.purposes : ["clarify", "name_or_date", "transition", "confirm"];
  } catch { return ["clarify", "name_or_date", "transition", "confirm"]; }
})();

const ARABIC_PURPOSE = {
  "توضيح": "clarify", "شرح": "clarify",
  "اسم أو تاريخ": "name_or_date", "اسم": "name_or_date", "تاريخ": "name_or_date",
  "انتقال": "transition", "انتقال سردي": "transition",
  "تأكيد": "confirm", "تأكيد نقطة": "confirm",
};

/* A title's purpose: what it declares, or what its own words make it. Inference
 * is limited to the two cases the owner named as self-evident — a year or a
 * proper name — and it is reported as inferred, never as declared. */
export function purposeOf(title, keepEntities) {
  const declared = String(title.purpose || "").trim();
  if (declared) {
    const code = ARABIC_PURPOSE[declared] || declared.toLowerCase();
    if (PURPOSES.includes(code)) return { purpose: code, how: "declared" };
    return { purpose: null, how: "declared but not one of the four", declared };
  }
  const toks = String(title.text || "").split(/\s+/).filter(Boolean);
  if (toks.some((t) => /^\d{3,4}$/.test(t))) return { purpose: "name_or_date", how: "inferred: a year" };
  if (keepEntities && toks.length && toks.every((t) => keepEntities.has(t))) return { purpose: "name_or_date", how: "inferred: a proper name" };
  return { purpose: null, how: "no purpose declared and none evident" };
}
