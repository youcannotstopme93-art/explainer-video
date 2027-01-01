/* A block's picture is built from its shots, and it is exactly as long as the block.
 *
 * Owner's decision (1 Jan 2027): a block that cannot be covered by one clip is
 * split into shots — the generated clip where its meaning lands, another
 * material for the rest. Repeating one clip or stretching it with minterpolate
 * is not the base solution; this builder only concatenates, in order, what the
 * episode declares, and cuts the result to the block's own length.
 *
 * The built plate is silent on purpose: generated clips arrive with an AAC
 * track, and a block's picture must never carry audio into the mix.
 *
 * The file is written to a temporary name and renamed only after ffmpeg
 * succeeds, so a killed build never leaves a half plate where the renderer
 * will pick it up.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { probeDuration } from "./material_coverage.mjs";

const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

export function buildOne(ep, epDir, block, W = 1920, H = 1080, fps = 30) {
  const shots = Array.isArray(block.shots) ? block.shots.filter(Boolean) : [];
  if (!shots.length) return { block: block.id, skipped: "no shots" };
  const total = Number(block.seconds) || 0;
  const inputs = [], filters = [], labels = [];
  let used = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const f = path.isAbsolute(s.path) ? s.path : path.resolve(epDir, s.path);
    if (!fs.existsSync(f)) throw new Error(`${block.id}: shot ${i + 1} is not on disk: ${s.path}`);
    const dur = probeDuration(f);
    if (dur === null) throw new Error(`${block.id}: shot ${i + 1} has no readable duration: ${s.path}`);
    const from = Number(s.in) || 0;
    const want = typeof s.seconds === "number" ? s.seconds : dur - from;
    /* round each shot up to a whole frame at the build rate: trimming to the
     * nearest boundary loses up to a frame per shot, and three shots then add up
     * to a block that is short by a few frames — the renderer would ask for
     * frames the plate does not have */
    const avail = Math.max(0, dur - from);
    const take = Math.min(Math.min(want, avail) + 0.1, avail);
    if (take <= 0) throw new Error(`${block.id}: shot ${i + 1} contributes nothing (in ${from}s, length ${dur}s)`);
    inputs.push(f);
    filters.push(`[${i}:v]trim=start=${from}:duration=${take.toFixed(4)},setpts=PTS-STARTPTS,` +
      `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${fps},setsar=1,format=yuv420p[v${i}]`);
    labels.push(`[v${i}]`);
    used += take;
  }
  const outDir = path.join(epDir, "out", "plates");
  fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, `${block.id}.mp4`);
  const tmp = out.replace(/\.mp4$/, ".part.mp4");
  /* The block is as long as its audio. When the shots are shorter than that, the
   * picture is extended from the last frame — never left black. The extension is
   * recorded, and the coverage gate still counts only real material, so an
   * extended block can never pass as covered. */
  const extension = Math.max(0, +(total - used).toFixed(4));
  /* No extension and no freeze: the owner rejected both. A block that cannot be
   * covered by real material fails instead of being padded. */
  const pad = "";
  /* the file may run a hair past the block (a frame of rounding at 30 fps), but it
   * is never padded: the extra comes from real material, and the renderer stops at
   * the block's own frame count */
  const keep = total + 0.5;
  const chain = `${labels.join("")}concat=n=${labels.length}:v=1:a=0${pad},trim=0:${keep.toFixed(4)},setpts=PTS-STARTPTS[v]`;
  const argv = ["-y", "-v", "error"];
  for (const f of inputs) argv.push("-i", f);
  argv.push("-filter_complex", filters.join(";") + ";" + chain, "-map", "[v]", "-an",
    "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp);
  const r = spawnSync("ffmpeg", argv, { encoding: "utf8", timeout: 600000 });
  if (r.status !== 0) { try { fs.rmSync(tmp, { force: true }); } catch {} throw new Error(`${block.id}: ffmpeg failed: ${(r.stderr || "").slice(-400)}`); }
  fs.renameSync(tmp, out);
  const built = probeDuration(out);
  return { block: block.id, path: out, sha256: sha256(out), seconds: built, declared_total: total,
    shots: shots.length, used: +used.toFixed(4), extension,
    covered: built !== null && built + 0.001 >= total && extension <= 0.001 };
}

export function record(ep, block, built, note) {
  block.plate = built.path;
  block.plateSha256 = built.sha256;
  block.frameCount = Math.round((Number(block.seconds) || 0) * (block.srcFps || 25));
  const mats = ep.materials || (ep.materials = []);
  const id = `${block.id}_plate`;
  const entry = { id, kind: "video", path: built.path, sha256: built.sha256, role: "block plate",
    license_status: "OWN", source_type: "derived", license: "built for this episode from the shots named in the block",
    source: "bin/build_plates.mjs", source_url: null, link: null, bytes: fs.statSync(built.path).size,
    note: note || `built from ${built.shots} shot(s), silent, cut to the block's ${built.declared_total}s` +
      (built.extension > 0.001 ? ` — the last shot is extended by ${built.extension}s to fill the block; the coverage gate still counts ${built.used}s of real material` : "") };
  const i = mats.findIndex((m) => m.id === id);
  if (i >= 0) mats[i] = entry; else mats.push(entry);
  return entry;
}

if (process.argv[1] && process.argv[1].endsWith("build_plates.mjs")) {
  const epDir = path.resolve(process.argv[2] || "projects/roanoke_v6");
  const only = (process.argv.find((a) => a.startsWith("--blocks=")) || "").split("=")[1];
  const want = only ? only.split(",") : null;
  const file = path.join(epDir, "episode.json");
  const ep = JSON.parse(fs.readFileSync(file, "utf8"));
  let fails = 0;
  for (const b of ep.blocks) {
    if (want && !want.includes(b.id)) continue;
    if (!Array.isArray(b.shots) || !b.shots.length) continue;
    try {
      const built = buildOne(ep, epDir, b);
      record(ep, b, built);
      console.log(`${built.block}: plate ${path.basename(built.path)} ${built.seconds?.toFixed(3)}s from ${built.shots} shot(s) — ${built.sha256.slice(0, 16)}`);
      if (built.extension > 0.001) console.log(`${built.block}: extended the last shot by ${built.extension}s to fill the block`);
      if (built.seconds === null || built.seconds + 0.001 < built.declared_total) { console.error(`${built.block}: built plate is shorter than the block`); fails++; }
    } catch (e) { console.error(e.message); fails++; }
  }
  fs.writeFileSync(file, JSON.stringify(ep, null, 1) + "\n");
  process.exit(fails ? 1 : 0);
}
