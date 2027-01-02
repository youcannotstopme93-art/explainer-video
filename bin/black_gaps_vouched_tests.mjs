#!/usr/bin/env node
/* blackGaps is a measurement, and a list nobody measured is not evidence.
 *
 *   node bin/black_gaps_vouched_tests.mjs
 *
 * Independent audit (2 Jan 2027): blackGaps: [] made NO_BLACK_FRAMES pass a film
 * that was black from end to end — an empty list is what a clean film and a forged
 * cache both look like. The rule now counts the list only when this run vouches for
 * it: measured now, or read from a cache whose seal verified.
 *
 *   1. an empty list with no vouch from this run is not a pass;
 *   2. a vouched empty list passes — the control;
 *   3. no scan at all fails;
 *   4. a vouched sudden cut fails at any length;
 *   5. a vouched gap longer than the owner's 0.5s fails.
 * A tree without the vouch fails 1: the empty list is a pass there.
 */
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const rule = { threshold: { max_gap_seconds: 0.5 } };
const sudden = [{ start: 0, end: 40, seconds: 40, sudden: true }];
const long = [{ start: 3, end: 4.2, seconds: 1.2 }];

let r = await CHECKS.check_no_black_frames({ blackGaps: [], rule });
t("an empty gap list with no vouch from this run is not a pass", r.result !== "PASS", `${r.result}: ${r.detail}`);

r = await CHECKS.check_no_black_frames({ blackGaps: [], blackGapsVouched: true, rule });
t("a vouched empty list passes", r.result === "PASS", `${r.result}: ${r.detail}`);

r = await CHECKS.check_no_black_frames({ blackGaps: null, blackGapsVouched: true, rule });
t("no scan at all fails", r.result === "FAIL", `${r.result}: ${r.detail}`);

r = await CHECKS.check_no_black_frames({ blackGaps: sudden, blackGapsVouched: true, rule });
t("a vouched sudden cut fails at any length", r.result === "FAIL", `${r.result}: ${r.detail}`);

r = await CHECKS.check_no_black_frames({ blackGaps: long, blackGapsVouched: true, rule });
t("a vouched gap longer than 0.5s fails", r.result === "FAIL", `${r.result}: ${r.detail}`);

console.log(`\n${fails === 0 ? "all cases pass" : fails + " case(s) failed"}`);
process.exit(fails ? 1 : 0);
