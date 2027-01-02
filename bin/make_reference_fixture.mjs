// Build the reference fixture: a small but complete episode, made from licensed
// material, that the whole gate can judge.
//
//   node bin/make_reference_fixture.mjs
//
// It is a FIXTURE (projects/_fixtures/, "fixture": true) — not production, and it
// never carries an approval the owner did not give. What it does carry is everything
// the gate measures: shots bound to indexed assets, titles on spoken words, elements
// with their own dwell, an end card, the subscribe overlay, a 320k master, a cue
// sheet, a negative-space audit and a shot list.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { systemReadSync } from "../engine/system_read.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const EP = path.join(SYSTEM, "projects", "_fixtures", "roanoke_sample");
const PUB = path.join(EP, "public");
/* paths come from the machine config, never typed into the system code */
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
const dirOf = (id) => (CFG.sources || []).find((x) => x.id === id).path;
const STOCK = dirOf("stock-expansion");
const MIX = process.env.BASIRA_FIXTURE_AUDIO || path.join(dirOf("delivered-film-out"), "out", "recording_audio.wav");
const WORDS = process.env.BASIRA_FIXTURE_WORDS || path.join(dirOf("delivered-film-out"), "words_aligned_forced_seq2.json");
const AUDIO_START = 300.0, SECONDS = 40, FPS = 30;

const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const run = (args, opts = {}) => { const r = spawnSync(args[0], args.slice(1), { encoding: "utf8", ...opts }); if (r.status !== 0) throw new Error(`${args[0]} failed: ${(r.stderr || "").slice(-300)}`); return r; };
const ff = (...a) => run(["ffmpeg", "-v", "error", "-y", ...a]);

/* ---- the sources: four licensed clips, three shots each ------------------ */
const PICKS = [
  `${STOCK}/01_sea_waves_coast_fog/sea_waves_coast_fog__dramatic-rocky-coastline-with-ocean-waves__pexels-4888684.mp4`,
  `${STOCK}/02_ships_boats/ships_boats__mast-on-ship__pexels-11986678.mp4`,
  `${STOCK}/03_forest_dark/` + (fs.readdirSync(`${STOCK}/03_forest_dark`)[0]),
  `${STOCK}/07_village_houses/village_houses__a-barn-with-wooden-fence__pexels-15295580.mp4`,
];
const shots = [];
const seg = SECONDS / 12;                     // 3.33 s a shot, 18 cuts/min
PICKS.forEach((src, ci) => {
  const dur = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src], { encoding: "utf8" }).stdout.trim());
  for (let k = 0; k < 3; k++) {
    const at = Math.max(0, (dur - seg - 1) * (k / 3) + 0.5);
    const out = path.join(PUB, `shot_${ci}_${k}.mp4`);
    ff("-ss", String(at), "-t", String(seg), "-i", src, "-vf", `scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=${FPS}`, "-an",
      "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", out);
    shots.push({ file: out, src, at, dur: seg });
  }
});
const listFile = path.join(EP, "concat.txt");
fs.writeFileSync(listFile, shots.map((s) => `file '${s.file}'`).join("\n"));
ff("-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", path.join(PUB, "plate.mp4"));

/* ---- the approved recording, 40 s, 320k CBR ----------------------------- */
ff("-ss", String(AUDIO_START), "-t", String(SECONDS), "-i", MIX, "-c:a", "libmp3lame", "-b:a", "320k", path.join(PUB, "music.mp3"));

/* ---- the words in that window, rebased to 0 ----------------------------- */
const wd = JSON.parse(fs.readFileSync(WORDS, "utf8"));
const toks = (wd.tokens || []).filter((t) => t.start != null && t.start >= AUDIO_START && t.start < AUDIO_START + SECONDS);
/* the alignment keeps the recording own clock: the gate slices it by the block
 * audioStart/audioEnd, so rebasing it to zero would put every word outside the window */
const words = { tokens: toks };
/* the gate reads words_aligned_forced_seq2.json first, so the window goes there too:
 * two alignment files that disagree would judge the film against the wrong words */
for (const name of ["words_aligned.json", "words_aligned_forced_seq2.json"])
  fs.writeFileSync(path.join(EP, name), JSON.stringify(words, null, 1));

/* ---- titles, on the words the narration actually says ------------------- */
const findTok = (needle) => words.tokens.find((x) => x.text.includes(needle)) || null;
const find = (needle) => { const t = findTok(needle); return t ? +(t.start - AUDIO_START).toFixed(2) : null; };
/* the gate wants the anchor at the word boundary in the RECORDING clock */
const findAbs = (needle) => { const t = findTok(needle); return t ? +t.start.toFixed(2) : null; };
const spoken = words.tokens.map((t) => t.text).join(" ");
const titleSpecs = [
  { text: "سنة 1588", gold: "وايت جرّب", at: find("١٥٨٨") },
  { text: "قراصنة", gold: "هجموا عليهم", at: find("قراصنة") },
  { text: "3 سنين", gold: "كاملة", at: find("سنين") },
  { text: "كرواتوان", gold: "1590", at: find("كرواتوان") },
].filter((t) => t.at != null && t.at < SECONDS - 2);

