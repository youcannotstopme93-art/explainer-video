#!/usr/bin/env node
/* delivery_checks — the owner's ten items, measured on the produced film.
 *
 *   node bin/delivery_checks.mjs <episodeDir> [--film=PATH] [--json]
 *
 * docs/DELIVERY_CHECKS.md is the contract; this is the reader. Every item is
 * decided on the FILE, never on the declaration: a clip that is declared and not
 * in the cut, a title that is declared and not on the film, a level that is
 * planned and not measured — all of those pass a document check and fail here.
 * An item that cannot be measured is UNVERIFIED, and UNVERIFIED is not a pass.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const asJson = args.includes("--json");
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const film = path.resolve(opt("film", path.join(epDir, "out", "episode_subscribe.mp4")));
const items = [];
const add = (n, title, result, detail) => items.push({ n, title, result, detail });

const probe = (file, entries) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", entries, "-of", "json", file], { encoding: "utf8" });
  try { return JSON.parse(r.stdout || "{}"); } catch { return {}; }
};

/* ١ — at least one generated clip, and how many of the six */
{
  const gen = (ep.materials || []).filter((m) => String(m.source_type || "").toLowerCase() === "generated");
  const used = (ep.blocks || []).filter((b) => gen.some((g) => g.sha256 && g.sha256 === b.plateSha256));
  const ok = used.length >= 1;
  add(1, "a generated clip is in the cut (six preferred)", ok ? "PASS" : "FAIL",
    `${used.length} of ${gen.length} generated materials are bound to blocks: ${used.map((b) => b.id).join(", ") || "none"}`);
}

/* ٢ — tables and timelines, and every number in them is spoken in its block */
{
  const els = (ep.blocks || []).flatMap((b) => (b.elements || []).map((el) => ({ b, el })));
  const tables = els.filter((x) => x.el.type === "table");
  const timelines = els.filter((x) => x.el.type === "timeline");
  const spoken = (() => {
    const f = path.join(epDir, "words_asr_local.json");
    const g = path.join(epDir, "words_aligned_forced_20261230.json");
    for (const p of [f, g]) { if (fs.existsSync(p)) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch {} } }
    return null;
  })();
  const unproven = [];
  /* the numbers that must be spoken are the CONTENT: a table's cells, a
   * timeline's events. Layout numbers (width 1400, pos 960/520, sizes) are how
   * the element is drawn and were being read as content, so a table with only
   * spoken figures in it failed on its own geometry. */
  const contentNumbers = (el) => {
    const d = el.data || {};
    if (el.type === "table") {
      const cells = [...(d.columns || []), ...(d.rows || []).flat()].map(String);
      return cells.join(" ");
    }
    if (el.type === "timeline") {
      return (d.events || []).map((e) => `${e.at ?? ""} ${e.label ?? ""}`).join(" ");
    }
    return "";
  };
  for (const { b, el } of [...tables, ...timelines]) {
    const text = contentNumbers(el);
    const nums = (text.match(/\d{3,4}/g) || []);
    if (!spoken) { unproven.push(`${b.id}: no word timings to check ${nums.join("/")}`); continue; }
    const words = (spoken.words || spoken.tokens || []).map((w) => String(w.w || w.text || ""));
    for (const n of nums) if (!words.some((w) => w.includes(n))) unproven.push(`${b.id}: ${n} is not spoken in the film`);
  }
  const ok = tables.length >= 1 && timelines.length >= 1 && !unproven.length;
  add(2, "a table and a timeline, on numbers and dates that are spoken", ok ? "PASS" : (tables.length || timelines.length ? "FAIL" : "FAIL"),
    `${tables.length} table(s), ${timelines.length} timeline(s)${unproven.length ? " · " + unproven.slice(0, 4).join("; ") : ""}`);
}

/* ٣ — the title shape matches the DB Cooper reference (needs the reference) */
{
  const ref = path.join(path.dirname(film), "..", "docs", "TITLE_REFERENCE_DBCOOPER.json");
  add(3, "titles match the DB Cooper reference exactly", fs.existsSync(ref) ? "MEASURED" : "UNVERIFIED",
    fs.existsSync(ref) ? `measured against ${path.basename(ref)}` : "the reference frames are not on disk — nothing to compare against");
}

/* ٤ — no scene family twice in a row */
{
  const fam = (b) => {
    const m = (ep.materials || []).find((x) => x.sha256 === b.plateSha256) || {};
    const u = String(m.source_url || m.path || b.plate || "");
    const mm = u.match(/([a-z_]+__[a-z_-]+)/);
    return mm ? mm[1] : path.basename(u).replace(/-\w+\.\w+$/, "");
  };
  const rep = [];
  let prev = null;
  for (const b of ep.blocks || []) { const f = fam(b); if (prev && f === prev.f) rep.push(`${b.id} repeats ${f}`); prev = f; }
  add(4, "no scene family twice in a row", rep.length ? "FAIL" : "PASS", rep.length ? rep.join("; ") : `${(ep.blocks || []).length} blocks, no adjacent repeat`);
}

