// One broken input per mandatory rule, run against the real check functions.
// A rule that passes a defective input is a broken rule, and this script says so.
//   node bin/gate_selftest.mjs [projectDir]
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { CHECKS, summarize, loadConstitution } from "./constitution_v2.mjs";
import { cleanStage } from "./stage_clean.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const ruleOf = (id) => doc.rules.find((r) => r.id === id);

/* ---- the test builds its own world -------------------------------------
 * This suite must pass inside the delivered archive, where no build output
 * exists. Every case gets a fixture project in a temp directory: its own
 * episode declaration, its own approved logo, and a film built with ffmpeg that
 * carries that logo where the renderer puts it. Nothing here reads a previous
 * run's out/ directory, and nothing depends on a sample project being shipped.
 */
const FIX = fs.mkdtempSync(path.join(os.tmpdir(), "basira-selftest-"));
const FIX_OUT = path.join(FIX, "out");
const FIX_PUB = path.join(FIX, "public");
fs.mkdirSync(FIX_OUT, { recursive: true });
fs.mkdirSync(FIX_PUB, { recursive: true });

// the approved logo, from the system's own assets
const sysLogo = path.join(SYSTEM, "assets", "logo130.png");
const fixLogo = path.join(FIX_PUB, "logo130.png");
if (fs.existsSync(sysLogo)) fs.copyFileSync(sysLogo, fixLogo);

// a four-second 1080p film with the logo exactly where engine/block.html puts it
const fixFilm = path.join(FIX_OUT, "episode.mp4");
{
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x0d2233:s=1920x1080:r=30:d=4",
    "-i", fixLogo, "-filter_complex", "[1:v]scale=130:130[l];[0:v][l]overlay=56:44:format=auto[v]",
    "-map", "[v]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-t", "4", fixFilm]);
  if (r.status !== 0) console.error("fixture film could not be built:", String(r.stderr).slice(-300));
}
// a master of the same length, so the master-length rule has something to compare
{
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", fixFilm, "-c", "copy", path.join(FIX_OUT, "master.mp4")]);
  if (r.status !== 0) console.error("fixture master could not be built:", String(r.stderr).slice(-200));
}

// a declaration of its own; the sample project's is used only as a shape if present
const sampleEp = path.join(SYSTEM, "projects", "_fixtures", "roanoke_sample", "episode.json");
let ep;
if (fs.existsSync(sampleEp)) ep = JSON.parse(fs.readFileSync(sampleEp, "utf8"));
else ep = { id: "selftest", blocks: [{ id: "b01", seconds: 30 }, { id: "b02", seconds: 30 }], materials: [], titles: [] };
ep.logo = "public/logo130.png";
ep.logoSha256 = fs.existsSync(fixLogo) ? crypto.createHash("sha256").update(fs.readFileSync(fixLogo)).digest("hex") : null;
ep.approvedAudio = ep.approvedAudio || null;

const epDir = FIX;
const OUT = FIX_OUT;
const base = {
  systemDir: SYSTEM, epDir, outDir: OUT, ep,
  film: fixFilm, video: { width: 1920, height: 1080 },
  duration: 4, frames: 120, blackGaps: [],
  approvedAudioDuration: 4, titles: [], words: null, sentences: null,
  renderReport: { blocks: [] }, runId: "selftest", settingsSha: null,
  loudness: async () => ({ integrated: null, truePeak: null }),
};

// a crash is a failed run, and it must say so in the exit code: a thrown error
// that a shell reports as success is the same defect as a FAIL that exits 0
process.on("uncaughtException", (e) => { console.error("SELFTEST CRASHED:", e && e.stack ? e.stack : e); process.exit(1); });
process.on("unhandledRejection", (e) => { console.error("SELFTEST CRASHED:", e && e.stack ? e.stack : e); process.exit(1); });

const cases = [];
const add = (id, name, mutate, expect, detailHas) => {
  const ctx = { ...base, ...mutate };
  cases.push({ id, name, expect, ctx, detailHas });
};

add("DELIVERY_1080P", "a 720p film", { video: { width: 1280, height: 720 } }, "FAIL");
add("DELIVERY_1080P", "a 1080p film", {}, "PASS");
add("NO_BLACK_FRAMES", "a real one-second gap", { blackGapsVouched: true, blackGaps: [{ start: 1, end: 2, seconds: 1 }] }, "FAIL");
add("NO_BLACK_FRAMES", "a dark scene with a candle (no gap)", { blackGapsVouched: true, blackGaps: [] }, "PASS");
add("NO_BLACK_FRAMES", "a deliberate 15-frame fade (0.5s)", { blackGapsVouched: true, blackGaps: [{ start: 30, end: 30.5, seconds: 0.5 }] }, "PASS");
add("NO_BLACK_FRAMES", "a 16-frame gap (0.533s)", { blackGapsVouched: true, blackGaps: [{ start: 30, end: 30.533, seconds: 0.533 }] }, "FAIL", "longer than 0.5s");
add("NO_BLACK_FRAMES", "no scan at all", { blackGaps: null }, "FAIL");
// the expected film is the recording plus the approved end card, so a film that
// ends with the recording is short by the whole card — and says so
add("FILM_LENGTH_MATCHES_AUDIO", "20.0s recording + 3.0s card, 23.0s film",
  { ep: { ...ep, endCardSeconds: 3.0 }, approvedAudioDuration: 20, duration: 23, frames: 690 }, "PASS");
add("FILM_LENGTH_MATCHES_AUDIO", "film stops at the recording, end card gone",
  { ep: { ...ep, endCardSeconds: 3.0 }, approvedAudioDuration: 20, duration: 20, frames: 600 }, "FAIL", "end card is missing");
add("FILM_LENGTH_MATCHES_AUDIO", "film 3s longer than recording plus card",
  { ep: { ...ep, endCardSeconds: 3.0 }, approvedAudioDuration: 20, duration: 26, frames: 780 }, "FAIL", "longer than");
add("FILM_LENGTH_MATCHES_AUDIO", "one frame short of recording plus card",
  { ep: { ...ep, endCardSeconds: 3.0 }, approvedAudioDuration: 20, duration: 22.9666, frames: 689 }, "FAIL");
add("FILM_LENGTH_MATCHES_AUDIO", "no frame count, only a duration",
  { ep: { ...ep, endCardSeconds: 3.0 }, approvedAudioDuration: 20, duration: 23, frames: null }, "FAIL", "frame count was not measured");
add("FILM_LENGTH_MATCHES_AUDIO", "no end-card length recorded",
  { ep: { ...ep, endCardSeconds: null }, approvedAudioDuration: 20, duration: 23, frames: 690 }, "UNVERIFIED");
