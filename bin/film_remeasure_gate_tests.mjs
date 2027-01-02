#!/usr/bin/env node
/* The gate's second pass must measure the film that is on disk now.
 *
 *   node bin/film_remeasure_gate_tests.mjs [--project projects/second_test]
 *
 * Positive: the gate prints "pass 2 measures again: N frames" and N is the frame
 * count ffprobe reads from the film.
 * Adversarial: the film is replaced with a shorter one after a run has already
 * measured it; the second run must report the new film's count. A pass that
 * re-read the earlier pass's sealed numbers would report the old count — which
 * is exactly the defect this guards.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const argv = process.argv.slice(2);
const pi = argv.indexOf("--project");
const PROJECT = path.resolve(process.cwd(), pi > -1 ? argv[pi + 1] : "projects/second_test");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "remeasure-gate-"));
const work = path.join(dir, "p");
fs.cpSync(PROJECT, work, { recursive: true });
const film = path.join(work, "out", "film.mp4");
if (!fs.existsSync(film)) { console.log(`SKIP no film in ${path.relative(process.cwd(), PROJECT)}/out — this test needs a built project`); process.exit(2); }

const probeFrames = (f) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", f], { encoding: "utf8" });
  const n = parseInt((r.stdout || "").trim(), 10);
  return Number.isFinite(n) ? n : null;
};
const runGate = () => {
  const r = spawnSync("node", ["bin/basira.mjs", work, "--only=gate"], { encoding: "utf8", timeout: 300000 });
  return `${r.stdout || ""}${r.stderr || ""}`;
};
const pass2 = (out) => {
  const m = out.match(/pass 2 measures again: (\d+) frames, (\d+) black gaps/);
  return m ? { frames: +m[1], gaps: +m[2] } : null;
};

/* ---- positive: pass 2 measures, and the number is the film's own ---- */
const trueFrames = probeFrames(film);
const first = pass2(runGate());
t("the gate prints a second-pass measurement", first !== null, first ? JSON.stringify(first) : "no 'pass 2 measures again' line");
t("the second pass reports the frame count of the film on disk", first !== null && first.frames === trueFrames, `measured ${first && first.frames} · ffprobe ${trueFrames}`);

/* ---- adversarial: the film changes under a cache that already measured it ---- */
const short = path.join(dir, "short.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=320x180:r=30:d=2", "-pix_fmt", "yuv420p", short]);
fs.copyFileSync(short, film);
const shortFrames = probeFrames(film);
const second = pass2(runGate());
t("a film replaced after a measurement is measured again, not remembered",
  second !== null && second.frames === shortFrames && shortFrames !== trueFrames,
  `measured ${second && second.frames} · ffprobe ${shortFrames} · the earlier run said ${first && first.frames}`);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${fails === 0 ? "all cases pass" : fails + " case(s) failed"}`);
process.exit(fails ? 1 : 0);
