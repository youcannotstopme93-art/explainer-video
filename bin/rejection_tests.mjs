/* rejection_tests — the gate must accept a sound film and refuse a broken one.
 *
 *   node bin/rejection_tests.mjs
 *
 * bin/gate_selftest.mjs proves each rule on a synthetic input. This proves the
 * same on the actual film: two copies of the reference film, each carrying one
 * deliberate defect, are handed to the same checks that judge the real one. A rule
 * that passes the broken copy is not a rule.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS } from "./constitution_v2.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const epDir = path.join(root, "projects/_fixtures/roanoke_sample");
const good = path.join(epDir, "out/episode.mp4");

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const ff = (args) => spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" });
const probeDur = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim());

if (!fs.existsSync(good)) { console.log("no film at projects/_fixtures/roanoke_sample/out/episode.mp4 — nothing to test"); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reject-"));

/* the film as built */
const goodDur = probeDur(good);
/* the rule compares the file with the request the build recorded */
fs.writeFileSync(path.join(path.dirname(good), "build_settings.json"), JSON.stringify({ audio: { bitrate_k: 320 } }));
const rGood = await CHECKS.check_master_audio_320k({ film: good, outDir: path.dirname(good), episode: { fileName: "episode.mp4" }, rule: {} });
check("the film as built carries a 320k-class audio stream", rGood.result === "PASS", `${rGood.result}: ${rGood.detail}`);

/* defect 1: the same picture, audio re-encoded at 128k */
const badAudio = path.join(dir, "bad_audio.mp4");
ff(["-i", good, "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", badAudio]);
const rBadAudio = await CHECKS.check_master_audio_320k({ film: badAudio, outDir: dir, episode: { fileName: "bad_audio.mp4" }, rule: {} });
check("a film whose audio was re-encoded at 128k is refused", rBadAudio.result === "FAIL", `${rBadAudio.result}: ${rBadAudio.detail}`);

/* defect 2: the picture stops where the recording stops — the end card is gone */
const short = path.join(dir, "short.mp4");
ff(["-i", good, "-t", String(Math.max(1, goodDur - 3.008)), "-c", "copy", short]);
const shortDur = probeDur(short);
const ep = { endCardSeconds: 3.008, fps: 30, fileName: "short.mp4" };
const frames = Math.round(shortDur * 30);
const rShort = await CHECKS.check_film_length({ ep, frames, approvedAudioDuration: goodDur - 3.008, rule: {} });
check("the film with its end card cut off is refused", rShort.result === "FAIL", `${rShort.result}: ${rShort.detail}`);
check("and the reason names the missing end card", /end card/.test(String(rShort.detail)), String(rShort.detail).slice(0, 120));

/* the same rule on the whole film */
const wholeFrames = Math.round(goodDur * 30);
const rWhole = await CHECKS.check_film_length({ ep: { ...ep, fileName: "episode.mp4" }, frames: wholeFrames, approvedAudioDuration: goodDur - 3.008, rule: {} });
check("the whole film passes the same rule", rWhole.result === "PASS", `${rWhole.result}: ${rWhole.detail}`);

/* defect 3: a film that is not there at all */
const rMissing = await CHECKS.check_master_audio_320k({ film: path.join(dir, "nope.mp4"), outDir: dir, episode: {}, rule: {} });
check("a missing film is not a pass", rMissing.result !== "PASS", rMissing.result);

console.log(`\nrejection_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