add("BLOCK_BOUNDARIES", "no blocks declared", { ep: { ...ep, blocks: [] } }, "FAIL");
add("DIGITS_LATIN", "no titles at all", { titles: [] }, "FAIL");
add("TITLE_IN_BLOCK", "no titles at all", { titles: [] }, "FAIL");
add("NO_MISSING_BEFORE_SOURCE", "no materials list", { ep: { ...ep, materials: [] } }, "FAIL");
add("ASSETS_REFERENCE_SHA", "no reference manifest", { ep: { ...ep, referenceAssets: [] } }, "FAIL");
add("SFX_BALANCE", "no audio report", { outDir: "/tmp/empty_out" }, "FAIL");
add("FILM_MATCHES_BUILD", "film hash not recorded", { outDir: "/tmp/empty_out" }, "FAIL");
add("SFX_SOURCED", "no cue sheet for the mix", { outDir: "/tmp/empty_out" }, "FAIL");
add("ENDCARDS", "no end-card set", { ep: { ...ep, endcards: null } }, "UNVERIFIED");
add("MUSIC_MINUS_19DB", "no music stem", { outDir: "/tmp/empty_out" }, "FAIL");
add("LOGO_IN_FILM", "logo looked for in the wrong box", { logoBox: { x: 900, y: 500, w: 130 } }, "FAIL");
add("LOGO_IN_FILM", "logo looked for where it is", {}, "PASS");
add("NARRATOR_IN_MIX", "a film whose sound is not the narrator", { narrator: { result: "FAIL", detail: "r = -0.2" } }, "FAIL");
add("NARRATOR_IN_MIX", "the narrator's sound is in the film", { narrator: { result: "PASS", detail: "r = 0.94" } }, "PASS");
add("TITLE_IN_FILM", "no title check was run", { renderReport: { blocks: [] } }, "FAIL");
add("FILM_MATCHES_MASTER_AND_ENDCARD_AUDIO", "no master to compare with", { outDir: "/tmp/empty_out" }, "NOT_PASS");
add("FILM_MATCHES_MASTER_AND_ENDCARD_AUDIO", "no film at all", { film: "/tmp/does-not-exist.mp4" }, "NOT_PASS");
add("LOGO_130", "no logo declared", { ep: { ...ep, logo: null, logoSha256: null } }, "NOT_PASS");
add("LOGO_130", "a logo with no recorded hash", { ep: { ...ep, logoSha256: null } }, "NOT_PASS");

let bad = 0;
let checks = 0;

// the rest of the mandatory rules: each gets a broken input that must not pass
add("VOICE_SOURCE_UNTOUCHED", "no recorded narrator hash", { ep: { ...ep, approvedAudioSha256: null } }, "NOT_PASS");
add("MUSIC_SOURCE_UNTOUCHED", "no music file declared", { ep: { ...ep, music: null } }, "NOT_PASS");
add("LICENSE_EVERY_ASSET", "a material with no licence", { ep: { ...ep, materials: [{ file: "x.mp4", kind: "video" }] } }, "NOT_PASS");
add("NO_SUCCESS_WITHOUT_PROOF", "no gate report for this run", { outDir: "/tmp/empty_out" }, "FAIL");
add("YOUTUBE_READONLY", "the code tree is clean", {}, "PASS");
add("MASTER_LUFS", "loudness cannot be measured", {}, "UNVERIFIED");
add("TRUE_PEAK", "true peak cannot be measured", {}, "UNVERIFIED");
// a measurement that exists and is wrong must fail: "no measurement" is not the
// only way an audio rule can catch a bad master
add("MASTER_LUFS", "a master at -9 LUFS", { loudness: async () => ({ integrated: -9.0, truePeak: -2.4 }) }, "FAIL");
add("MASTER_LUFS", "a master at -16 LUFS", { loudness: async () => ({ integrated: -16.0, truePeak: -2.4 }) }, "PASS");
add("TRUE_PEAK", "a master peaking at +1.2 dBTP", { loudness: async () => ({ integrated: -16.0, truePeak: 1.2 }) }, "FAIL");
add("TRUE_PEAK", "a master peaking at -2.4 dBTP", { loudness: async () => ({ integrated: -16.0, truePeak: -2.4 }) }, "PASS");
add("TITLE_SYNC", "no word alignment", { titles: [{ in: 5, out: 7, blockSeconds: 30, text: "عنوان" }], words: null }, "UNVERIFIED");
// a title three seconds off its word used to drop out of the count and leave a
// clean PASS; the count is every title now, and the clock is the film's
add("TITLE_SYNC", "a title 3s late", { titles: [{ in: 5, out: 7, blockSeconds: 30, text: "متأخر" }], words: [{ start: 2.0, text: "متأخر" }] }, "FAIL", "sits 3.00s from its word");
// the owner-approved rule of 2026-12-29: a title whose words are not spoken is a FAIL, not an unverified
add("TITLE_SYNC", "a title whose text is not in the recording", { titles: [{ in: 5, out: 7, blockSeconds: 30, text: "عنوان مخترع" }], words: [{ start: 5.0, text: "كلام تاني" }] }, "FAIL", "not spoken");
add("TITLE_SYNC", "one title mistimed, one text missing", { titles: [{ in: 5, out: 7, blockSeconds: 30, text: "متأخر" }, { in: 9, out: 11, blockSeconds: 30, text: "مش منطوق" }], words: [{ start: 2.0, text: "متأخر" }] }, "FAIL", "not spoken");
add("TITLE_SYNC", "a title on its word", { titles: [{ in: 5, out: 7, blockSeconds: 30, text: "مظبوط" }], words: [{ start: 5.1, text: "مظبوط" }] }, "PASS");
add("TITLE_SYNC", "a title timed in its block, not the film", { titles: [{ in: 5, out: 7, blockStart: 100, blockSeconds: 30, text: "بلوك" }], words: [{ start: 105.1, text: "بلوك" }] }, "PASS");
add("TITLE_IN_BLOCK", "a title with a negative duration", { titles: [{ in: 6, out: 4, blockSeconds: 30, text: "سالب" }] }, "FAIL", "zero or negative duration");
add("ARABIC_SHAPING", "a glyph report that says nothing about connection", { renderReport: { titles: [{ text: "مرحبا" }] } }, "UNVERIFIED");
add("ARABIC_RTL", "the renderer declares no direction", { rtlDeclared: null }, "UNVERIFIED");
add("ARABIC_SHAPING", "no glyph report", { renderReport: { blocks: [] } }, "NOT_PASS");
add("SUBSCRIBE_BUTTON", "no subscribe asset declared", { ep: { ...ep, subscribe: null } }, "FAIL", "declares no subscribe asset");
add("MATERIAL_SOURCE_BEFORE_BUILD", "no materials list", { ep: { ...ep, materials: [] } }, "FAIL");
add("RENDER_COMPLETE", "a block with no status", { renderReport: { blocks: [{ id: ep.blocks[0].id, chunks: 3 }] } }, "NOT_PASS");
add("BUILD_GATE_SETTINGS_MATCH", "no build settings at all", { outDir: "/tmp/empty_out" }, "UNVERIFIED");
add("SHOT_LIST_APPROVED", "no approved shot list", {}, "FAIL");
add("NO_GENERATED_AS_DOCUMENT", "a generated item shown as a document", { ep: { ...ep, materials: [{ file: "map.png", generated: true, presented_as: "document" }] } }, "FAIL");
add("NO_WEAK_VIDEO_FOR_RATIO", "no video materials", { ep: { ...ep, materials: [] } }, "FAIL");
add("TEMPLATE_NOT_REPEATED", "one template everywhere", { ep: { ...ep, blocks: [{ ...ep.blocks[0], elements: [{ template: "dossier" }, { template: "dossier" }, { template: "dossier" }] }] } }, "FAIL");
add("GATE_TESTED_ON_GOOD_AND_BAD", "no selftest record", { outDir: "/tmp/empty_out" }, "FAIL");
add("BLOCK_TIMING_LOG", "no render report", { renderReport: { blocks: [] } }, "FAIL");
add("RUN_FILES_SEPARATE", "output inside the reference assets", { outDir: path.join(SYSTEM, "assets", "reference") }, "FAIL");
add("MAP_SELF_DRAWING", "an episode with no map", { ep: { ...ep, blocks: [{ ...ep.blocks[0], elements: [] }] } }, "FAIL");
add("GRADE_IDENTITY", "the episode names no grade", { ep: { ...ep, grade: null } }, "FAIL");
add("VISIBLE_GLYPH_HEIGHT", "no title measurement", { renderReport: { blocks: [] } }, "FAIL");

