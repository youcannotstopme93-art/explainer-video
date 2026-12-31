/* generated_video_tests — a generated clip is accounted for by its fingerprint, never by its name.
 *
 *   node bin/generated_video_tests.mjs
 *
 * The defect this prevents: three of the owner's six generated clips arrived as
 * video-<hash>.mp4, were never registered (the glob matched /downloads/flow_*.mp4),
 * never counted, and the gate said nothing about them.
 *
 * Fixtures are built with ffmpeg in a temp folder: two clips carrying the
 * generator's fingerprint (one named flow_*, one named video-<hash>) and one
 * stock-shaped control that must never be swept up.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { findGenerated, declaredFrom, classify, verdict, matchesProfile } from "../engine/generated_video_rule.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { if (ok) { pass++; console.log(`  ok   ${name}`); } else { fail++; console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genvid-"));
const make = (file, w, h, fps, dur, created, src = "testsrc") => {
  const args = ["-v", "error", "-y", "-f", "lavfi", "-i", `${src}=size=${w}x${h}:rate=${fps}`, "-t", String(dur), "-pix_fmt", "yuv420p", "-c:v", "libx264"];
  if (created) args.push("-metadata", "creation_time=2026-12-27T18:01:20Z");
  args.push(file);
  const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr.slice(-200));
};
make(path.join(dir, "flow_probe.mp4"), 1280, 720, 24, 5, true);
// a different picture, so the two fixtures are not byte-identical: two identical files would
// share a sha and one declaration would cover both
make(path.join(dir, "video-deadbeef.mp4"), 1280, 720, 24, 5, true, "smptebars");
make(path.join(dir, "stocklike.mp4"), 1920, 1080, 30, 20, false);

console.log("generated video accounting");

/* 1. the scan finds both generated clips, whatever they are called */
const clips = findGenerated([dir]);
const names = clips.map((c) => c.name).sort();
check("finds flow_*.mp4 and video-<hash>.mp4 alike", names.join(",") === "flow_probe.mp4,video-deadbeef.mp4", names.join(","));

/* 2. a stock-shaped clip is not swept up */
check("a 1080p/30fps/20s clip without creation_time is not generated", !names.includes("stocklike.mp4"), names.join(","));

/* 3. nothing declared → both are unaccounted and the verdict is FAIL */
let rows = classify(clips, declaredFrom({}, null));
let v = verdict(rows);
check("undeclared generated clips FAIL", v.result === "FAIL", v.detail);
check("the failure names the clip, so it cannot pass silently", v.detail.includes("video-deadbeef.mp4"), v.detail);

/* 4. declaring one as used and one as unused-with-reason → PASS */
const used = { materials: [{ src: "public/plate.mp4", sha256: rows.find((r) => r.name === "flow_probe.mp4").sha256 }] };
const manifest = { unused_generated: [{ name: "video-deadbeef.mp4", reason: "delivered after the cut; not used in this film" }] };
rows = classify(clips, declaredFrom({}, { ...manifest, ...used }));
v = verdict(rows);
check("used + declared-unused PASS", v.result === "PASS", v.detail);
check("the declaration carries a reason", rows.find((r) => r.name === "video-deadbeef.mp4").reason === "delivered after the cut; not used in this film");

/* 5. a declared clip with no reason is still accounted, but the row says so */
rows = classify(clips, declaredFrom({}, { unused_generated: [{ name: "video-deadbeef.mp4" }], ...used }));
check("declared without a reason is recorded as declared_unused", rows.find((r) => r.name === "video-deadbeef.mp4").status === "declared_unused");

/* 6. a clip that merely looks like a generated clip but has no creation_time is ignored */
check("profile requires creation_time", matchesProfile({ w: 1280, h: 720, fps: 24, dur: 5, created: null }) === false);
check("profile accepts the generator's fingerprint", matchesProfile({ w: 1280, h: 720, fps: 24, dur: 5.034667, created: "2026-12-27T18:01:20Z" }) === true);

/* 7. an empty pool is UNVERIFIED, never a silent PASS */
check("empty pool is UNVERIFIED", verdict([]).result === "UNVERIFIED");

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
