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
