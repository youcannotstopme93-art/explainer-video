/* On-screen numbers are Latin (owner rule, 1 Jan 2027: «أرقام الشاشة لاتينية»).
 *
 * The renderer draws a title exactly as the project writes it, so an
 * Arabic-Indic digit typed into a title reached the frame as ١٥٨٨. This is the
 * one function that turns those digits into Latin ones, and block.html calls it
 * at the single point where a title is drawn. Nothing else in the engine may
 * convert digits: a second converter is a second answer to the same question.
 */
const AR = "٠١٢٣٤٥٦٧٨٩";   /* U+0660-0669, Arabic-Indic */
const FA = "۰۱۲۳۴۵۶۷۸۹";   /* U+06F0-06F9, Extended Arabic-Indic */

export function latinDigits(s) {
  return String(s == null ? "" : s)
    .replace(/[٠-٩]/g, (c) => String(AR.indexOf(c)))
    .replace(/[۰-۹]/g, (c) => String(FA.indexOf(c)))
    .replace(/\u066C/g, ",")   /* ٬ Arabic thousands separator */
    .replace(/\u066B/g, ".");  /* ٫ Arabic decimal separator */
}

export function hasArabicDigits(s) {
  return /[٠-٩۰-۹]/.test(String(s == null ? "" : s));
}
