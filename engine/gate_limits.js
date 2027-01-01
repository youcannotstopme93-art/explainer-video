/* gate_limits — the numbers a gate enforces live in exactly one place.
 *
 * The gap limit used to exist in three shapes at once: 3.0 in the gate's own
 * usage line, 3.0 in docs/RULES.md, and 20.0 in the code. The gate passed the
 * film on 20.0 and rejected it 59 times on 3.0, so "did the gate pass" depended
 * on which number a reader believed. The owner's rule is the 20 s one: no more
 * than twenty seconds of a block may pass with no graphic on screen.
 *
 * Every consumer imports this value; a test asserts that the doc, the usage
 * line and the default all still agree with it.
 */
export const MAX_GAP_SECONDS = 20;

/* Where the number is allowed to appear in prose, so the parity test knows
 * exactly which lines it is checking. */
export const MAX_GAP_SOURCES = [
  "docs/RULES.md",
  "bin/elements_gate.mjs",
];

/* Which stretches of a block carry nothing on screen.
 *
 * A TITLE IS NOT NOTHING. The rule this serves says a block may not run 20 s
 * with no graphic; it was applied to elements only, so a block whose picture is
 * carried by titles — which is what the owner asked for: titles are the graphic
 * on the sentence that matters — failed for having exactly that. Titles now
 * count as coverage (owner, 1 Jan 2027). */
export function uncoveredSpans(spans, seconds) {
  const sorted = [...spans].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out = [];
  let cursor = 0;
  for (const [a, b] of sorted) {
    if (a - cursor > 0.001) out.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (seconds - cursor > 0.001) out.push([cursor, seconds]);
  return out.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2), +(b - a).toFixed(2)]);
}