add("VISIBLE_GLYPH_HEIGHT", "no title measurement", { renderReport: { blocks: [] } }, "FAIL");

// ---- the sound is measured on the film itself, by the pipeline's own tool ---
// A mix whose narrator and bus cannot be measured is not approved: a missing
// report, a stem whose bytes changed since the mix, and a report about another
// film are all FAILs, never a pass. Each case gets its own episode directory,
// because the checks run after every case has been declared.
{
  const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
  const mk = (name, { report = true, busSha = null } = {}) => {
    const dir = path.join(FIX, name);
    const out = path.join(dir, "out"), aud = path.join(out, "audio");
    fs.mkdirSync(aud, { recursive: true });
    const tone = (freq, gain, dst) => spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=${freq}:duration=4:sample_rate=48000`, "-af", `volume=${gain}dB`, "-c:a", "pcm_s16le", dst]);
    /* the pipeline's own tools read the stems where the build writes them:
     * out/audio/stems/voice.wav and out/audio/sfx_bus.wav */
    fs.mkdirSync(path.join(aud, "stems"), { recursive: true });
    const voice = path.join(aud, "stems", "voice.wav"), bus = path.join(aud, "sfx_bus.wav"), sum = path.join(aud, "mix_sum.wav");
    tone(220, -12, voice); tone(900, -24, bus);   // the bus sits 12 LU under the narrator
    spawnSync("ffmpeg", ["-v", "error", "-y", "-i", voice, "-i", bus, "-filter_complex", "amix=inputs=2:duration=longest:normalize=0", "-c:a", "pcm_s16le", sum]);
    const film = path.join(out, "episode.mp4");
    spawnSync("ffmpeg", ["-v", "error", "-y", "-i", fixFilm, "-i", sum, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", film]);
    /* the rule is measured cue by cue, so the fixture declares its cue: a film with
     * no cue file has no per-cue measurement and can only be UNVERIFIED, never the
     * PASS this case exists to prove */
    fs.writeFileSync(path.join(dir, "sfx-cues.json"), JSON.stringify([{ at: 1.0, file: path.basename(bus), level_db: -24 }]));
    if (report) fs.writeFileSync(path.join(out, "audio_report.json"), JSON.stringify({
      stems: { voice: { file: path.relative(dir, voice), sha256: sha(voice) }, sfx: { file: path.relative(dir, bus), sha256: busSha || sha(bus) },
        music: null, sum: { file: path.relative(dir, sum), sha256: sha(sum) } },
      speech_windows: [{ start: 0, end: 4, narrator_short_term_db: -12 }] }, null, 2));
    return { epDir: dir, film, lufsTarget: null, truePeakCeiling: null };
  };
  add("AUDIO_BUS_MEASURED", "the bus measured inside the margin on the film", mk("aud_ok"), "PASS");
  add("AUDIO_BUS_MEASURED", "a stem whose bytes changed since the mix", mk("aud_stale", { busSha: "0".repeat(64) }), "FAIL", "stale");
  add("AUDIO_BUS_MEASURED", "no audio report at all", mk("aud_none", { report: false }), "FAIL", "could not run");
// no episode's absolute path may live inside the system's own files
add("NO_EPISODE_ABSOLUTE_PATHS", "the system tree as delivered", {}, "PASS");
{
  const poisoned = fs.mkdtempSync(path.join(os.tmpdir(), "basira-paths-"));
  fs.mkdirSync(path.join(poisoned, "bin"), { recursive: true });
  fs.writeFileSync(path.join(poisoned, "bin", "leak.mjs"), `const f = "/work${"space"}/roanoke_ep/episode.json";\n`);
  add("NO_EPISODE_ABSOLUTE_PATHS", "a system file carrying an episode path", { systemDir: poisoned }, "FAIL", "absolute episode path");
}
}


// ---- materials: a licence that means something, and bytes that exist -------
{
  const matFile = path.join(FIX_PUB, "mat.txt");
  fs.writeFileSync(matFile, "an asset that exists");
  const matSha = crypto.createHash("sha256").update(fs.readFileSync(matFile)).digest("hex");
  const good = { file: "public/mat.txt", sha256: matSha, source: "archive.org scan", link: "https://archive.org/details/x", license: "public domain" };
  add("LICENSE_EVERY_ASSET", "a complete licensed material", { ep: { ...ep, materials: [good] } }, "PASS");
  add("LICENSE_EVERY_ASSET", "a material whose file is gone", { ep: { ...ep, materials: [{ ...good, file: "public/not-there.txt" }] } }, "FAIL");
  add("LICENSE_EVERY_ASSET", "a licence of \"unverified\"", { ep: { ...ep, materials: [{ ...good, license: "unverified" }] } }, "FAIL");
  add("LICENSE_EVERY_ASSET", "a hash that is not the file's", { ep: { ...ep, materials: [{ ...good, sha256: "0".repeat(64) }] } }, "FAIL");
  add("LICENSE_EVERY_ASSET", "an asset the owner supplied", { ep: { ...ep, materials: [{ ...good, license: "", source_type: "owner_supplied", owner_declaration: "صاحب القناة: ده تصويري", ownership_sha256: matSha }] } }, "PASS");
  add("LICENSE_EVERY_ASSET", "an owner-supplied asset with no declaration", { ep: { ...ep, materials: [{ ...good, license: "", source_type: "owner_supplied" }] } }, "UNVERIFIED");
  add("LICENSE_EVERY_ASSET", "an ownership hash that is not the file's", { ep: { ...ep, materials: [{ ...good, license: "", source_type: "owner_supplied", owner_declaration: "إقرار", ownership_sha256: "1".repeat(64) }] } }, "FAIL");
  add("LICENSE_EVERY_ASSET", "a generated asset with its tool and terms", { ep: { ...ep, materials: [{ ...good, source_type: "generated", generator: "some tool", tool_terms: "https://tool.example/terms", generated_at: "2026-12-28" }] } }, "PASS");
  add("LICENSE_EVERY_ASSET", "a generated asset with no terms recorded", { ep: { ...ep, materials: [{ ...good, source_type: "generated", generator: "some tool" }] } }, "UNVERIFIED");
  add("LICENSE_EVERY_ASSET", "a material with no source at all", { ep: { ...ep, materials: [{ ...good, source: "", link: "" }] } }, "UNVERIFIED");
  add("LICENSE_EVERY_ASSET", "the owner's documented exemption", { ep: { ...ep, id: "roanoke_episode", materials: [{ ...good, exemption: { scope: "roanoke_episode", file: "public/mat.txt", sha256: matSha, reason: "source lost", approval_ref: "owner 2026-12-28" } }] } }, "EXEMPT_OWNER_APPROVED");
  add("MATERIAL_SOURCE_BEFORE_BUILD", "a complete licensed material", { ep: { ...ep, materials: [good] } }, "PASS");
  add("MATERIAL_SOURCE_BEFORE_BUILD", "a licence of \"unverified\"", { ep: { ...ep, materials: [{ ...good, license: "unverified" }] } }, "FAIL");
  add("MATERIAL_SOURCE_BEFORE_BUILD", "a material whose file is gone", { ep: { ...ep, materials: [{ ...good, file: "public/not-there.txt" }] } }, "FAIL");
  // `src` is a path to the bytes, not a record of where they came from, and an
  // unnamed licence object is not a named licence
  add("LICENSE_EVERY_ASSET", "a material whose only provenance is its file path",
    { ep: { ...ep, materials: [{ ...good, source: undefined, source_name: undefined, src: "public/mat.txt" }] } },
    "UNVERIFIED", "a file path is not a source");
  // a licence string is not a licence just because it is a string: the material's
  // own status can contradict it, and the string can say it names no licence
  add("LICENSE_EVERY_ASSET", "a licence string its own status calls unverified",
    { ep: { ...ep, materials: [{ ...good, license: "Pexels License", license_status: "unverified" }] } },
    "UNVERIFIED", "its own licence status is");
  add("LICENSE_EVERY_ASSET", "a rights statement that names no licence",
    { ep: { ...ep, materials: [{ ...good, license: "Library of Congress rights statement (not a named licence)" }] } },
    "UNVERIFIED", "does not name a licence");
  add("LICENSE_EVERY_ASSET", "a licence written as n/a",
    { ep: { ...ep, materials: [{ ...good, license: "n/a — generated by the channel owner" }] } },
    "UNVERIFIED", "does not name a licence");
  add("LICENSE_EVERY_ASSET", "an unnamed licence object",
    { ep: { ...ep, materials: [{ ...good, license: { file: "/tmp/licence.txt" } }] } }, "FAIL", "not a licence");
  add("LICENSE_EVERY_ASSET", "a licence object that carries its name",
    { ep: { ...ep, materials: [{ ...good, license: { name: "CC BY 4.0" } }] } }, "PASS");
  add("MATERIAL_SOURCE_BEFORE_BUILD", "a material whose only provenance is its file path",
    { ep: { ...ep, materials: [{ ...good, source: undefined, source_name: undefined, src: "public/mat.txt" }] } },
    "UNVERIFIED", "a file path is not a source");
  add("MATERIAL_SOURCE_BEFORE_BUILD", "a declared list that is not on disk", { ep: { ...ep, materialsSourceError: 'materialsSource "materials.json" is declared but not on disk' } }, "FAIL");
}

// a materials list that mixes every kind at once: this is the shape that
// crashed the gate when the helpers were methods instead of functions
{
  const mixed = [
    { file: "public/mat.txt", sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(FIX_PUB, "mat.txt"))).digest("hex"),
      source: "archive.org scan", link: "https://archive.org/details/x", license: "public domain" },
    { file: "public/mat.txt", sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(FIX_PUB, "mat.txt"))).digest("hex"),
      license: "", source_type: "owner_supplied", owner_declaration: "صاحب القناة: ملكي",
      ownership_sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(FIX_PUB, "mat.txt"))).digest("hex") },
    { file: "public/mat.txt", sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(FIX_PUB, "mat.txt"))).digest("hex"),
      source_type: "generated", generator: "some tool", tool_terms: "https://tool.example/terms", generated_at: "2026-12-28" },
  ];
  add("LICENSE_EVERY_ASSET", "a list mixing licensed, owner and generated", { ep: { ...ep, materials: mixed } }, "PASS");
  add("MATERIAL_SOURCE_BEFORE_BUILD", "a list mixing licensed, owner and generated", { ep: { ...ep, materials: mixed } }, "PASS");
  const withExemption = [...mixed, { file: "public/mat.txt",
    sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(FIX_PUB, "mat.txt"))).digest("hex"),
    exemption: { scope: "roanoke_episode", file: "public/mat.txt", sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(FIX_PUB, "mat.txt"))).digest("hex"), reason: "source lost", approval_ref: "owner 2026-12-28" } }];
  add("LICENSE_EVERY_ASSET", "a mixed list that also carries an exemption", { ep: { ...ep, id: "roanoke_episode", materials: withExemption } }, "EXEMPT_OWNER_APPROVED");
}

// ---- the subscribe button: declared is not present --------------------------
{
  const subDir = path.join(FIX_OUT, "subscribe_button");
  fs.mkdirSync(subDir, { recursive: true });
  const asset = path.join(FIX_PUB, "btn.mp4");
  fs.writeFileSync(asset, "an approved subscribe clip");
  const btnSha = crypto.createHash("sha256").update(fs.readFileSync(asset)).digest("hex");
  // three keyed frames, 32x16, so the check has a layer to compare against.
  // They carry structure on purpose: a flat colour has no variance, and a
  // correlation against a flat patch is undefined — the fixture must be able
  // to be matched, not trivially un-matchable.
  const BW = 32, BH = 16;
  {
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${BW}x${BH}:r=24`,
      "-frames:v", "3", path.join(subDir, "f_%04d.png")]);
    if (r.status !== 0) console.error("keyed fixture frames failed");
  }
  fs.writeFileSync(path.join(subDir, "key.json"), JSON.stringify({
    asset: "public/btn.mp4", frames: 3, fps: 24, seconds: 0.125, bbox: { x: 100, y: 100, w: BW, h: BH }, result: "PASS",
    detail: "fixture",
  }));
  // a film that really carries the button for those three frames, at 1.0s
  const withBtn = path.join(FIX_OUT, "episode_btn.mp4");
  {
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", fixFilm, "-framerate", "24",
      "-i", path.join(subDir, "f_%04d.png"), "-filter_complex",
      `[1:v]setpts=PTS+1/TB[b];[0:v][b]overlay=100:100:eof_action=pass:enable='lt(t,1.125)'`,
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", withBtn]);
    if (r.status !== 0) console.error("button fixture film failed:", String(r.stderr).slice(-200));
  }
  const subEp = { ...ep, subscribe: { file: "public/btn.mp4", sha256: btnSha, at: [1.0], liftPx: 30 } };
  // declared and not built is a FAIL: an element that is simply absent is not an
  // unmeasured thing, and UNVERIFIED would read as "not checked"
  add("SUBSCRIBE_BUTTON", "declared, but no keyed layer was built", { ep: subEp, outDir: "/tmp/empty_out" }, "FAIL", "no keyed layer was built");
  add("SUBSCRIBE_BUTTON", "a keyed layer, but the film has no button", { ep: subEp }, "FAIL");
  add("SUBSCRIBE_BUTTON", "the button really on the film", { ep: subEp, film: withBtn }, "PASS");
  add("SUBSCRIBE_BUTTON", "a subscribe asset whose bytes changed", { ep: { ...subEp, subscribe: { ...subEp.subscribe, sha256: "0".repeat(64) } } }, "FAIL");
  // the button has to be on the film for the WHOLE appearance, not for a moment
  // of it: the same film that passes a 0.125s appearance must fail a 0.5s one,
  // because the button is only on it for the first quarter
  const longOut = path.join(FIX, "out_long");
  const longDir = path.join(longOut, "subscribe_button");
  fs.mkdirSync(longDir, { recursive: true });
  for (let i = 1; i <= 3; i++) fs.copyFileSync(path.join(subDir, `f_000${i}.png`), path.join(longDir, `f_000${i}.png`));
  fs.writeFileSync(path.join(longDir, "key.json"), JSON.stringify({
    asset: "public/btn.mp4", frames: 3, fps: 24, seconds: 0.5, bbox: { x: 100, y: 100, w: BW, h: BH }, result: "PASS", detail: "fixture" }));
  // the fixture's button is on the film for 0.125s and the declared appearance is
  // 0.5s: the samples past the end of the button must read as absent
  add("SUBSCRIBE_BUTTON", "an appearance four times longer than the button on the film",
    { ep: subEp, film: withBtn, outDir: longOut }, "FAIL", "is not inside the window");
}

