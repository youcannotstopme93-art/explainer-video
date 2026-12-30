#!/usr/bin/env node
/* Composite the approved subscribe button onto a finished film.
 *
 * The film is not rebuilt: the button is laid over the picture at the approved
 * times, for the length of the approved clip, at the keyed layer's own bbox.
 * The input film is never modified; the output is a new file with its own hash,
 * and a record is written next to it (out/subscribe_overlay.json).
 *
 *   node bin/overlay_subscribe.mjs <projectDir> [--film=PATH] [--out=PATH]
 *
 * Needs out/subscribe_button/key.json + f_%04d.png, which bin/subbutton.mjs
 * builds from the approved asset. Refuses to run on a layer that failed its own
 * check, or on a layer keyed from a different asset than the one declared.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const fail = (m) => { console.error(`[overlay] ${m}`); process.exit(2); };
const args = process.argv.slice(2);
const PROJ = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };

const epFile = path.join(PROJ, "episode.json");
if (!fs.existsSync(epFile)) fail(`no episode.json in ${PROJ}`);
const EP = JSON.parse(fs.readFileSync(epFile, "utf8"));
const s = EP.subscribe;
if (!s || !s.file) fail("episode.json declares no subscribe asset — the rule requires it at 05:00");
const film = path.resolve(opt("film", path.join(PROJ, "out", EP.fileName || "episode.mp4")));
if (!fs.existsSync(film)) fail(`no film at ${film}`);
const out = path.resolve(opt("out", path.join(PROJ, "out", (EP.fileName || "episode.mp4").replace(/\.mp4$/i, "") + "_subscribe.mp4")));
if (out === film) fail("the output is the input film — the film that was rendered is never overwritten");

const keyDir = path.join(PROJ, "out", "subscribe_button");
const keyFile = path.join(keyDir, "key.json");
if (!fs.existsSync(keyFile)) fail("no keyed layer — run bin/subbutton.mjs first");
const key = JSON.parse(fs.readFileSync(keyFile, "utf8"));
if (key.result !== "PASS") fail(`the keyed layer failed its own check: ${key.detail}`);
if (path.basename(key.asset || "") !== path.basename(s.file)) fail(`the keyed layer was built from ${key.asset}, not ${s.file}`);
// the sequence's own first index, measured rather than assumed
const frameIdx = fs.readdirSync(keyDir).map((n) => (/^f_(\d{4})\.png$/.exec(n) || [])[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
if (!frameIdx.length) fail(`no keyed frames in ${keyDir}`);
const startNumber = frameIdx[0];

const at = (s.at || []).map(Number).filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
if (!at.length) fail("no appearance times declared in episode.json subscribe.at");
const { x, y, w, h } = key.bbox || {};
if (![x, y, w, h].every((v) => Number.isFinite(v))) fail("the keyed layer carries no bbox");
const sec = Number(key.seconds), fps = Number(key.fps);
if (!(sec > 0) || !(fps > 0)) fail("the keyed layer carries no length or rate");

const probe = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type",
  "-of", "json", film], { encoding: "utf8" }).stdout);
const dur = Number(probe.format && probe.format.duration);
const hasAudio = (probe.streams || []).some((q) => q.codec_type === "audio");
for (const t of at) if (t + sec > dur + 0.05) fail(`an appearance at ${t}s runs past the film's ${dur.toFixed(2)}s`);

// One input per appearance, each offset at the demuxer (-itsoffset), because a
// filter-level setpts delay leaves the secondary stream unconsumed and the
// overlay then paints nothing — three runs produced byte-identical films that
// way. The offset is the input's own, so the clip's frame 0 lands on t.
// The keyed frames go in as ONE video with real timestamps, not as a PNG
// sequence: an image2 sequence fed to overlay froze after about eight frames —
// the button sat still for the rest of the window — and the gate measured
// exactly that (7 of 88 frames matching). A qtrle clip carries the alpha and its
// own frame timing, so the overlay plays the whole clip.
const clip = path.join(keyDir, "keyed.mov");
if (!fs.existsSync(clip)) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(fps), "-start_number", String(startNumber),
    "-i", path.join(keyDir, "f_%04d.png"), "-c:v", "qtrle", "-pix_fmt", "argb", clip], { encoding: "utf8" });
  if (r.status !== 0) fail(`the keyed clip could not be written: ${String(r.stderr).slice(-200)}`);
}
const inputs = [];
const chains = [];
let cur = "0:v";
at.forEach((t, i) => {
  const nxt = `v${i}`;
  inputs.push("-itsoffset", String(t), "-i", clip);
  // the keyed frames are FULL-FRAME: the button already sits at bbox.x,bbox.y
  // inside them, so the overlay goes at 0,0. Offsetting it by the bbox puts the
  // button off the picture entirely, which is what produced byte-identical
  // films three times: nothing was ever painted.
  chains.push(`[${cur}][${i + 1}:v]overlay=x=0:y=0:eof_action=pass:repeatlast=0:enable='between(t,${t},${(t + sec).toFixed(3)})'[${nxt}]`);
  cur = nxt;
});
const filter = chains.join(";");
const finalLabel = cur;   // the last overlay's output is what gets mapped

console.log(`[overlay] film ${film} (${dur.toFixed(3)}s)`);
console.log(`[overlay] appearances ${at.join(", ")}s · clip ${sec}s at ${fps} fps · full-frame layer, button ${w}x${h} at ${x},${y} inside it`);
console.log(`[overlay] output ${out}`);

const p = spawn("ffmpeg", ["-v", "error", "-y", "-i", film, ...inputs,
  "-filter_complex", filter, "-map", `[${finalLabel}]`, ...(hasAudio ? ["-map", "0:a"] : []),
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
  ...(hasAudio ? ["-c:a", "copy"] : []), "-movflags", "+faststart", out], { stdio: ["ignore", "inherit", "inherit"] });
p.on("close", (code) => {
  if (code !== 0) { console.error(`[overlay] ffmpeg exited ${code}`); process.exit(1); }
  const rec = {
    at: new Date().toISOString(), film_in: path.relative(PROJ, film), film_in_sha256: sha256(film),
    film_out: path.relative(PROJ, out), film_out_sha256: sha256(out), film_out_bytes: fs.statSync(out).size,
    appearances: at, clip_seconds: sec, bbox: key.bbox, keyed_layer: path.relative(PROJ, keyFile), keyed_layer_sha256: sha256(keyFile),
    asset: s.file, asset_sha256: s.sha256 || null, result: "PASS",
    detail: `button composited at ${at.join("s, ")}s for ${sec}s · ${w}x${h} at ${x},${y} · audio ${hasAudio ? "copied" : "none"}`,
  };
  fs.writeFileSync(path.join(PROJ, "out", "subscribe_overlay.json"), JSON.stringify(rec, null, 1));
  console.log(`[overlay] PASS — ${rec.detail}`);
  console.log(`[overlay] ${out} · ${rec.film_out_bytes} bytes · ${rec.film_out_sha256}`);
});