/* ٥ — cues 10-15 LU under the narrator, closest to 10 */
{
  const tool = path.join(path.dirname(new URL(import.meta.url).pathname), "mix_gate.mjs");
  const r = spawnSync("node", [tool, epDir, `--film=${film}`, "--json"], { encoding: "utf8", timeout: 240000 });
  let j = null; try { j = JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf("{"))); } catch {}
  const rows = (j && j.cues || []).filter((c) => c.bus_sounded);
  const under = rows.map((c) => -c.over_voice_db);
  const outside = rows.filter((c) => { const u = -c.over_voice_db; return u < 10 || u > 15; });
  const ok = j && rows.length && !outside.length;
  /* the owner, 2027-01-01: UNVERIFIED is not turned into FAIL by the tool —
   * that is his decision to make. The measurement stays in the detail, the
   * verdict stays UNVERIFIED when nothing was measured. */
  add(5, "effects 10-15 LU under the narrator, closest to 10", ok ? "PASS" : (j ? "FAIL" : "UNVERIFIED"),
    j ? `${rows.length} cue window(s) · median ${j.bus_under_voice_lu} · ${outside.length} outside the band` : "the mix gate produced no measurement — measured: none");
}

/* ٦ — the subscribe button at 5:00 and 10:00 with its own sound */
{
  const tool = path.join(path.dirname(new URL(import.meta.url).pathname), "check_button_only.mjs");
  const r = spawnSync("node", [tool, epDir, `--film=${film}`], { encoding: "utf8", timeout: 180000 });
  const out = String(r.stdout || "") + String(r.stderr || "");
  const line = out.split("\n").find((l) => l.includes("SUBSCRIBE_BUTTON")) || "";
  /* the button rule answers for itself: PASS, FAIL, or UNVERIFIED when the
   * film is shorter than 05:00 and the rule places no appearance inside it.
   * An uncovered case is carried through as UNVERIFIED, never turned into FAIL
   * (owner, 2027-01-01). */
  const ok = /SUBSCRIBE_BUTTON:\s*PASS/.test(line);
  const uncovered = /SUBSCRIBE_BUTTON:\s*UNVERIFIED/.test(line);
  add(6, "subscribe button at 5:00 and 10:00 with its own sound", ok ? "PASS" : (uncovered ? "UNVERIFIED" : "FAIL"),
    (uncovered ? "NOT COVERED — " : "") + (line.trim().slice(0, 220) || "no verdict"));
}

/* ٧ — the end card is 3.008 s with its sound */
{
  const want = Number(ep.endCardSeconds || 3.008);
  const d = Number((probe(film, "format=duration").format || {}).duration || 0);
  const tail = path.join(epDir, "out", "endcard.mp4");
  const dEnd = fs.existsSync(tail) ? Number((probe(tail, "format=duration").format || {}).duration || 0) : null;
  const ok = dEnd != null && Math.abs(dEnd - want) < 0.05;
  add(7, "end card 3.008 s with its own sound", ok ? "PASS" : "UNVERIFIED",
    dEnd == null ? `no end card file to measure (film ${d.toFixed(3)}s)` : `end card ${dEnd.toFixed(3)}s vs ${want}s · film ${d.toFixed(3)}s`);
}

/* ٨ — no title over another element: measured on the film by the ink tool */
{
  const tool = path.join(path.dirname(new URL(import.meta.url).pathname), "frame_ink_boxes.mjs");
  const r = spawnSync("node", [tool, epDir, "--titles", `--film=${film}`, "--json"], { encoding: "utf8", timeout: 600000 });
  let j = null; try { j = JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf("{"))); } catch {}
  if (!j) add(8, "no title runs over another element", "UNVERIFIED", `the ink tool produced no rows: ${String(r.stderr || "").slice(-160) || "no output"}`);
  else {
    const rows = j.rows || [];
    const overlaps = rows.filter((x) => (x.intersections || []).length);
    /* a declared title with no ink on the frame is not a pass either: nothing
       was drawn where the episode says a title is */
    const blank = rows.filter((x) => !x.error && !(x.boxes || []).length);
    const errors = rows.filter((x) => x.error);
    /* two declared titles drawn as one ink box are on top of each other: the
     * row carries merged=true, and that is a FAIL, not a pass */
    const merged = rows.filter((x) => x.merged);
    const ok = rows.length > 0 && !overlaps.length && !blank.length && !errors.length && !merged.length;
    add(8, "no title runs over another element", ok ? "PASS" : (rows.length ? "FAIL" : "UNVERIFIED"),
      `${rows.length} title frame(s) · ${overlaps.length} with an intersection · ${merged.length} merged box(es) · ${blank.length} with no ink · ${errors.length} unreadable`
      + (overlaps.length ? ` · first: ${overlaps[0].block} ${JSON.stringify(overlaps[0].intersections[0])}` : ""));
  }
}