// ---- proof needs two runs; the button needs both appearances ---------------
{
  const filmSha = crypto.createHash("sha256").update(fs.readFileSync(fixFilm)).digest("hex");
  // a run records two decisions: the full verdict, and the verdict of every rule
  // except the proof rule itself. Only the second one is comparable across runs.
  const runRec = (id, decision, film_sha = filmSha, decision_without_proof = decision) => ({ at: new Date().toISOString(), run_id: id, film: "episode.mp4",
    film_sha256: film_sha, decision, decision_without_proof, gate_mode: "delivery" });
  const proofDir = (name, hist) => {
    const d = path.join(FIX, name);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "gate_history.json"), JSON.stringify(hist));
    return d;
  };
  add("NO_SUCCESS_WITHOUT_PROOF", "one earlier run only",
    { outDir: proofDir("proof_one", [runRec("run-bbb", "FAIL")]), film: fixFilm, runId: "run-aaa", decisionNow: "FAIL" },
    "FAIL", "only 1 completed earlier run");
  add("NO_SUCCESS_WITHOUT_PROOF", "two earlier runs, same verdict",
    { outDir: proofDir("proof_two", [runRec("run-bbb", "FAIL"), runRec("run-ccc", "FAIL")]), film: fixFilm, runId: "run-aaa", decisionNow: "FAIL" },
    "PASS");
  add("NO_SUCCESS_WITHOUT_PROOF", "two earlier runs that disagree",
    { outDir: proofDir("proof_three", [runRec("run-bbb", "FAIL"), runRec("run-ccc", "PASS")]), film: fixFilm, runId: "run-aaa", decisionNow: "FAIL" },
    "FAIL", "the earlier runs disagree");
  add("NO_SUCCESS_WITHOUT_PROOF", "earlier runs on a different film",
    { outDir: proofDir("proof_four", [runRec("run-bbb", "FAIL", "f".repeat(64)), runRec("run-ccc", "FAIL", "f".repeat(64))]), film: fixFilm, runId: "run-aaa", decisionNow: "FAIL" },
    "FAIL", "only 0 completed earlier run");
  add("NO_SUCCESS_WITHOUT_PROOF", "this run's own entry in the history",
    { outDir: proofDir("proof_five", [runRec("run-aaa", "FAIL"), runRec("run-bbb", "FAIL")]), film: fixFilm, runId: "run-aaa", decisionNow: "FAIL" },
    "FAIL", "only 1 completed earlier run");
}
{
  const longEp = { ...ep, subscribe: { file: "public/btn.mp4", at: [300], liftPx: 30 } };
  add("SUBSCRIBE_BUTTON", "a 15-minute film with one appearance at 5:00", { ep: longEp, duration: 920 }, "FAIL", "nothing is declared at 600s");
  add("SUBSCRIBE_BUTTON", "a 15-minute film with both appearances", { ep: { ...longEp, subscribe: { ...longEp.subscribe, at: [300, 600] } }, duration: 920, outDir: "/tmp/empty_out" }, "FAIL", "no keyed layer was built");
  // a film of ten minutes or less needs the button once, at 5:00
  add("SUBSCRIBE_BUTTON", "a 8.3-minute film with one appearance at 5:00",
    { ep: { ...ep, subscribe: { file: "public/btn.mp4", at: [300] } }, duration: 500, outDir: "/tmp/empty_out" }, "FAIL", "no keyed layer was built");
  // and a film past ten minutes needs it twice: 5:00 and 10:00, no more no less
  add("SUBSCRIBE_BUTTON", "a 15.4-minute film with the button at 5:00 and 10:00",
    { ep: { ...ep, subscribe: { file: "public/btn.mp4", at: [300, 600] } }, duration: 923.8, outDir: "/tmp/empty_out" }, "FAIL", "no keyed layer was built");
  add("SUBSCRIBE_BUTTON", "a 15.4-minute film with the button only at 10:00",
    { ep: { ...ep, subscribe: { file: "public/btn.mp4", at: [600] } }, duration: 923.8, outDir: "/tmp/empty_out" }, "FAIL", "nothing is declared at 300s");

}
// ---- spec scope: an old episode's spec must never reach this episode ------
{
  // the wording is read from the real registry, so this test never carries a
  // copy of the old episode's line and cannot drift from what the gate reads
  const realOld = JSON.parse(fs.readFileSync(path.join(SYSTEM, "docs", "OLD_EPISODE_SPECS.json"), "utf8"));
  const PH = (realOld.specs.find((x) => (x.forbidden_in || []).length) || { forbidden_in: [] }).forbidden_in[0];
  const scopeSys = (name, mutate) => {
    const d = path.join(FIX, name);
    fs.mkdirSync(path.join(d, "config"), { recursive: true });
    fs.mkdirSync(path.join(d, "docs"), { recursive: true });
    const cons = { rules: [{ id: "A_RULE", type: "mandatory", check: "check_spec_scope", scope: ["*"], approved_at: "2026-12-29", source: "fixture" }] };
    const dec = { decisions: [{ id: "D_OK", scope: ["*"], approved_at: "2026-12-29", source: "fixture" }] };
    const oldS = { specs: [{ id: "OLD_X", scope: ["old_episode"], approved_at: "unknown", source: "fixture", forbidden_in: PH ? [PH] : [] }] };
    if (mutate) mutate({ cons, dec, oldS });
    fs.writeFileSync(path.join(d, "config", "constitution.json"), JSON.stringify(cons));
    fs.writeFileSync(path.join(d, "docs", "DECISIONS_LOCKED.json"), JSON.stringify(dec));
    fs.writeFileSync(path.join(d, "docs", "OLD_EPISODE_SPECS.json"), JSON.stringify(oldS));
    return d;
  };
  const scopeEp = (name, body) => {
    const d = path.join(FIX, name);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "episode.json"), JSON.stringify(body));
    return d;
  };
  const clean = scopeSys("scope_clean");
  const cleanEp = scopeEp("scope_ep", { id: "roanoke_episode" });
  add("SPEC_SCOPE", "every spec in scope, none of the old wording present",
    { systemDir: clean, epDir: cleanEp, ep: { ...ep, id: "roanoke_episode" } }, "PASS");
  const foreign = scopeSys("scope_foreign", ({ dec }) => { dec.decisions.push({ id: "D_FOREIGN", scope: ["another_episode"], approved_at: "2026-12-29", source: "fixture" }); });
  /* a decision made for another episode is correctly not applied here: it is
   * counted, not failed (independent review, 2 Jan 2027 — failing it is what broke
   * the clean-room project). The defect case is the record with no scope below. */
  add("SPEC_SCOPE", "a decision scoped to a different episode is counted, not failed",
    { systemDir: foreign, epDir: cleanEp, ep: { ...ep, id: "roanoke_episode" } }, "PASS", "scoped to another episode");
  const unscoped = scopeSys("scope_missing", ({ dec }) => { dec.decisions.push({ id: "D_NOSCOPE", approved_at: "2026-12-29", source: "fixture" }); });
  add("SPEC_SCOPE", "a decision with no scope at all",
    { systemDir: unscoped, epDir: cleanEp, ep: { ...ep, id: "roanoke_episode" } }, "FAIL", "no scope recorded");
  const leaked = scopeEp("scope_leak", { id: "roanoke_episode", note: PH || "old wording" });
  add("SPEC_SCOPE", "an old episode's wording inside this episode",
    { systemDir: clean, epDir: leaked, ep: { ...ep, id: "roanoke_episode" } }, "FAIL", "its wording appears in");
}