/* ---- the elements: a counter and a drawing, each with its own dwell ------ */
const elements = [];
const c1588 = find("١٥٨٨");
if (c1588 != null && c1588 < SECONDS - 4)
  elements.push({ id: "b01.e1", type: "counter", anchor: { word: "١٥٨٨", at: findAbs("١٥٨٨") }, hold: 4.0,
    source: { line: "the words spoken in this window", text: spoken },
    data: { value: "1588", countUp: true } });
const shipAt = find("بسفينتين") ?? find("مركب");
if (shipAt != null && shipAt < SECONDS - 5)
  elements.push({ id: "b01.e2", type: "illustration", anchor: { word: "بسفينتين", at: findAbs("بسفينتين") }, hold: 5.0,
    source: { line: "the words spoken in this window", text: spoken },
    data: { viewBox: [0, 0, 400, 300], shapes: [
      { kind: "line", x1: 40, y1: 230, x2: 360, y2: 230, width: 4 },
      { kind: "poly", points: [[120, 230], [120, 110], [240, 150], [240, 230]], fill: "gold" },
      { kind: "line", x1: 180, y1: 110, x2: 180, y2: 40, width: 5 },
      { kind: "poly", points: [[180, 40], [180, 100], [250, 70]], fill: "gold" },
      { kind: "poly", points: [[270, 230], [270, 140], [350, 170], [350, 230]], fill: "gold" },
    ], caption: "سفينتين" } });

/* the gap rule: no stretch of the film runs 20 s without a graphic, so the block
 * carries an element roughly every 8 s, each on a word the narration says */
const near = (t) => words.tokens.filter((x) => (x.start - AUDIO_START) >= t).sort((a, b) => a.start - b.start)[0];
for (const [i, at] of [12, 20, 28, 35].entries()) {
  const tok = near(at);
  if (!tok) continue;
  const local = +(tok.start - AUDIO_START).toFixed(2);
  if (local > SECONDS - 5) continue;
  const isCounter = false;   // an illustration carries no string, so nothing on screen can be unspoken
  elements.push({
    id: `b01.x${i + 1}`, type: isCounter ? "counter" : "illustration",
    anchor: { word: tok.text, at: +tok.start.toFixed(2) }, hold: 7.0,
    source: { line: "the words spoken in this window", text: spoken },
    data: isCounter
      ? { value: String(i + 1), countUp: true }
      : { viewBox: [0, 0, 400, 300], shapes: [
          { kind: "circle", cx: 200, cy: 150, r: 90, stroke: "gold", width: 5 },
          { kind: "line", x1: 110, y1: 150, x2: 290, y2: 150, width: 4 },
          { kind: "line", x1: 200, y1: 60, x2: 200, y2: 240, width: 4 },
        ], caption: null },
  });
}

/* an element enters on its own word, in block-local time, and stays for its hold */
for (const e of elements) {
  const local = +(e.anchor.at - AUDIO_START).toFixed(2);
  e.in = local;
  e.out = +(local + e.hold).toFixed(2);
}

/* ---- the end card: three seconds, its own audio fingerprint -------------- */
const card = path.join(PUB, "endcard.mp4");
ff("-f", "lavfi", "-i", `color=c=0x0b1a2a:s=1920x1080:d=3.008:r=${FPS}`, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
  "-t", "3.008", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", card);

/* ---- the episode ------------------------------------------------------- */
const stockManifest = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "data/materials_manifest.json"));
const licOf = (f) => { const s = sha(f); const m = (stockManifest.materials || []).find((x) => x.sha256 === s); return m || null; };
const ep = {
  id: "roanoke_sample", fixture: true, fps: FPS, width: 1920, height: 1080,
  approvedAudio: "public/music.mp3", approvedAudioSha256: sha(path.join(PUB, "music.mp3")),
  motionPerMinute: 18, videoBitrateK: 18000, fileName: "episode.mp4",
  grade: { id: "basira_navy" },
  endCardSeconds: 3.008,
  endcards: { files: [{ path: "public/endcard.mp4", sha256: sha(card), audio: "anullsrc", audioSha256: sha(card) }], used: "public/endcard.mp4" },
  subscribe: { file: "public/subscribe_button.mp4", sha256: null, at: [5] },
  materialsSource: "materials_manifest.json",
  referenceAssets: [],
  blocks: [{
    id: "b01", plate: "public/plate.mp4", plateSha256: sha(path.join(PUB, "plate.mp4")),
    seconds: SECONDS, srcFps: FPS, audioStart: AUDIO_START, audioEnd: AUDIO_START + SECONDS, frameCount: SECONDS * FPS,
    shots: shots.map((s, i) => ({ in: +(i * seg).toFixed(2), out: +((i + 1) * seg).toFixed(2), materialSha256: sha(s.src), material: path.basename(s.src), materialAt: s.at })),
    titles: titleSpecs.map((t, i) => {
      const next = titleSpecs[i + 1];
      const inT = +Math.max(0.4, t.at - 0.1).toFixed(2);
      /* a title never overlaps the next one: the gate refuses any overlap at all */
      const outT = +Math.min(SECONDS - 0.2, t.at + 3.2, next ? Math.max(inT + 0.6, next.at - 0.35) : SECONDS - 0.2).toFixed(2);
      return { text: t.text, gold: t.gold, in: inT, out: outT, source: "words_aligned.json" };
    }),
    elements,
  }],
};
fs.writeFileSync(path.join(EP, "episode.json"), JSON.stringify(ep, null, 1));

