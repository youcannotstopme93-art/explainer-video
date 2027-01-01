/* THE title font: one value, one place.
 * LOCKED by the owner, 1 Jan 2027: Noto Kufi Arabic Black is the title face,
 * decided and closed. No other family, no fallback to another title face, and
 * no the old face in this path (whose own axis could not reach 900). The file is in
 * the repo at assets/fonts/noto-kufi-arabic.ttf (wght 100-900, so 900 is real).
 * Changing this object changes every title — nothing else names a title font.
 */
export const TITLE_FONT = {
  family: "NotoKufiX",
  file: "/assets/fonts/noto-kufi-arabic.ttf",
  weight: 900,
  size: 109,                /* drawn size at 1080: Noto Kufi ink runs ~2.6% tall */              /* the Black end of the variable font's wght axis */
  fallback: "NotoKufiX",
};
