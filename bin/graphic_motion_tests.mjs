/* graphic_motion_tests — the stutter rule measures the film, not nothing.
 *
 *   node bin/graphic_motion_tests.mjs
 *
 * The defect: the tool sought the film to each block's audioStart, which is a
 * position in the approved recording (300 s here), not in the film. It found no
 * frames, reported "0 element windows", and the rule sat UNVERIFIED on a film with
 * six animated elements — a measurement that never ran, recorded as if it had.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const epDir = path.join(root, "projects/_fixtures/roanoke_sample");

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const r = spawnSync(process.execPath, [path.join(here, "graphic_motion.mjs"), "--film", path.join(epDir, "out/episode.mp4"),
  "--episode", path.join(epDir, "episode.json"), "--json"], { encoding: "utf8", maxBuffer: 1 << 26 });
const s = (() => { try { return JSON.parse(r.stdout).summary; } catch { return null; } })();
check("the tool produced a summary", Boolean(s), String(r.stderr).slice(-120));
if (s) {
  check("it found the film's elements", Number(s.elements) >= 6, `${s.elements} element windows`);
  check("and measured their frames", Number(s.frames_measured) > 900, `${s.frames_measured} frames`);
  check("it reports repeated frames rather than guessing", typeof s.identical_frames === "number");
  check("and the map's travel was measured", Number(s.map_travel_min) > 0, String(s.map_travel_min));
}
console.log(`\ngraphic_motion_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
