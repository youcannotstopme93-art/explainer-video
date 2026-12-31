/* generated_rules_tests — the two rules the owner declared on 2026-12-31.
 *
 *   node bin/generated_rules_tests.mjs
 *
 * A generated clip is USED only when a shot binds it (existing in a folder is not
 * use), it must be registered with its source and its own metadata, and its native
 * audio must be inspected and recorded with its own fingerprint — never dropped for
 * being generated.
 *
 * The registry is written to a temp system dir, so the test never touches the real
 * one.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS } from "../bin/constitution_v2.mjs";
import { saveRegistry } from "../engine/asset_registry.js";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const sys = fs.mkdtempSync(path.join(os.tmpdir(), "genrules-"));
const clip = path.join(sys, "video-abc123.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=1280x720:rate=24",
  "-f", "lavfi", "-i", "sine=frequency=440:duration=5", "-t", "5", "-pix_fmt", "yuv420p",
  "-metadata", "creation_time=2026-12-27T18:01:20Z", "-c:v", "libx264", "-c:a", "aac", clip]);
const sha = "a".repeat(64);
const media = { w: 1280, h: 720, fps: 24, duration_s: 5.0, creation_time: "2026-12-27T18:01:20Z" };
const base = { sha256: sha, bytes: 1, kind: "video", names: ["video-abc123.mp4"], paths: [clip], sources: ["downloads"], media };
const write = (entry) => saveRegistry(path.join(sys, "data", "asset_registry.json"), { entries: { [sha]: { ...base, ...entry } }, sources: [] });
const ctx = (ep) => ({ systemDir: sys, epDir: sys, ep: ep || { blocks: [] } });

/* --- registration and shot binding ------------------------------------- */
write({});
let r = await CHECKS.check_generated_clip_registered(ctx({ blocks: [] }));
check("a registered clip with source and metadata passes", r.result === "PASS", r.detail);
check("and it says nothing is bound yet", /0 bound/.test(r.detail), r.detail);

write({ sources: [] });
r = await CHECKS.check_generated_clip_registered(ctx());
check("a clip with no recorded source fails", r.result === "FAIL" && /no recorded source/.test(r.detail), r.detail);

write({ media: { ...media, creation_time: null } });
r = await CHECKS.check_generated_clip_registered(ctx());
check("a clip with no creation time fails", r.result === "FAIL" && /creation time/.test(r.detail), r.detail);

write({ declared_used: true });
r = await CHECKS.check_generated_clip_registered(ctx({ blocks: [] }));
check("marked used with no shot binding it fails", r.result === "FAIL" && /without a shot binding/.test(r.detail), r.detail);

write({});
r = await CHECKS.check_generated_clip_registered(ctx({ blocks: [{ id: "b01", shots: [{ in: 0, out: 5, materialSha256: sha }] }] }));
check("a shot that binds the clip counts as use", r.result === "PASS" && /1 bound/.test(r.detail), r.detail);

/* --- native audio ------------------------------------------------------- */
write({});
r = await CHECKS.check_generated_native_audio(ctx());
check("a clip never inspected for sound fails", r.result === "FAIL" && /never inspected/.test(r.detail), r.detail);

write({ audio: { present: true } });
r = await CHECKS.check_generated_native_audio(ctx());
check("sound present but no audio fingerprint fails", r.result === "FAIL" && /no recorded audio fingerprint/.test(r.detail), r.detail);

write({ audio: { present: false } });
r = await CHECKS.check_generated_native_audio(ctx());
check("recorded silent with no reason fails", r.result === "FAIL" && /no reason/.test(r.detail), r.detail);

write({ audio: { present: true, sha256: "b".repeat(64), codec: "aac", duration_s: 5, content: "room tone, no dialogue", fit: "usable under the narrator at -18 dB" } });
r = await CHECKS.check_generated_native_audio(ctx());
check("sound inspected and recorded passes", r.result === "PASS", r.detail);
check("and the detail counts what carries sound", /1 carry a recorded audio track/.test(r.detail), r.detail);

write({ audio: { present: false, reason: "the generator wrote no audio stream (ffprobe: 1 stream, video only)" } });
r = await CHECKS.check_generated_native_audio(ctx());
check("recorded silent with a reason passes", r.result === "PASS", r.detail);

fs.rmSync(sys, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