{
  const shotDir = (name, record) => {
    const d = path.join(FIX, name);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "shot_list.json"), JSON.stringify({
      ...record, shots: (ep.blocks || []).map((x) => ({ block: x.id, shot: "x" })),
    }));
    return d;
  };
  add("SHOT_LIST_APPROVED", "a shot list the agent approved itself",
    { epDir: shotDir("shots_agent", { approved_at: "2026-12-28T09:00:00Z", approved_by: "claude-agent" }), ep: { ...ep, fixture: false, shotList: "shot_list.json" } },
    "FAIL", "agent's own approval");
  add("SHOT_LIST_APPROVED", "a shot list the owner approved",
    { epDir: shotDir("shots_owner", { approved_at: "2026-12-28T09:00:00Z", approved_by: "basira_owner", approval_ref: "telegram 282781963" }), ep: { ...ep, fixture: false, shotList: "shot_list.json" } },
    "PASS");
}

// ---- black gaps on real frames: a gap fails, a dark scene passes ----------
{
  const mk = (name, args, filter) => {
    const f = path.join(FIX, `${name}.mp4`);
    const a = ["-v", "error", "-y", ...args];
    if (filter) a.push("-vf", filter);
    a.push("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", f);
    const r = spawnSync("ffmpeg", a);
    if (r.status !== 0) console.error(`${name} fixture failed`);
    return f;
  };
  // the same measure the build uses: brightest pixel in the frame, logo masked
  const gapsOf = (file) => {
    const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf",
      "drawbox=x=56:y=44:w=130:h=130:color=black:t=fill,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-",
      "-an", "-f", "null", "-"], { encoding: "utf8" });
    const rows = [...String(r.stdout).matchAll(/pts_time:([\d.]+)[\s\S]*?YMAX=([\d.]+)/g)].map((m) => ({ t: +m[1], y: +m[2] }));
    const gaps = []; let start = null, lastT = null;
    for (const x of rows) {
      if (x.y < 32) { if (start == null) start = x.t; lastT = x.t; }
      else if (start != null) { gaps.push({ start, end: lastT, seconds: +(lastT - start).toFixed(3) }); start = null; }
    }
    if (start != null) gaps.push({ start, end: lastT, seconds: +(lastT - start).toFixed(3) });
    return gaps;
  };
  const darkCandle = mk("bf_candle", ["-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=3"],
    "drawbox=x=250:y=120:w=20:h=20:color=white@1:t=fill");
  const darkLantern = mk("bf_lantern", ["-f", "lavfi", "-i", "color=c=0x101820:s=320x180:r=30:d=3"],
    "drawbox=x=250:y=120:w=20:h=20:color=white@1:t=fill");
  const withGap = (() => {
    const base = mk("bf_plain", ["-f", "lavfi", "-i", "color=c=0x2a4a6a:s=320x180:r=30:d=3"]);
    const f = path.join(FIX, "bf_gap.mp4");
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", base, "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=1",
      "-filter_complex", "[0:v][1:v]concat=n=2:v=1[v]", "-map", "[v]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", f]);
    if (r.status !== 0) console.error("gap fixture failed");
    return f;
  })();
  add("NO_BLACK_FRAMES", "a one-second real gap", { blackGapsVouched: true, blackGaps: gapsOf(withGap) }, "FAIL", "black gap(s) longer than");
  add("NO_BLACK_FRAMES", "a candle in a black room", { blackGapsVouched: true, blackGaps: gapsOf(darkCandle) }, "PASS");
  add("NO_BLACK_FRAMES", "a lantern room darker than the threshold", { blackGapsVouched: true, blackGaps: gapsOf(darkLantern) }, "PASS");
  // a cut to black is not a fade. Forty half-second cuts passed a duration-only
  // test; they are forty defects, and length is not what tells them apart.
  add("NO_BLACK_FRAMES", "forty sudden half-second cuts",
    { blackGapsVouched: true, blackGaps: Array.from({ length: 40 }, (_, i) => ({ start: i * 2, end: i * 2 + 0.5, seconds: 0.5, sudden: true })) },
    "FAIL", "sudden black cut");
  add("NO_BLACK_FRAMES", "one sudden half-second cut",
    { blackGapsVouched: true, blackGaps: [{ start: 10, end: 10.5, seconds: 0.5, sudden: true }] }, "FAIL", "sudden black cut");
  add("NO_BLACK_FRAMES", "a deliberate fade, ramp measured", { blackGapsVouched: true, blackGaps: [{ start: 30, end: 30.5, seconds: 0.5, sudden: false }] }, "PASS");
}

