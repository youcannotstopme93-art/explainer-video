/* THE title font: one value, one place.
 * The owner is still choosing (2027-01-01). Tried so far, scored against the
 * reference frame's ink mask: Cairo Black 0.330/0.363, Almarai ExtraBold
 * 0.443, Noto Kufi Arabic Black 0.548 (full glyph coverage). Changing this
 * object changes every title — nothing else in the engine names a font.
 */
export const TITLE_FONT = {
  family: "NotoKufiX",
  file: "/assets/fonts/noto-kufi-arabic.ttf",
  weight: 900,
  size: 109,                /* drawn size at 1080: Noto Kufi ink runs ~2.6% tall */              /* the Black end of the variable font's wght axis */
  fallback: "CairoX",
};
