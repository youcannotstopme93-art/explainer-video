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
  size: 96,                 /* drawn size at 1080. Measured on a rendered frame: at
                             * 109 the ink came out 119 px tall, 7 px over the active
                             * v1 reference's 112 px ceiling. 96 puts it at ~105 px,
                             * inside 93-112. The reference was not touched (owner,
                             * 2027-01-01); the drawn size is what moved. */              /* the Black end of the variable font's wght axis */
  fallback: "NotoKufiX",
};