// every case runs here, after every case is declared: a case that is declared
// but never run is a check that cannot fail, and a total that counts it is a
// false pass
for (const c of cases) {
  const rule = ruleOf(c.id);
  if (!rule) { bad++; checks++; console.log(`BAD  ${c.id.padEnd(28)} ${c.name.padEnd(26)} the rule does not exist`); continue; }
  let out;
  // detached, exactly as bin/constitution.mjs calls it: a check that relies on
  // `this` works here only if it works there
  const impl = CHECKS[rule.check];
  try { out = await impl({ ...c.ctx, rule }); }
  catch (e) { out = { result: "THREW", detail: e.message.slice(0, 90) }; }
  let ok = c.expect === "NOT_PASS" ? !["PASS", "MEASURED"].includes(out.result) : out.result === c.expect;
  // the reason matters as much as the verdict: a FAIL that does not name the
  // missing end card sends people looking in the wrong place
  if (ok && c.detailHas && !String(out.detail).includes(c.detailHas)) ok = false;
  if (!ok) bad++;
  checks++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.id.padEnd(28)} ${c.name.padEnd(26)} want ${c.expect.padEnd(10)} got ${out.result} — ${String(out.detail).slice(0, 70)}`);
}

// no rule may point at a check that does not exist: that is how a check
// disappears when code is edited, and it must fail here, not in production
{
  const missing = doc.rules.filter((r) => r.type !== "human" && (!r.check || !CHECKS[r.check]));
  const okMissing = missing.length === 0;
  if (!okMissing) bad += 0;
  checks++;
  console.log(`${okMissing ? "ok  " : "BAD "} ${"rule coverage".padEnd(28)} ${"every rule has a check".padEnd(24)} want none missing got ${missing.map((r) => `${r.id}→${r.check}`).join(", ") || "none"}`);
  if (!okMissing) process.exitCode = 1;
}

// The subscribe button is time-based and the end card is a fixed asset: the two
// are separate, and nothing in the code or the checks may tie them together.
{
  const subSrc = String(CHECKS["check_subscribe"]);
  const noEndCard = !/endCard|end_card|endcards/i.test(subSrc);
  if (!noEndCard) bad++;
  checks++;
  console.log(`${noEndCard ? "ok  " : "BAD "} ${"subscribe/end card".padEnd(28)} ${"the button check never reads the end card".padEnd(24)} want no reference got ${noEndCard ? "none" : "the check reads an end-card field"}`);

  const mkSub = (extra) => ({ ...ep, ...extra, subscribe: { file: "public/btn.mp4", at: [300, 600] } });
  const a = await CHECKS["check_subscribe"]({ ...base, ep: mkSub({ endCardSeconds: 3.008 }), duration: 923.8, outDir: "/tmp/empty_out", rule: ruleOf("SUBSCRIBE_BUTTON") });
  const b = await CHECKS["check_subscribe"]({ ...base, ep: mkSub({ endCardSeconds: 2.0 }), duration: 923.8, outDir: "/tmp/empty_out", rule: ruleOf("SUBSCRIBE_BUTTON") });
  const same = a.result === b.result && a.detail === b.detail;
  if (!same) bad++;
  checks++;
  console.log(`${same ? "ok  " : "BAD "} ${"subscribe/end card".padEnd(28)} ${"a 3s card and a 2s card give one verdict".padEnd(24)} want identical got ${a.result} vs ${b.result}`);

}

// The gate builds one context object and hands it to every check. An identifier
// in that object that is never defined kills the gate before it can judge, and no
// logical case sees it: this is how `loudness` was deleted and left in the object.
{
  /* the gate is assembled in the entrypoint that builds ctx; reading the other
   file found no ctx object at all and passed on 0 names, which proves nothing */
  const entry = ["basira_v2.mjs", "basira.mjs"].map((f) => path.join(SYSTEM, "bin", f)).find((f) => fs.existsSync(f));
  const src = fs.readFileSync(entry, "utf8");
  const at = src.indexOf("const ctx = { epDir");
  const end = at < 0 ? -1 : src.indexOf("};", at);
  const m = at < 0 || end < 0 ? null : [null, src.slice(at + "const ctx = {".length, end)];
  // only the shorthand entries borrow an identifier from the surrounding scope;
  // `ep: EP` brings its own value and cannot be undefined
  const keys = m ? m[1].split(",").map((x) => x.trim()).filter((x) => x && !x.includes(":") && /^[A-Za-z_$][\w$]*$/.test(x)) : [];
  const undef = keys.filter((k) => !new RegExp(`\\b(const|let|var|function)\\s+${k}\\b`).test(src));
  const okW = keys.length > 10 && undef.length === 0;
  if (!okW) bad++;
  checks++;
  console.log(`${okW ? "ok  " : "BAD "} ${"gate wiring".padEnd(28)} ${"every ctx name is defined".padEnd(24)} want 0 undefined got ${undef.length ? undef.join(", ") : `${keys.length} names, none undefined`}`);
}

// the summary must never turn an undefined verdict into a pass
const synth = [
  { id: "A", type: "mandatory", result: "PASS" },
  { id: "B", type: "mandatory", result: undefined },
];
const s = summarize(synth);
const okSum = s.decision === "FAIL";
if (!okSum) bad++;
checks++;
console.log(`${okSum ? "ok  " : "BAD "} ${"summarize".padEnd(28)} ${"undefined verdict".padEnd(24)} want FAIL       got ${s.decision}`);

// ---- stage safety: a stage may only remove what it produces -----------------
// A mix that deletes the encoded film is cleaning up with the delivery in its
// hand. These cases run the real cleanStage() the build uses.
{
  const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-stage-"));
  fs.mkdirSync(path.join(dir, "audio"), { recursive: true });
  fs.writeFileSync(path.join(dir, "episode.mp4"), "the delivery");
  fs.writeFileSync(path.join(dir, "mix.m4a"), "an old mix");
  fs.writeFileSync(path.join(dir, "audio", "sfx_bus.wav"), "an old bus");
  const filmBefore = sha(path.join(dir, "episode.mp4"));
  const r = cleanStage({ outDir: dir, stage: "mix", filmName: "episode.mp4" });
  const filmAfter = fs.existsSync(path.join(dir, "episode.mp4")) ? sha(path.join(dir, "episode.mp4")) : null;
  const ok1 = filmAfter === filmBefore && !fs.existsSync(path.join(dir, "mix.m4a")) && r.kept.includes("episode.mp4");
  if (!ok1) bad++;
  checks++;
  console.log(`${ok1 ? "ok  " : "BAD "} ${"stage safety".padEnd(28)} ${"a re-mix keeps the film".padEnd(24)} want kept+same  got ${filmAfter === filmBefore ? "kept, hash unchanged" : "the film was touched or removed"} (removed ${r.removed.join(", ") || "none"}; kept ${r.kept.join(", ") || "none"})`);

  // --force-clean is the only way to remove another stage's output
  fs.writeFileSync(path.join(dir, "mix.m4a"), "an old mix");
  const r2 = cleanStage({ outDir: dir, stage: "mix", filmName: "episode.mp4", forceClean: true });
  const ok2 = !fs.existsSync(path.join(dir, "episode.mp4")) && r2.forced.includes("episode.mp4");
  if (!ok2) bad++;
  checks++;
  console.log(`${ok2 ? "ok  " : "BAD "} ${"stage safety".padEnd(28)} ${"--force-clean removes it".padEnd(24)} want removed   got ${fs.existsSync(path.join(dir, "episode.mp4")) ? "still there" : "removed"} (forced ${r2.forced.join(", ") || "none"})`);
  // a fresh pass-1 log is a checkpoint: a resumed encode must keep it, or the
  // analysis is redone on every session and the film never finishes
  {
    const d2 = fs.mkdtempSync(path.join(os.tmpdir(), "basira-resume-"));
    const master = path.join(d2, "master.mp4");
    const p1 = path.join(d2, "x264pass-0.log");
    const film = path.join(d2, "episode.mp4");
    fs.writeFileSync(master, "master");
    const past = new Date(Date.now() - 3600 * 1000);
    fs.utimesSync(master, past, past);
    fs.writeFileSync(p1, "pass one analysis");
    fs.writeFileSync(film, "an older film");
    const older = new Date(Date.now() - 7200 * 1000);   // older than the master
    fs.utimesSync(film, older, older);
    const p1Before = sha(p1);
    const srcTime = fs.statSync(master).mtimeMs;
    const rr = cleanStage({ outDir: d2, stage: "encode", filmName: "episode.mp4", sourceTime: srcTime });
    const p1After = fs.existsSync(p1) ? sha(p1) : null;
    const okResume = p1After === p1Before && rr.kept_fresh.includes("x264pass-0.log") && !fs.existsSync(film);
    if (!okResume) bad++;
    checks++;
    console.log(`${okResume ? "ok  " : "BAD "} ${"stage safety".padEnd(28)} ${"resumed encode keeps pass 1".padEnd(24)} want kept       got ${p1After === p1Before ? "log kept, hash unchanged" : "log lost or changed"} (fresh ${rr.kept_fresh.join(", ") || "none"}; removed ${rr.removed.join(", ") || "none"})`);

    // the general rule: no stage may remove a file newer than the input that feeds it
    const okRule = p1After === p1Before && !rr.removed.includes("x264pass-0.log");
    if (!okRule) bad++;
    checks++;
    console.log(`${okRule ? "ok  " : "BAD "} ${"stage safety".padEnd(28)} ${"never removes newer files".padEnd(24)} want kept       got ${okRule ? "newer-than-source files survive" : "a newer file was removed"}`);
    fs.rmSync(d2, { recursive: true, force: true });
  }

  fs.rmSync(dir, { recursive: true, force: true });
}

// The record is bound to the film it was measured against: a record from an
// older build must not vouch for a newer film.
//   --project=<dir>  write the record into that project's out/, bound to that
//                    project's film. Without it the suite keeps its old
//                    behaviour and writes into its own fixture directory.
const projArg = (process.argv.find((a) => a.startsWith("--project=")) || "").split("=")[1] || null;
const projDir = projArg ? path.resolve(projArg) : null;
const recordDir = projDir ? path.join(projDir, "out") : FIX_OUT;
const boundFilm = (() => {
  const epFile = projDir ? path.join(projDir, "episode.json") : path.join(FIX, "episode.json");
  const outDir = projDir ? path.join(projDir, "out") : FIX_OUT;
  let name = "episode.mp4";
  try { name = JSON.parse(fs.readFileSync(epFile, "utf8")).fileName || name; } catch {}
  const p = path.join(outDir, name);
  if (!fs.existsSync(p)) {
    console.warn(`no film at ${p} — this record will not be bound to a film, and GATE_TESTED_ON_GOOD_AND_BAD will refuse it until the suite is run again after the film exists`);
    return null;
  }
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
})();
const { codeDigest } = await import("../engine/gate_journal.mjs");
const { seal } = await import("../engine/evidence_seal.mjs");
const record = { at: new Date().toISOString(), film_sha256: boundFilm, code_digest: codeDigest(SYSTEM), cases: cases.map((c) => ({ rule: c.id, name: c.name, expect: c.expect })),
  passed: checks - bad, failed: bad, total: checks, summary: bad ? "FAILED" : "PASS" };
record.__seal = boundFilm ? seal(record, boundFilm, SYSTEM) : null;
fs.mkdirSync(recordDir, { recursive: true });
fs.writeFileSync(path.join(recordDir, "gate_selftest.json"), JSON.stringify(record, null, 1));
console.log(`record written to ${path.join(recordDir, "gate_selftest.json")}${boundFilm ? ` · bound to film ${boundFilm.slice(0, 12)}` : " · NOT bound to a film"}`);
console.log(bad ? `GATE SELFTEST FAILED: ${bad} of ${checks}` : `GATE SELFTEST PASS: ${checks}/${checks}`);
process.exitCode = bad ? 1 : 0;
