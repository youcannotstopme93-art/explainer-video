#!/usr/bin/env node
/* quality_rules_tests.mjs — the sixteen quality rules that had no test by name.
 *
 * Each rule is driven with a fixture that makes its answer wrong, so a rule that
 * cannot tell a good input from a bad one fails here. Quality rules report
 * MEASURED, so the assertion is on the measurement itself: the number, the file
 * it names, and the fact that it does not quietly read "fine".
 *
 *   node bin/quality_rules_tests.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS, loadConstitution } from "./constitution_v2.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const ruleOf = (id) => {
  const r = doc.rules.find((x) => x.id === id);
  if (!r) throw new Error(`rule ${id} is not in the constitution`);
  return r;
};
const ff = (a) => { const r = spawnSync("ffmpeg", a, { encoding: "utf8" }); if (r.status !== 0) throw new Error(`ffmpeg: ${String(r.stderr).slice(-200)}`); };

let pass = 0, fail = 0;
const checks = [];
const case_ = (id, name, mutate, expect, detailHas) => checks.push({ id, name, mutate, expect, detailHas });
const run = async () => {
  for (const c of checks) {
    const rule = ruleOf(c.id);
    const ctx = { systemDir: SYSTEM, epDir: process.cwd(), outDir: path.join(process.cwd(), "out"), ep: {}, rule, ...c.mutate };
    let out;
    try { out = await CHECKS[rule.check](ctx); } catch (e) { out = { result: "THREW", detail: e.message.slice(0, 120) }; }
    const ok = out.result === c.expect && (!c.detailHas || String(out.detail).includes(c.detailHas));
    if (ok) pass++; else fail++;
    console.log(`${ok ? "ok  " : "BAD "} ${c.id.padEnd(30)} ${c.name.padEnd(44)} want ${String(c.expect).padEnd(10)} got ${out.result} — ${String(out.detail).slice(0, 80)}`);
  }
};

/* a system tree we can doctor: only the files a check reads */
const fakeSystem = (files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-q-"));
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};

/* ---------- materials and picture ---------- */
case_("VIDEO_SHARE_60_40", "three video of five materials", { ep: { materials: [{ kind: "video" }, { kind: "video" }, { kind: "video" }, { kind: "image" }, { kind: "image" }] } }, "MEASURED", "60% video");
case_("VIDEO_SHARE_60_40", "no materials list", { ep: { materials: [] } }, "UNVERIFIED", "no materials");
/* No number governs titles (owner, 1 Jan 2027): the rule asks whether every
 * title sits on a word the narration actually speaks, with a measured time. A
 * count is neither a pass nor a failure here. */
case_("MOTION_PER_MINUTE", "every title anchored on a spoken word with a measured time",
  { ep: { blocks: [{ id: "b01", titles: [{ anchor: { word: "روانوك", at: 12.4 } }, { anchor: { word: "سنة", at: 30.1 } }] }] } }, "PASS", "every one anchored");
case_("MOTION_PER_MINUTE", "a title that names no word from the sentence",
  { ep: { blocks: [{ id: "b01", titles: [{ anchor: { word: "روانوك", at: 12.4 } }, { text: "بلا مرساة" }] }] } }, "FAIL", "name no word");
case_("MOTION_PER_MINUTE", "an anchor with no measured time",
  { ep: { blocks: [{ id: "b01", titles: [{ anchor: { word: "روانوك" } }] }] } }, "FAIL", "no measured time");
case_("MOTION_PER_MINUTE", "no titles declared", { ep: { blocks: [{ id: "b01", titles: [] }] } }, "UNVERIFIED", "declares no titles");
case_("ARCHIVE_FRAME", "an archival inset in the episode", { ep: { blocks: [{ elements: [{ svg: "inset_frame" }, { svg: "coins" }] }] } }, "MEASURED", "1 archival");
case_("ARCHIVE_FRAME", "no archival insert at all", { ep: { blocks: [{ elements: [{ svg: "coins" }] }] } }, "MEASURED", "0 archival");
case_("MOTION_VARIETY", "three svg types and two templates", { ep: { blocks: [{ elements: [{ svg: "coins", template: "dossier" }, { svg: "house", template: "corkboard" }, { svg: "island" }] }] } }, "MEASURED", "3 distinct svg");
case_("MOTION_VARIETY", "no elements recorded", { ep: { blocks: [{ elements: [] }] } }, "UNVERIFIED", "no elements");

/* ---------- titles against the stylesheet ---------- */
{
  const bad = fakeSystem({ "engine/block.html": ".tt{font-size:10px;font-family:Amiri;color:#fff}.tt .g{font-size:4px}.tt.num{font-size:20px}" });
  case_("TITLE_SIZE_TEXT", "the real stylesheet", {}, "MEASURED", "% of frame height");
  case_("TITLE_SIZE_TEXT", "a title far under the target", { systemDir: bad }, "MEASURED", "outside target");
  case_("TITLE_SIZE_NUMERIC", "the real stylesheet", {}, "MEASURED", "% of frame height");
  case_("TITLE_SIZE_NUMERIC", "a numeric far under the target", { systemDir: bad }, "MEASURED", "outside target");
  case_("TITLE_SIZE_GOLD", "the real stylesheet", {}, "MEASURED", "% of frame height");
  case_("TITLE_SIZE_GOLD", "a gold line far under the target", { systemDir: bad }, "MEASURED", "outside target");
  case_("TITLE_SIZE_TEXT", "a stylesheet with no .tt rule", { systemDir: fakeSystem({ "engine/block.html": "body{}" }) }, "UNVERIFIED", "no text size");
  case_("NO_TEXT_BOX", "the real stylesheet", {}, "MEASURED", "no background plate");
  case_("NO_TEXT_BOX", "a title with a black plate behind it", { systemDir: fakeSystem({ "engine/block.html": ".tt{font-size:68px;background:#000}" }) }, "MEASURED", "carry a plate");
}
case_("QUALITY_TITLE_SCALE_BY_DENSITY", "no per-episode title sizes declared", { ep: {} }, "MEASURED", "engine baseline");
case_("QUALITY_TITLE_SCALE_BY_DENSITY", "a map title outside the 92-96px window", { ep: { titleSizes: { context: "map", title_px: 60, gold_px: 30, place_px: 44 } } }, "MEASURED", "outside range");

