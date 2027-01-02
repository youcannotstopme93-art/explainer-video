/* A fast run is a development reading, never a delivery verdict.
 *
 * Independent audit (2 Jan 2027): fast mode measured half the blocks and could
 * still exit 0 with a PASS that a delivery step would accept.
 */
export function downgradeFast(decision, fast) {
  return fast && decision === "PASS" ? "UNVERIFIED" : decision;
}
