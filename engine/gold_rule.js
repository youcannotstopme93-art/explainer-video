/* THE gold rule: one value, one place.
 *
 * LOCKED by the owner, 1 Jan 2027: the rule is state 1 of the six-state sheet —
 * under the keyword, 6 px from the WORD'S INK (not from its line box, which
 * carries ascender and descender space the glyphs never fill), 5 px thick, as
 * long as the keyword, on the approved gold gradient.
 *
 * Every other definition of the rule is retired: the 290x2.5 px block in
 * gov/title_spec, the 4-5 px band in the v1 reference, and the two CSS rules in
 * block.html (.tt .k border and .tt .r). bin/gold_rule_single_source_tests.mjs
 * scans the whole repository and fails on a second definition.
 */
export const GOLD_RULE = {
  side: "below",              /* under the keyword, never above it */
  gap_from_ink_px: 6,         /* from the bottom of the glyphs, not the line box */
  thickness_px: 5,
  length: "keyword",          /* exactly the keyword's own width */
  gradient: ["#c9a227", "#f0d47a"],
};
