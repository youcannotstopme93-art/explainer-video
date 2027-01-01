/* THE gold rule: one value, one place.
 *
 * LOCKED by the owner, 1 Jan 2027 (through two corrections that same afternoon):
 *   · the rule keeps its ORIGINAL approved small form — 290 px wide, 2.5 px
 *     thick. It is not an underline of the number and it does not stretch to the
 *     gold part or to the line;
 *   · what moved is the DISTANCE: 6 px from the last lit row of the gold part's
 *     own ink, not from the line box, not from the span box, and not from the
 *     font metric. The gold part is the digits, and Latin digits do not sit on
 *     the Arabic words' baseline;
 *   · it sits centred under the gold part, below it.
 *
 * Every other definition of the rule is retired: the 290x2.5 block in
 * gov/title_spec, the 4-5 px band in the v1 reference, and the two CSS rules in
 * block.html (.tt .k border and .tt .r). bin/gold_rule_single_source_tests.mjs
 * scans the whole repository and fails on a second definition.
 */
export const GOLD_RULE = {
  side: "below",              /* under the gold part, never above it */
  gap_from_ink_px: 6,         /* from the last lit row of the gold part's own ink */
  thickness_px: 2.5,          /* the original approved thickness */
  width_px: 290,              /* the original approved width — small, not an underline */
  align: "centre_on_gold_ink",
  gradient: ["#c9a227", "#f0d47a"],
};
