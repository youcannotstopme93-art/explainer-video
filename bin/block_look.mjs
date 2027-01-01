/* Does a rendered block look alive for its whole length?
 *
 * The owner's three criteria, exactly as he stated them (1 Jan 2027):
 *   black   — zero frames with mean luma < 6 (measured on a 320x180 grey frame)
 *   freeze  — the longest run of consecutive frames whose difference is < 0.10
 *             must be under 3 frames
 *   motion  — mean step > 0.5, and no full second without motion
 *
 * The frames come from the rendered file itself, not from the plate, and the
 * numbers are the measurement: a block that passes here has a picture that is
 * neither black nor frozen anywhere in its length.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const RULES = { BLACK_LUMA: 6, FREEZE_DIFF: 0.10, FREEZE_RUN_MAX: 3, MEAN_STEP_MIN: 0.5, FPS: 30, W: 320, H: 180,
  /* "is there a subject in the frame": the brightest 32x32 region has to stand
   * this far above the median region. Measured on 1 Jan 2027 — smoke over trees
   * 51, the night generated clip 90, the lantern 158, the accepted minterp clip
   * 148. A frame of flat smoke or fog does not clear it; a lantern, a face, a
   * trunk or a ruin does. The floor is a definition of "nothing in the frame",
   * not a taste threshold. */
  PROMINENCE_MIN: 70, FLAT_SECONDS_MAX: 0 };

/* decode the whole clip to 320x180 grey and read every frame's pixels */
export function frames(file) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=${RULES.FPS},scale=${RULES.W}:${RULES.H},format=gray`,
    "-f", "rawvideo", "-"], { maxBuffer: 1024 * 1024 * 512, timeout: 600000 });
  if (r.status !== 0) throw new Error(`ffmpeg could not decode ${file}: ${String(r.stderr).slice(-200)}`);
  const buf = r.stdout, size = RULES.W * RULES.H, n = Math.floor(buf.length / size);
  const out = [];
  for (let i = 0; i < n; i++) out.push(buf.subarray(i * size, (i + 1) * size));
  return out;
}

const mean = (f) => { let s = 0; for (let i = 0; i < f.length; i++) s += f[i]; return s / f.length; };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

export function look(file, rules = RULES) {
  const fs_ = frames(file);
  if (!fs_.length) return { file, frames: 0, ok: false, reason: "no frames decoded" };
  const luma = fs_.map(mean);
  const blackFrames = luma.filter((v) => v < rules.BLACK_LUMA).length;
  const steps = [];
  for (let i = 1; i < fs_.length; i++) steps.push(diff(fs_[i - 1], fs_[i]));
  let run = 0, longest = 0;
  for (const s of steps) { if (s < rules.FREEZE_DIFF) { run++; longest = Math.max(longest, run); } else run = 0; }
  const meanStep = steps.length ? steps.reduce((a, b) => a + b, 0) / steps.length : 0;
  /* peak prominence per frame: brightest 32x32 block against the median block */
  const prom = fs_.map((f) => {
    const bm = [];
    for (let by = 0; by < rules.H; by += 32) for (let bx = 0; bx < rules.W; bx += 32) {
      let s2 = 0, c2 = 0;
      for (let y = by; y < Math.min(by + 32, rules.H); y++) for (let x = bx; x < Math.min(bx + 32, rules.W); x++) { s2 += f[y * rules.W + x]; c2++; }
      bm.push(s2 / c2);
    }
    bm.sort((a, b) => a - b);
    return +(bm[bm.length - 1] - bm[Math.floor(bm.length / 2)]).toFixed(2);
  });
  const promSorted = prom.slice().sort((a, b) => a - b);
  const promMed = promSorted[Math.floor(promSorted.length / 2)] || 0;
  /* a flat stretch: whole seconds whose median prominence is under the floor */
  let flatSeconds = 0, worstFlat = 0;
  for (let i = 0; i + rules.FPS <= prom.length; i += rules.FPS) {
    const sec = prom.slice(i, i + rules.FPS).sort((a, b) => a - b);
    const m = sec[Math.floor(sec.length / 2)];
    if (m < rules.PROMINENCE_MIN) { flatSeconds++; worstFlat = Math.max(worstFlat, m); } else flatSeconds = 0;
    if (flatSeconds > (rules.FLAT_SECONDS_MAX || 0)) break;
  }
  /* a full second without motion: FPS consecutive steps all under the freeze line */
  let stillSecond = false;
  for (let i = 0; i + rules.FPS <= steps.length; i++) {
    let all = true;
    for (let k = 0; k < rules.FPS; k++) if (steps[i + k] >= rules.FREEZE_DIFF) { all = false; break; }
    if (all) { stillSecond = true; break; }
  }
  const reasons = [];
  if (blackFrames > 0) reasons.push(`${blackFrames} black frame(s) (luma < ${rules.BLACK_LUMA})`);
  if (longest >= rules.FREEZE_RUN_MAX) reasons.push(`frozen run of ${longest} frames (limit < ${rules.FREEZE_RUN_MAX})`);
  if (meanStep <= rules.MEAN_STEP_MIN) reasons.push(`mean step ${meanStep.toFixed(3)} (needs > ${rules.MEAN_STEP_MIN})`);
  if (stillSecond) reasons.push("a full second with no motion");
  if (promMed < rules.PROMINENCE_MIN) reasons.push(`nothing stands out in the frame: peak prominence ${promMed} (needs >= ${rules.PROMINENCE_MIN})`);
  if (flatSeconds > (rules.FLAT_SECONDS_MAX || 0)) reasons.push(`${flatSeconds}s with no subject in the frame (prominence under ${rules.PROMINENCE_MIN})`);
  return { file, frames: fs_.length, seconds: +(fs_.length / rules.FPS).toFixed(3),
    blackFrames, minLuma: +Math.min(...luma).toFixed(2), longestStillRun: longest,
    meanStep: +meanStep.toFixed(3), stillSecond, prominence: promMed, flatSeconds, ok: reasons.length === 0, reasons };
}

export function format(r) {
  return `${path.basename(r.file)}: ${r.frames} frames/${r.seconds}s · black ${r.blackFrames} (min luma ${r.minLuma}) · longest still run ${r.longestStillRun} · mean step ${r.meanStep}` +
    (r.ok ? " — PASS" : ` — FAIL: ${r.reasons.join("; ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!files.length) { console.error("usage: node bin/block_look.mjs <block.mp4> [...]"); process.exit(2); }
  let bad = 0;
  for (const f of files) {
    if (!fs.existsSync(f)) { console.error(`${f}: not on disk`); bad++; continue; }
    const r = look(f);
    console.log(format(r));
    if (!r.ok) bad++;
  }
  process.exit(bad ? 1 : 0);
}
