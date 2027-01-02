#!/usr/bin/env node
/* A render report is only read when it was produced by this code, on this film, by
 * the plate-cancelling measure. */
import { bindReport, reportUsable, glyphHeights } from "../engine/render_report_binding.mjs";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const CODE = "c".repeat(64), FILM = "f".repeat(64);
const rows = (measure, heights) => ({ in_film: { titles: heights.map((h) => ({ ink_height_px: h, ink_measure: measure })) } });

const good = bindReport(rows("plate_delta", [104, 104, 104]), { code: CODE, film: FILM });
t("a report from this code, this film and this measure is usable", reportUsable(good, { code: CODE, film: FILM }).ok);

t("a report with no code digest is refused", !reportUsable(rows("plate_delta", [104]), { code: CODE, film: FILM }).ok);
t("a report from other code is refused", !reportUsable({ ...good, __code: "d".repeat(64) }, { code: CODE, film: FILM }).ok);
t("a report on another film is refused", !reportUsable({ ...good, __film: "e".repeat(64) }, { code: CODE, film: FILM }).ok);
t("a report using the absolute measure is refused", !reportUsable({ ...good, __measure: "absolute" }, { code: CODE, film: FILM }).ok);

t("only plate-cancelling rows are used", glyphHeights(rows("absolute", [171, 171])).length === 0);
t("plate-cancelling rows come through", glyphHeights(good).length === 3);

const rule = { threshold: { min_px: 93, max_px: 112 } };
let r = await CHECKS.check_visible_glyph_height({ renderReport: rows("absolute", [125, 125, 125]), rule });
t("an absolute-only report is UNVERIFIED, not a number", r.result === "UNVERIFIED", r.detail);
r = await CHECKS.check_visible_glyph_height({ renderReport: rows("plate_delta", [104, 104, 125]), rule });
t("the film's own 104 px passes the approved window", r.result === "MEASURED", r.detail);
r = await CHECKS.check_visible_glyph_height({ renderReport: rows("plate_delta", [125, 125, 125]), rule });
t("titles that really are 125 px still fail", r.result === "FAIL", r.detail);

process.exit(fails ? 1 : 0);