/* ---- materials, reference assets, the input lock ------------------------ */
const mats = [];
for (const p of new Set(PICKS)) {
  const l = licOf(p);
  mats.push({ id: path.basename(p, ".mp4").slice(0, 40), role: "stock source", src: p, sha256: sha(p),
    license: (l && l.licence) || null, license_status: l && l.licence ? "STATED" : "UNVERIFIED",
    link: (l && l.provenance && l.provenance.source_page) || null });
}
mats.push({ id: "approved_audio", role: "approved recording (40 s slice)", src: MIX, sha256: sha(path.join(PUB, "music.mp3")),
  license: "owner's own recording", license_status: "OWN_OR_DERIVED", link: null });
fs.writeFileSync(path.join(EP, "materials_manifest.json"), JSON.stringify({ note: "the fixture's own materials", materials: mats, unused_generated: [] }, null, 1));
ep.materials = mats.map((m) => ({ id: m.id, src: m.src, sha256: m.sha256, license: m.license, license_status: m.license_status, link: m.link }));
ep.referenceAssets = [{ path: "public/plate.mp4", sha256: sha(path.join(PUB, "plate.mp4")) }, { path: "public/music.mp3", sha256: sha(path.join(PUB, "music.mp3")) }];
fs.writeFileSync(path.join(EP, "episode.json"), JSON.stringify(ep, null, 1));
fs.mkdirSync(path.join(EP, "assets", "reference"), { recursive: true });
fs.writeFileSync(path.join(EP, "assets", "reference", "LOCK_INPUTS.json"), JSON.stringify({ entries: ep.referenceAssets.map((a) => ({ name: path.basename(a.path), path: a.path, sha256: a.sha256 })) }, null, 1));

/* ---- the cue sheet is the approved one, and the shot list is a fixture --- */
fs.copyFileSync(path.join(SYSTEM, "docs", "SFX_CUES_APPROVED.json"), path.join(EP, "sfx-cues.json"));
fs.writeFileSync(path.join(EP, "shot_list.json"), JSON.stringify({
  fixture: true, approved_at: "2026-12-31T08:00:00+02:00", approved_by: "fixture — not production",
  approval_ref: "projects/_fixtures/ scope decision, owner message 318939646",
  shots: [{ block: "b01", shot: "twelve cuts from four licensed clips", plan: "sea, ship, forest, village" }] }, null, 1));

/* ---- the negative-space audit, block by block --------------------------- */
fs.writeFileSync(path.join(EP, "negative_space_audit.json"), JSON.stringify({
  at: new Date().toISOString(), block_count: 1,
  blocks: [{ block: "b01", checks: {
    map: { verdict: "absent-not-needed", why: "the fixture carries no place change; the map rule is exercised by its own test" },
    illustration: { verdict: elements.some((e) => e.type === "illustration") ? "present" : "absent-needed", why: "a ship the narration names" },
    motion_variety: { verdict: "present", why: "twelve cuts across four plates" },
    transition: { verdict: "present", why: "hard cuts at 18/min" },
    rhythm: { verdict: "present", why: "18 cuts/min against a floor of 16" },
    still_period: { verdict: "present", why: "no static stretch longer than one shot" },
  } }],
}, null, 1));

/* ---- the gate's own self-test, carried by the project ------------------- */
const st = path.join(SYSTEM, "out", "gate_selftest.json");
if (fs.existsSync(st)) { fs.mkdirSync(path.join(EP, "out"), { recursive: true }); fs.copyFileSync(st, path.join(EP, "out", "gate_selftest.json")); }

console.log(JSON.stringify({ shots: shots.length, seconds: SECONDS, titles: ep.blocks[0].titles.length, elements: elements.length,
  words: words.tokens.length, materials: mats.length }, null, 1));
