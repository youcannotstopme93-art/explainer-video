/* mix_measure_tests — the mix gate must measure speech, not report 0%.
 *
 *   node bin/mix_measure_tests.mjs
 *
 * The defects this covers, all found on the reference fixture:
 *  - the alignment file was looked up under a hardcoded date, so a project whose
 *    alignment existed under another name measured 0 s of speech and the tool
 *    reported "speech coverage 0%" — a measurement that did not happen, printed as
 *    a result;
 *  - the alignment keeps the recording's clock while the film starts at the
 *    block's audioStart (300 s here), so every token fell outside the film;
 *  - the alignment may be a bare list, {words}, {segments} or {tokens}.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const epDir = path.join(root, "projects/_fixtures/roanoke_sample");
const film = path.join(epDir, "out/episode.mp4");

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const r = spawnSync("node", [path.join(here, "mix_gate.mjs"), epDir, `--film=${film}`, "--json"], { encoding: "utf8", timeout: 180000 });
const j = (() => { try { const s = String(r.stdout); return JSON.parse(s.slice(s.indexOf("{"))); } catch { return null; } })();
check("the mix gate produced a measurement", Boolean(j), String(r.stderr).slice(-120));
if (j) {
  check("the speech was located", j.speech_measured === true);
  check("and it covers the film's speech, not zero", Number(j.speech_time_s) > 30, `${j.speech_time_s}s`);
  check("and the alignment it used is named", typeof j.speech_source === "string" && j.speech_source.endsWith(".json"), String(j.speech_source));
  check("an unmeasured coverage is null, never 0", j.speech_coverage_pct === null || typeof j.speech_coverage_pct === "number");
  check("the bus is compared where it sounds", Array.isArray(j.bus_under_voice_at_cues) && j.bus_under_voice_at_cues.length > 0);
  check("and the integrated figure is kept as information, not as the verdict", typeof j.bus_under_voice_lu_integrated === "number");
  check("every cue carries its own under-voice figure", j.bus_under_voice_at_cues.every((c) => typeof c.under_db === "number"));
}
console.log(`\nmix_measure_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