/* ---------- plates and svg ---------- */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-plate-"));
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=1280x720:r=25:d=1", "-pix_fmt", "yuv420p", path.join(dir, "low.mp4")]);
  case_("VIDEO_MIN_1080P", "a 720p plate in the materials", { epDir: dir, ep: { materials: [{ kind: "video", path: "low.mp4" }] } }, "MEASURED", "1280x720");
}
case_("VIDEO_MIN_1080P", "no materials list", { ep: { materials: [] } }, "UNVERIFIED", "no materials");
case_("NO_MODERN_ELEMENTS", "the system's own svg set", {}, "MEASURED", "0 modern-looking");
case_("NO_MODERN_ELEMENTS", "a phone in the svg set", { systemDir: fakeSystem({ "assets/svg/phone.svg": "<svg/>" }) }, "MEASURED", "phone.svg");
case_("TEMPLATE_AS_LAYER", "the real engine", {}, "MEASURED", "applies them as layers");
case_("TEMPLATE_AS_LAYER", "no engine at all", { systemDir: fakeSystem({}) }, "UNVERIFIED", "engine templates not found");

/* ---------- maps ---------- */
const mkMap = (body) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-map-"));
  fs.mkdirSync(path.join(dir, "map"), { recursive: true });
  fs.writeFileSync(path.join(dir, "map", "index.html"), body);
  return { epDir: dir, ep: { mapProject: path.join(dir, "map") } };
};
case_("MAP_NO_MODERN_BORDERS", "no map project in the episode", { ep: {} }, "UNVERIFIED", "no map project");
case_("MAP_NO_MODERN_BORDERS", "an admin border layer on the map",
  mkMap("map.addLayer({id: 'admin-border', type: 'line'});\nmap.addLayer({id: 'coastline', type: 'line'});"), "MEASURED", "modern layers present");
case_("MAP_GOLD_OVERLAY", "a map with no gold",
  mkMap("map.addLayer({id: 'coastline', type: 'line'});"), "MEASURED", "0 gold");
case_("MAP_GOLD_OVERLAY", "a gold route on the map",
  mkMap("const route = '#c9a227';"), "MEASURED", "1 gold");
case_("MAP_GOLD_OVERLAY", "no map project in the episode", { ep: {} }, "UNVERIFIED", "no map project");

/* ---------- sound ---------- */
const mkSfx = ({ cueSheet = true, mix = true } = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-sfx-"));
  const out = path.join(dir, "out");
  fs.mkdirSync(out, { recursive: true });
  if (cueSheet) fs.writeFileSync(path.join(out, "sfx-cues.json"), JSON.stringify([{ file: "impact_01.mp3" }, { file: "whoosh_01.mp3" }]));
  if (mix) ff(["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1:sample_rate=48000", "-c:a", "aac", path.join(out, "mix.m4a")]);
  return { epDir: dir, outDir: out };
};
case_("SFX_SEPARATE_TRACKS", "no cue sheet", mkSfx({ cueSheet: false }), "UNVERIFIED", "no cue sheet");
case_("SFX_SEPARATE_TRACKS", "a cue sheet and no mix", mkSfx({ mix: false }), "FAIL", "does not exist");
case_("SFX_SEPARATE_TRACKS", "a cue sheet and a mix", mkSfx({}), "MEASURED", "2 cues on the sfx stem");

{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-mix-"));
  const out = path.join(dir, "out");
  fs.mkdirSync(out, { recursive: true });
  const rec = path.join(dir, "voice.wav");
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=300:duration=2:sample_rate=48000", "-c:a", "pcm_s16le", rec]);
  const ep = { approvedAudio: "voice.wav" };
  const filmSame = path.join(out, "same.mp4");
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=10:d=2", "-i", rec, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", "-shortest", filmSame]);
  case_("MIX_IS_NEW_FILE", "a film that carries the recording untouched", { epDir: dir, outDir: out, ep, film: filmSame }, "FAIL", "vs recording");
  const filmNew = path.join(out, "new.mp4");
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=10:d=2", "-f", "lavfi", "-i", "sine=frequency=300:duration=2:sample_rate=48000", "-filter_complex", "[1:a]volume=-6dB[a]", "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", "-shortest", filmNew]);
  case_("MIX_IS_NEW_FILE", "a film whose sound is a new mix", { epDir: dir, outDir: out, ep, film: filmNew }, "PASS", "new file");
}

await run();
console.log(`\nQUALITY RULES TESTS ${fail ? "FAILED" : "PASS"}: ${pass}/${pass + fail} — every quality rule names its measurement, and a bad input changes the answer`);
process.exit(fail ? 1 : 0);
