#!/usr/bin/env node
/* An empty gap list is evidence only when this run vouches for it.
 *
 * Independent audit (2 Jan 2027): blackGaps: [] made NO_BLACK_FRAMES pass a film
 * that was black from end to end. The path is closed; this closes the function.
 */
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const rule = { threshold: { max_gap_seconds: 0.5 } };

let r = await CHECKS.check_no_black_frames({ blackGaps: [], rule });
t("an unvouched empty list does not pass", r.result !== "PASS", `${r.result}: ${r.detail}`);

r = await CHECKS.check_no_black_frames({ blackGaps: [], blackGapsVouched: true, rule });
t("a vouched empty list passes", r.result === "PASS", r.detail);

r = await CHECKS.check_no_black_frames({ blackGaps: null, blackGapsVouched: true, rule });
t("no scan at all still fails", r.result === "FAIL", r.detail);

r = await CHECKS.check_no_black_frames({ blackGaps: [{ start: 0, end: 40, seconds: 40, sudden: true }], blackGapsVouched: true, rule });
t("a vouched sudden gap fails", r.result === "FAIL", r.detail);

r = await CHECKS.check_no_black_frames({ blackGaps: [{ start: 0, end: 40, seconds: 40, sudden: true }], rule });
t("an unvouched real gap is still not a pass", r.result !== "PASS", `${r.result}`);

process.exit(fails ? 1 : 0);