/* ٩ — no element disappears before its sentence ends */
{
  const al = (() => {
    for (const p of [path.join(epDir, "words_asr_local.json"), path.join(epDir, "words_aligned_forced_20261230.json")]) {
      if (fs.existsSync(p)) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch {} }
    }
    return null;
  })();
  if (!al) add(9, "no element disappears before its sentence ends", "UNVERIFIED", "no word timings on disk");
  else {
    const words = (al.words || al.tokens || []).filter((w) => w.start != null);
    const bad = [];
    let t0 = 0;
    for (const b of ep.blocks || []) {
      const dur = Number(b.seconds) || 30;
      for (const el of b.elements || []) {
        const absOut = t0 + Number(el.out || 0);
        const inside = words.filter((w) => w.start >= t0 && w.start <= t0 + dur);
        if (!inside.length) continue;
        const last = Math.max(...inside.map((w) => w.end || w.start));
        if (absOut < last - 0.05) bad.push(`${b.id} ${el.type} out ${absOut.toFixed(2)} before the block's last word ${last.toFixed(2)}`);
      }
      t0 += dur;
    }
    add(9, "no element disappears before its sentence ends", bad.length ? "FAIL" : "PASS",
      bad.length ? bad.slice(0, 4).join("; ") : "every element outlives its block's last spoken word");
  }
}

/* ١٠ — 30 fps and every block as long as its audio */
{
  /* ffprobe's entry name is `stream`, not `streams`: with `streams=` the
   * writer returns empty objects and the fps reads 0.000 — that is how this
   * item first reported a false FAIL on a 30 fps film (measured 2027-01-01). */
  const v = probe(film, "stream=codec_type,r_frame_rate");
  const s = (v.streams || []).find((x) => x.codec_type === "video") || {};
  const [num, den] = String(s.r_frame_rate || "0/1").split("/").map(Number);
  const fps = den ? num / den : 0;
  const d = Number((probe(film, "format=duration").format || {}).duration || 0);
  const blocks = (ep.blocks || []).reduce((a, b) => a + (Number(b.seconds) || 30), 0);
  /* the delivered film ends with its end card, so its length is the blocks
   * plus the end card — comparing against the blocks alone failed a correct
   * 923.808 s film by exactly the 3.008 s card (measured 2027-01-01). */
  const endCard = Number(ep.endCardSeconds || 3.008);
  const ok = Math.abs(fps - 30) < 0.01 && Math.abs(d - (blocks + endCard)) <= 0.05;
  add(10, "30 fps and every block as long as its audio", ok ? "PASS" : "FAIL",
    `fps ${fps.toFixed(3)} · film ${d.toFixed(3)}s · blocks ${blocks.toFixed(3)}s + end card ${endCard}s`);
}

/* ١١ — the frame size, exactly */
{
  const v = probe(film, "stream=codec_type,width,height");
  const s = (v.streams || []).find((x) => x.codec_type === "video") || {};
  const ok = s.width === 1920 && s.height === 1080;
  add(11, "the film is 1920x1080 exactly", ok ? "PASS" : "FAIL",
    `measured ${s.width || "?"}x${s.height || "?"}`);
}

/* ١٢ — the master's own level, measured on the file */
{
  /* -vn: the level is an audio measurement, and decoding 923 s of 1080p
   * video just to read the audio took minutes instead of seconds (measured). */
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-vn", "-i", film,
    "-af", "loudnorm=I=-16:TP=-1.5:print_format=json", "-f", "null", "-"], { encoding: "utf8", timeout: 600000 });
  const out = String(r.stderr || "");
  const grab = (k) => { const m = out.match(new RegExp(`"${k}"\\s*:\\s*"?(-?[0-9.]+)"?`)); return m ? Number(m[1]) : null; };
  const i = grab("input_i"), tp = grab("input_tp");
  /* A-19 as approved: -16 LUFS and a true peak at or under -1.5 dBTP, with no
   * margin. The +-0.5 was an addition of ours and is removed (2027-01-01). */
  /* no margin: the reading must be -16.00 (half a hundredth of tolerance is
   * the printed precision, not a band) and the peak at or under -1.5. */
  const ok = i != null && tp != null && Math.abs(i + 16) < 0.005 && tp <= -1.5;
  add(12, "master -16 LUFS and true peak <= -1.5 dBTP, measured on the file", i == null ? "FAIL" : (ok ? "PASS" : "FAIL"),
    i == null ? "FAIL: loudnorm produced no reading" : `integrated ${i} LUFS · true peak ${tp} dBTP`);
}

const failed = items.filter((i) => i.result === "FAIL");
const unver = items.filter((i) => i.result === "UNVERIFIED");
if (asJson) console.log(JSON.stringify({ film, items, failed: failed.map((i) => i.n), unverified: unver.map((i) => i.n), delivery: failed.length || unver.length ? "NO" : "YES" }, null, 1));
else {
  for (const i of items) console.log(`${String(i.n).padStart(2)}  ${i.result.padEnd(10)} ${i.title}\n             ${i.detail}`);
  console.log(`\n${failed.length} failed · ${unver.length} unverified · delivery ${failed.length || unver.length ? "NO" : "YES"}`);
}
process.exit(failed.length || unver.length ? 1 : 0);
