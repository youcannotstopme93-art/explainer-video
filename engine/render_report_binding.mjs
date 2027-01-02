/* A render report is a measurement of a film by a version of the code.
 *
 * Independent review, 2 Jan 2027: the cleanroom gate read a report whose titles were
 * measured before the measuring code changed, and reported 125 px for titles the film
 * carries at 104 px. The report is bound to the code that produced it, the film it was
 * measured on, and the measure it used; anything else is re-measured, not read.
 */
export const MEASURE = "plate_delta";

export function bindReport(report, { code, film }) {
  return { ...report, __code: code, __film: film, __measure: MEASURE };
}

export function reportUsable(report, { code, film }) {
  if (!report || typeof report !== "object") return { ok: false, why: "no render report" };
  if (!report.__code) return { ok: false, why: "the report carries no code digest — it cannot be shown to come from this code" };
  if (report.__code !== code) return { ok: false, why: `the report was measured by other code (${String(report.__code).slice(0, 12)} vs ${String(code).slice(0, 12)})` };
  if (report.__film !== film) return { ok: false, why: "the report was measured on another film" };
  if (report.__measure !== MEASURE) return { ok: false, why: `the report uses the ${report.__measure || "unknown"} measure` };
  return { ok: true };
}

/* The heights the gate may use: only rows the plate-cancelling measure produced. */
export function glyphHeights(report) {
  const titles = (report && report.in_film && Array.isArray(report.in_film.titles)) ? report.in_film.titles : [];
  return titles.filter((t) => t.ink_measure === MEASURE && t.ink_height_px != null && t.ink_height_px > 0)
    .map((t) => t.ink_height_px);
}
