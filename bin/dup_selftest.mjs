/* Negative test for DUPLICATE_MATERIAL.
 *
 * A rule that cannot reject a real duplicate is not a rule. This builds two
 * short films out of the episode's own plates — one with no repeated material,
 * one that repeats the same 20 seconds at a different place in time — and
 * asserts the checker passes the first and rejects the second.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { duplicateMaterial } from "./dupscan.mjs";

const ff = (args) => {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr.slice(-300)}`);
};
// An episode directory may be passed; without one the test builds its own two
// plates, so the suite runs anywhere and never assumes another episode's path.
const projectDir = process.argv[2] || null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duptest-"));
let plate;
if (projectDir) {
  const EP = JSON.parse(fs.readFileSync(path.join(projectDir, "episode.json"), "utf8"));
  // the plate paths come from the episode itself — never from a guessed filename
  plate = (id) => path.join(projectDir, EP.blocks.find((b) => b.id === id).plate);
} else {
  const a = path.join(tmp, "plate_a.mp4"), b = path.join(tmp, "plate_b.mp4");
  ff(["-f", "lavfi", "-i", "testsrc2=size=640x360:rate=25:duration=20", "-c:v", "libx264", "-pix_fmt", "yuv420p", a]);
  ff(["-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=20", "-c:v", "libx264", "-pix_fmt", "yuv420p", b]);
  plate = (id) => (id === "b01" ? a : b);
}

// clean film: 20 s of one plate followed by 20 s of another
const clean = path.join(tmp, "clean.mp4");
ff(["-i", plate("b01"), "-i", plate("b02"), "-filter_complex",
  "[0:v]trim=start=0:end=20,setpts=PTS-STARTPTS[a];[1:v]trim=start=0:end=20,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0,scale=640:360,format=yuv420p[v]",
  "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "18", "-r", "25", clean]);

// duplicate film: the same 20 seconds twice
const dupe = path.join(tmp, "dupe.mp4");
ff(["-i", plate("b01"), "-filter_complex",
  "[0:v]trim=start=0:end=20,setpts=PTS-STARTPTS,scale=640:360,format=yuv420p,split[a][b];[a][b]concat=n=2:v=1:a=0[v]",
  "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "18", "-r", "25", dupe]);

const opts = { fps: 1, dhashMax: 8, psnrMin: 35, minSeparation: 5 };
const cleanRes = await duplicateMaterial(clean, opts);
const dupeRes = await duplicateMaterial(dupe, opts);
const cleanPass = cleanRes.pairs_at_or_above_psnr === 0;
const dupeCaught = dupeRes.pairs_at_or_above_psnr > 0;
console.log(JSON.stringify({
  clean: { pairs: cleanRes.pairs_at_or_above_psnr, worst: cleanRes.worst_psnr_pair, verdict: cleanPass ? "PASS (correctly finds nothing)" : "FAIL (false positive)" },
  dupe: { pairs: dupeRes.pairs_at_or_above_psnr, top: dupeRes.duplicates.slice(0, 3), verdict: dupeCaught ? "FAIL (correctly rejects the duplicate)" : "PASS (missed a real duplicate)" },
  selftest: cleanPass && dupeCaught ? "PASS" : "FAIL",
}, null, 1));
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(cleanPass && dupeCaught ? 0 : 1);
