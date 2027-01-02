#!/usr/bin/env node
/* elements_tests — the vocabulary and the four rejects, as tests.
 * Fast, no browser: every case builds a project on disk and runs the real gate.
 *   node bin/elements_tests.mjs
 */
import fs from "node:fs";
import os from "node:os";
import { createHash } from "node:crypto";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateElement, stringsOf, TYPES, ASSET_TYPES, elementBox, CONTRACTS, titleInScript, scriptStem, stringInSource, verifySpokenLink, linkExtent, spokenLinks } from "../engine/elements.js";
import { windowStats, madDiff, sameFrame } from "../engine/motion_rule.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; } else { fail++; console.log(`RED  ${name}${extra ? " :: " + extra : ""}`); } };

/* ---- contracts ---------------------------------------------------------- */
const base = (type, data, text, word, at = 1.0) => ({
  id: `t.${type}`, type, data, source: { line: "test", text }, anchor: { word, at },
  in: at, out: at + 3, hold: 3,
});
const good = {
  counter: base("counter", { value: "115", label: "أقل من" }, "كانوا 115 أقل من المتوقع", "115"),
  comparison: base("comparison", { left: { value: "12" }, right: { value: "115" } }, "كانوا 12 من 115", "12"),
  timeline: base("timeline", { events: [{ at: "1587", label: "وصلوا" }, { at: "1607", label: "جيمستاون" }] }, "سنة 1587 وصلوا وسنة 1607 جيمستاون", "1587"),
  table: base("table", { columns: ["السنة", "العدد"], rows: [["1587", "115"]] }, "السنة 1587 والعدد 115", "1587"),
  map: base("map", { imagery: { file: "assets/map/terrain_roanoke.png", bounds: { west: -78.3, south: 35.4, east: -74.1, north: 37.4 }, source: "mapzen-terrarium + hillshade", license: "CC0" }, markers: [{ lon: -75.6, lat: 35.8, label: "رونوك" }] }, "رونوك على الخريطة", "رونوك"),
  illustration: base("illustration", { shapes: [{ kind: "text", x: 1, y: 2, text: "السور" }] }, "القرية والسور", "السور"),
};
for (const t of TYPES) ok(`contract ${t} accepts a valid element`, validateElement(good[t]).length === 0, JSON.stringify(validateElement(good[t])));
ok("all six types are covered", Object.keys(good).length === TYPES.length);

ok("script match: the title's words must be in the script's order", !titleInScript("وغرق ٧ من أصل ١١ كانوا فيه","من وغرق أصل 11"));
ok("script match: a repetition the script does not have is refused", !titleInScript("حد سامع الصوت","حد حد سامع"));
ok("script match: the script's own repetition is accepted", titleInScript("حد حد سامع الصوت","حد حد سامع"));
ok("digits: a Latin-digit title matches an Arabic-Indic script", titleInScript("وغرق ٧ من أصل ١١","وغرق 7 من أصل 11"));
ok("digits: a different number is still refused", !titleInScript("وغرق ٧ من أصل ١١","وغرق 7 من أصل 12"));
ok("unknown type rejected", validateElement({ ...good.counter, type: "chart" }).length > 0);
ok("element with no source rejected", validateElement({ ...good.counter, source: undefined }).some((p) => /source/.test(p.why)));
ok("element with no anchor rejected", validateElement({ ...good.counter, anchor: undefined }).some((p) => /anchor/.test(p.why)));
ok("Arabic-Indic digits rejected", validateElement({ ...good.counter, data: { value: "١١٥" } }).some((p) => /Arabic-Indic/.test(p.why)));
ok("non-numeric counter rejected", validateElement({ ...good.counter, data: { value: "كتير" } }).some((p) => /Western-digit/.test(p.why)));
ok("table row/column mismatch rejected", validateElement({ ...good.table, data: { columns: ["a", "b"], rows: [["1"]] } }).some((p) => /cells/.test(p.why)));
ok("timeline with one event rejected", validateElement({ ...good.timeline, data: { events: [{ at: "1", label: "x" }] } }).some((p) => /2 events/.test(p.why)));
ok("map without imagery source rejected", validateElement({ ...good.map, data: { markers: [] } }).some((p) => /imagery.source/.test(p.why)));
ok("illustration with unknown shape rejected", validateElement({ ...good.illustration, data: { shapes: [{ kind: "spiral" }] } }).some((p) => /unknown kind/.test(p.why)));
ok("stringsOf reads only from data", stringsOf(good.counter).join("|") === "115|أقل من");
ok("every type has a box", TYPES.every((t) => { const b = elementBox(good[t]); return b && b.w > 0 && b.h > 0; }));

/* ---- approved assets: on screen, but not drawn and not written by us ----- */
const sub = { id: "t.sub", type: "subscribe_button", subscribe_button: true, time: 0, in: 0, out: 2.958,
              source: { line: "subscribe", text: "subscribe" }, anchor: { word: "subscribe", at: 0 } };
ok("approved asset type is known", ASSET_TYPES.includes("subscribe_button") && !!CONTRACTS.subscribe_button);
ok("approved asset needs no data block", validateElement(sub).length === 0, JSON.stringify(validateElement(sub)));
ok("approved asset still needs its source line", validateElement({ ...sub, source: undefined }).some((p) => /source/.test(p.why)));
ok("approved asset is exempt from the word anchor", !!CONTRACTS.subscribe_button.assetOnly);
ok("asset types are outside the six drawn types", !TYPES.includes("subscribe_button"));

/* ---- D15: a title is gold only, and the count is set by the content ----- */
const BLOCK = fs.readFileSync(path.join(HERE, "..", "engine", "block.html"), "utf8");
const ttRule = (BLOCK.match(/\.tt\{[^}]*\}/) || [""])[0];
const ttPx = Number((ttRule.match(/font-size:(\d+)px/) || [])[1] || 0);
/* D15's gold-only title is retired (owner, 2027-01-01): the line is white and
 * only the keyword is gold. The assertions follow the decision, not the old
 * stylesheet — a white line is now REQUIRED, and gold on the whole line would
 * be the defect. */
ok("the title line is white", !!ttRule && /color:#FAF7EF/i.test(ttRule), ttRule.slice(0, 160));
ok("the title line carries no gold gradient across the whole line", !/background-clip:\s*text/.test(ttRule), ttRule.slice(0, 160));
ok("the keyword is the gold", /\.tt \.k\{[^}]*color:#f0d47a/.test(BLOCK), (BLOCK.match(/\.tt \.k\{[^}]*\}/) || [""])[0]);
/* the drawn size lives in engine/title_font.js; the stylesheet carries none, so the
 * assertion reads the single source instead of a second copy in CSS */
const { TITLE_FONT } = await import("../engine/title_font.js");
ok("title type is larger than the old 68 px", TITLE_FONT.size >= 80 && !/font-size/.test(ttRule),
  `engine ${TITLE_FONT.size}px · stylesheet ${/font-size/.test(ttRule) ? "carries a copy" : "carries none"}`);
/* the rule is drawn inside the title's own canvas from GOLD_RULE; there is no
 * CSS rule and no second element carrying its numbers */
ok("the gold rule is drawn from the single source, not from CSS",
  !/\.tt \.r\{/.test(BLOCK) && /GOLD_RULE\.width_px/.test(BLOCK) && /GOLD_RULE\.gap_from_ink_px/.test(BLOCK));
const DEC = JSON.parse(fs.readFileSync(path.join(HERE, "..", "docs", "DECISIONS_LOCKED.json"), "utf8"));
ok("D15 is recorded", (DEC.decisions || []).some((d) => d.id === "D15_TITLE_GOLD_ONLY"));
ok("D01 is superseded, not deleted", (DEC.decisions || []).some((d) => d.id === "D01_TITLE_SHAPE")
   && (DEC.superseded || []).some((x) => x.id === "D01_TITLE_SHAPE" && x.replaced_by === "D15_TITLE_GOLD_ONLY"));
const POLICY = fs.readFileSync(path.join(HERE, "title_policy.mjs"), "utf8");
ok("no fixed title-count bound in the policy", !/MIN_TITLES|MAX_TITLES|titles_max|titles_min/i.test(POLICY));

/* ---- one number per limit, and every rule wired to a real check --------- */
const LIMITS = fs.readFileSync(path.join(HERE, "..", "engine", "gate_limits.js"), "utf8");
const gapValue = Number((LIMITS.match(/MAX_GAP_SECONDS\s*=\s*([0-9.]+)/) || [])[1] || NaN);
ok("gate_limits declares the gap limit", gapValue > 0, String(gapValue));
const GATE_SRC = fs.readFileSync(path.join(HERE, "elements_gate.mjs"), "utf8");
const gateDefault = Number((GATE_SRC.match(/opt\("max-gap",\s*String\(MAX_GAP_SECONDS\)\)/) ? gapValue : NaN));
ok("the gate takes its default from gate_limits", gateDefault === gapValue);
ok("no second literal gap default in the gate", !/opt\("max-gap",\s*"[0-9]/.test(GATE_SRC));
const RULES_MD = fs.readFileSync(path.join(HERE, "..", "docs", "RULES.md"), "utf8");
const docGap = Number((RULES_MD.match(/GAP`? \(more than ([0-9.]+) s/) || [])[1] || NaN);
ok("docs/RULES.md states the same gap limit", docGap === gapValue, `doc ${docGap} vs ${gapValue}`);
const CONST = JSON.parse(fs.readFileSync(path.join(HERE, "..", "config", "constitution.json"), "utf8"));
const CONSV2 = fs.readFileSync(path.join(HERE, "constitution_v2.mjs"), "utf8");
/* the constitution declares a rule's kind in its own field: a human rule is a
 * judgement a person makes and carries no automated check. Reading the id
 * prefix missed CREATIVE_REVIEW_INDEPENDENT, which is type "human" by owner
 * decision of 2026-12-31 and has check: null by design. */
const unwired = (CONST.rules || []).filter((r) => r.type !== "human" && !String(r.id).startsWith("HUMAN") && !r.check);
ok("a human rule carries no automated check", (CONST.rules || []).every((r) => r.type !== "human" || !r.check));
ok("every non-human rule is wired to a check", unwired.length === 0, unwired.map((r) => r.id).join(","));
const dangling = (CONST.rules || []).filter((r) => r.check && !new RegExp(`(async\\s+)?${r.check}\\s*\\(`).test(CONSV2));
ok("every named check exists in constitution_v2", dangling.length === 0, dangling.map((r) => `${r.id}:${r.check}`).join(","));
ok("the stutter rule is wired", (CONST.rules || []).some((r) => r.id === "GRAPHIC_MOTION_NO_STUTTER" && r.check === "check_graphic_motion_no_stutter"));
ok("the stutter check cannot pass without a measurement", /UNVERIFIED[^]*?no measurement/.test(CONSV2));

/* ---- the gate, on real project dirs ------------------------------------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elements-tests-"));
const tokens = TYPES.map((t, i) => ({ text: good[t].anchor.word, spoken: [], kind: "word", status: "exact", start: 1 + i * 3.6, end: 1.3 + i * 3.6, conf: 1 }));
function project(name, elements) {
  const d = path.join(dir, name);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "episode.json"), JSON.stringify({
    id: name, fps: 30, blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, titles: [], elements,
      /* a plate nobody has looked at is refused (PLATE_REVIEW); these fixtures are
       * about the elements, so their plate carries the review a real one carries */
      plateReview: { verdict: "clean", note: "fixture plate: reviewed, no modern element in frame", reviewed: "2027-01-01", by: "test fixture" } }],
  }));
  const alFile = path.join(d, "words_aligned_forced_seq2.json");
  fs.writeFileSync(alFile, JSON.stringify({ kind: "test", tokens }));
  const sha = createHash("sha256").update(fs.readFileSync(alFile)).digest("hex");
  const ep = JSON.parse(fs.readFileSync(path.join(d, "episode.json"), "utf8"));
  ep.wordsAlignment = { file: "words_aligned_forced_seq2.json", sha256: sha };
  fs.writeFileSync(path.join(d, "episode.json"), JSON.stringify(ep));
  return d;
}
const clean = TYPES.map((t, i) => ({ ...good[t], in: 1 + i * 3.6, out: 4.6 + i * 3.6, anchor: { word: good[t].anchor.word, at: 1 + i * 3.6 } }));
const run = (d) => {
  const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), d, "--json"], { encoding: "utf8" });
  let rules = [];
  try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
  return { code: r.status, rules };
};
const c0 = run(project("clean", clean));
ok("gate passes a clean block", c0.code === 0, JSON.stringify(c0));

// patch by type, never by index: TYPES order is the vocabulary's, not a contract
const withType = (list, type, patch) => list.map((e) => (e.type === type ? { ...e, ...patch } : e));

const off = withType(clean, "table", { in: 1 + 3 * 3.6 + 0.4 });
ok("gate rejects OFF_WORD", run(project("offword", off)).rules.includes("OFF_WORD"));

/* a real gap: everything at the head of the block, one element at the tail, so
 * the hole between them is longer than the limit whatever the fixture layout is */
const gap = clean.map((e, i) => (i === 0 ? { ...e, in: 23, out: 24, anchor: { ...e.anchor, at: 23 } } : { ...e, in: 0.2 + i * 0.1, out: 0.9 + i * 0.1 }));
ok("gate rejects GAP", run(project("gap", gap)).rules.includes("GAP"));

const digits = withType(clean, "counter", { data: { value: "١١٥" }, source: { line: "t", text: "١١٥" } });
ok("gate rejects AR_DIGITS", run(project("digits", digits)).rules.includes("AR_DIGITS"));

const noval = withType(clean, "table", { data: { columns: ["السنة", "العدد"], rows: [["1587", "999"]] } });
ok("gate rejects NO_VALUE (a number that is not in the script)", run(project("novalue", noval)).rules.includes("NO_VALUE"));

const noanchor = withType(clean, "timeline", { anchor: { word: "كلمة مش موجودة", at: 1 } });
ok("gate rejects an anchor word that is not in the alignment", run(project("noanchor", noanchor)).rules.includes("OFF_WORD"));

/* ---- GRAPHIC_MOTION_NO_STUTTER, as tests -------------------------------
 * The rule has two halves and both were wrong once: a per-frame threshold
 * called a slow camera a stutter, and a window mean called an entrance a jump.
 * These cases pin the arithmetic so neither can come back. */
const frame = (v, n = 4096) => { const a = new Uint8Array(n); a.fill(v); return a; };
const drift = (v, step) => { const a = new Uint8Array(4096); a.fill(v); a[0] = Math.min(255, v + step); return a; };

const still12 = Array.from({ length: 13 }, () => frame(20));
const sStill = windowStats(still12, "map", 30);
ok("a repeated frame is counted and fails", sStill.identical === 12 && sStill.fail, JSON.stringify(sStill));

const moving = Array.from({ length: 25 }, (_, i) => frame(20 + i * 3));
const sMove = windowStats(moving, "map", 30);
ok("a moving map passes: no repeats, travels, no jump", sMove.identical === 0 && sMove.travel > 2 && sMove.jumps === 0 && !sMove.fail, JSON.stringify(sMove));

const frozen = Array.from({ length: 25 }, (_, i) => drift(20, i % 2));
const sFrozen = windowStats(frozen, "map", 30);
ok("a map that barely moves fails on travel, not on repeats", sFrozen.identical === 0 && sFrozen.travel < 2 && sFrozen.fail && /travel/.test(sFrozen.why), JSON.stringify(sFrozen));

const jumpy = moving.slice();
jumpy[15] = frame(200);
const sJump = windowStats(jumpy, "map", 30);
ok("a sudden jump inside a map window fails", sJump.jumps > 0 && sJump.fail && /jump/.test(sJump.why), JSON.stringify(sJump));

ok("a counter may step without being called a jump", windowStats(moving.map((f, i) => (i === 15 ? frame(200) : f)), "counter", 30).jumps === 0);
ok("identical bytes are the only repeats", sameFrame(frame(7), frame(7)) && !sameFrame(frame(7), frame(8)) && madDiff(frame(7), frame(9)) === 2);


/* ---- the block's script is the title's second witness --------------------
 * Owner decision 2026-12-31: a title whose words are in the block's script but
 * have no exact alignment token is UNVERIFIED, not FAIL. These cases fail on
 * the old gate (which only asked the alignment) and pass now. */
ok("a title the script carries is not absent", titleInScript("في ١٨ أغسطس سنة ١٥٩٠ نزل راجل", "18 أغسطس"));
ok("a title the script does not carry is absent", !titleInScript("في ١٨ أغسطس سنة ١٥٩٠ نزل راجل", "كتاب"));
ok("a leading و does not make a word absent", titleInScript("ومانتيو هو اللي صلّح العلاقة", "مانتيو"));
ok("the definite article does not make a word absent", titleInScript("الراجل ده اسمه جون وايت", "راجل"));
ok("Arabic-Indic digits match Western ones", titleInScript("سنة ١٥٨٧ الفكرة اتغيّرت", "1587"));
ok("a hamza form does not make a word absent", scriptStem("إسبانيا") === scriptStem("اسبانيا"));


/* ---- a word joined to its particle is the same word ----------------------
 * The script writes «بـ٣» and the counter shows «3»; «البيوت» and «بيوت» name
 * the same thing. A gate that calls them different words fails correct work. */
ok("a number joined to its particle is found", stringInSource("3", "الحكاية بدأت قبل كده بـ٣ سنين"));
ok("a word with the article is found without it", stringInSource("بيوت", "البيوت مفكوكة"));
ok("a word that is really absent is still absent", !stringInSource("كتاب", "الحكاية بدأت قبل كده بـ٣ سنين"));


/* ---- a still on screen carries its origin -------------------------------
 * Owner decision 2026-12-31: every element has a recorded origin, archive or
 * ours. A still with no source, licence or sha is not usable, however good it
 * looks. These fail before the rule existed. */
const still = (data) => validateElement({ id: "t.il", type: "illustration", data, source: { line: "x", text: "كلام" }, anchor: { word: "كلام", at: 1 } }, "b01").map((p) => p.why);
ok("a still with no source is refused", still({ file: "a.jpg", license: "Public domain", sha256: "x" }).some((w) => /no source/.test(w)));
ok("a still with no licence is refused", still({ file: "a.jpg", source: "British Museum", sha256: "x" }).some((w) => /no licence/.test(w)));
ok("a still with no sha is refused", still({ file: "a.jpg", source: "British Museum", license: "Public domain" }).some((w) => /no sha256/.test(w)));
ok("a still with its origin passes", still({ file: "a.jpg", source: "British Museum", license: "Public domain", sha256: "abc" }).length === 0);


/* ---- gold is the only ink on screen -------------------------------------
 * Owner rule D15, restated 2026-12-31: every string on screen is gold — title,
 * number, counter, label, sign. The counter drew a white figure with a heavy
 * black outline and no gate looked at it, because the rule was wired to titles
 * only. This reads the engine's own ink: no text path may fill with white. */
const ENG = fs.readFileSync(path.join(HERE, "..", "engine", "elements.js"), "utf8");
const inkFns = ENG.split(/\nfunction /).filter((b) => /fillText\(/.test(b));
const whiteInk = inkFns.filter((b) => /fillStyle\s*=\s*(o\.color\s*\|\|\s*)?(INK_WHITE|"#fff|'#fff|"white")/.test(b));
ok("no text path fills with white", whiteInk.length === 0, whiteInk.map((b) => b.slice(0, 40)).join(" | "));
/* the map draws its own strings, and the gold check only read elements.js: a
 * white place name sat on every map window and no test saw it. */
const MAPSRC = fs.readFileSync(path.join(HERE, "..", "engine", "map.js"), "utf8");
const mapWhite = MAPSRC.split(/\n/).filter((l) => /fillText\(/.test(l) && /#ffffff|white/.test(l));
ok("no map label fills with white", mapWhite.length === 0, mapWhite.join(" | "));
ok("a map label is gold", /const lg = ctx\.createLinearGradient/.test(MAPSRC));
ok("the counter's outline is not a slab", !/stroke:\s*Math\.max\(18/.test(ENG));
ok("a rule is only drawn over a label", /if \(label\) rule\(/.test(ENG));


/* ---- a cleaned plate is the file whose sha is recorded -------------------
 * The key letters are inpainted out of the plate (tools/delogo_letters.py).
 * The element records the marks and the sha of the result: if the file on disk
 * is not the file that was cleaned, the film shows a plate nobody inspected. */
{
  const epPath = path.join(HERE, "..", "projects", "roanoke_v6", "episode.json");
  if (fs.existsSync(epPath)) {
    const EPJ = JSON.parse(fs.readFileSync(epPath, "utf8"));
    const crypto = await import("node:crypto");
    const bad = [];
    for (const b of EPJ.blocks || []) for (const e of b.elements || []) {
      const d = e.data || {};
      if (e.type !== "illustration" || !d.file || !d.sha256) continue;
      const fp = path.join(HERE, "..", "projects", "roanoke_v6", d.file);
      if (!fs.existsSync(fp)) { bad.push(`${e.id}: file missing`); continue; }
      const got = crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex");
      if (got !== d.sha256) bad.push(`${e.id}: sha mismatch`);
    }
    ok("every still's recorded sha is the file on disk", bad.length === 0, bad.join(" | "));
  }
}

// negative: a title leaning on a word the alignment never measured is refused
{
  const d = path.join(dir, "anchor-unverified");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "words_vo.json"), JSON.stringify({ kind: "test", tokens: [
    { text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 },
    { text: "في", status: "unverified", kind: "function", start: null, end: null },
  ] }));
  const mk = (titleText) => {
    const dd = path.join(d, titleText === "clean" ? "clean" : "dirty");
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "words_vo.json"), path.join(dd, "words_vo.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: dd, fps: 30, wordsAlignment: { file: "words_vo.json", sha256: createHash("sha256").update(fs.readFileSync(path.join(d, "words_vo.json"))).digest("hex") },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, elements: [],
        titles: [{ id: "t1", text: titleText === "clean" ? "وايت حاكم" : "في حاكم", in: 2, out: 5 }],
        plateReview: { verdict: "clean", note: "fixture plate", reviewed: "2027-01-01", by: "test fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: a title on a measured word is not refused for anchoring", !mk("clean").includes("TITLE_ANCHOR_UNVERIFIED"));
  ok("negative: a title anchored on an unverified function word is refused", mk("dirty").includes("TITLE_ANCHOR_UNVERIFIED"));
}


// negative: a title anchored on a function word is refused even when it is measured
{
  const d = path.join(dir, "anchor-function");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "words_vo.json"), JSON.stringify({ kind: "test", tokens: [
    { text: "في", status: "exact", kind: "function", start: 2, end: 2.4 },
    { text: "وايت", status: "exact", kind: "content", start: 3, end: 3.4 },
  ] }));
  fs.writeFileSync(path.join(d, "episode.json"), JSON.stringify({
    id: "anchor-function", fps: 30, wordsAlignment: { file: "words_vo.json", sha256: createHash("sha256").update(fs.readFileSync(path.join(d, "words_vo.json"))).digest("hex") },
    blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, elements: [],
      titles: [{ id: "t1", text: "في حاكم", in: 2, out: 5 }],
      plateReview: { verdict: "clean", note: "fixture plate", reviewed: "2027-01-01", by: "test fixture" } }],
  }));
  const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), d, "--json"], { encoding: "utf8" });
  let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
  ok("negative: a title anchored on a measured function word is refused", rules.includes("TITLE_ANCHOR_FUNCTION"));
}


// the end of a title: a last word with no measured time runs the title to the
// first measured word after it, and the gate says so
{
  const d = path.join(dir, "title-end");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "words_vo.json"), JSON.stringify({ kind: "test", tokens: [
    { text: "وايت", status: "exact", kind: "content", start: 10, end: 10.4 },
    { text: "إنجلترا", status: "unverified", kind: "content" },
    { text: "رجع", status: "exact", kind: "content", start: 13, end: 13.4 },
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "words_vo.json"))).digest("hex");
  const mk = (name, out) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "words_vo.json"), path.join(dd, "words_vo.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "words_vo.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, elements: [],
        titles: [{ id: "t1", text: "وايت إنجلترا", in: 10, out }],
        plateReview: { verdict: "clean", note: "fixture plate", reviewed: "2027-01-01", by: "test fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: a title ending on an unmeasured word runs to the next measured word", !mk("end-ok", 13).includes("TITLE_END_UNMEASURED"));
  ok("negative: the same title cut short is refused", mk("end-short", 11).includes("TITLE_END_UNMEASURED"));
}


// no bypass: an ELEMENT anchored on a word the alignment never measured is refused.
// The gate reads the episode's pinned alignment, so the function-word exception
// cannot carry another element's timing through.
{
  const d = path.join(dir, "element-anchor");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "words_vo.json"), JSON.stringify({ kind: "test", tokens: [
    { text: "في", status: "FUNCTION_UNRESOLVED", kind: "function" },
    { text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 },
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "words_vo.json"))).digest("hex");
  const mk = (name, word, at) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "words_vo.json"), path.join(dd, "words_vo.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: dd, fps: 30, wordsAlignment: { file: "words_vo.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, titles: [],
        elements: [{ ...good.counter, in: at, out: at + 3, anchor: { word, at } }],
        plateReview: { verdict: "clean", note: "fixture plate", reviewed: "2027-01-01", by: "test fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: an element on a measured word is not refused for its anchor", !mk("el-ok", "وايت", 2).includes("OFF_WORD"));
  ok("negative: an element anchored on an unmeasured function word is refused", mk("el-fn", "في", 1).includes("OFF_WORD"));
}


// the pin: a changed alignment file blocks the gate, a matching one does not
{
  const d = path.join(dir, "pin");
  fs.mkdirSync(d, { recursive: true });
  const al = { kind: "test", tokens: [{ text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 }] };
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify(al));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name, pinSha) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: pinSha },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, titles: [], elements: [],
        plateReview: { verdict: "clean", note: "fixture plate", reviewed: "2027-01-01", by: "test fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: the pinned alignment passes the pin check", !mk("pin-ok", sha).includes("ALIGNMENT_PIN"));
  ok("negative: a changed alignment file is refused, with no fallback", mk("pin-bad", "0".repeat(64)).includes("ALIGNMENT_PIN"));
}


// the anchor is resolved on the absolute timeline and inside the title's own block
{
  const d = path.join(dir, "anchor-block");
  fs.mkdirSync(d, { recursive: true });
  // «وايت» is spoken at 2 s (inside block 1) and at 32 s (inside block 2).
  // Block 2 starts at 30, so a title at in=2 means absolute 32 — the trap is
  // reading in=2 as absolute and landing on block 1's word.
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [
    { text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 },
    { text: "وايت", status: "exact", kind: "content", start: 32, end: 32.4 },
    { text: "حاكم", status: "exact", kind: "content", start: 33, end: 33.4 },
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name, titles) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 30, audioStart: 0, titles: [], elements: [], plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } },
               { id: "b02", seconds: 30, audioStart: 30, titles, elements: [], plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "titles_anchor_report.mjs"), dd, "--json"], { encoding: "utf8" });
    let rows = []; try { rows = JSON.parse(r.stdout).rows; } catch {}
    return rows;
  };
  const good = mk("anchor-ok", [{ id: "t1", text: "وايت حاكم", in: 2, out: 3 }]);
  ok("positive: an anchor resolves inside its own block on the absolute timeline",
     good.length === 1 && good[0].measured === true && good[0].start === 32,
     JSON.stringify(good.map((r) => ({ measured: r.measured, start: r.start }))));

  const bad = mk("anchor-bad", [{ id: "t1", text: "حاكم وايت", in: 2, out: 3 }]);
  ok("negative: a title whose anchor is not the block's own measured word is refused",
     bad.length === 1 && bad[0].measured === true && bad[0].start === 33,
     JSON.stringify(bad.map((r) => ({ measured: r.measured, start: r.start }))));
}


// the gate resolves the anchor inside the block too: a word spoken only in another
// block does not carry a title here
{
  const d = path.join(dir, "anchor-cross");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [
    { text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 },     // block 1 only
    { text: "حاكم", status: "exact", kind: "content", start: 32, end: 32.4 },   // block 2
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name, text, at) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 30, audioStart: 0, titles: [], elements: [], plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } },
               { id: "b02", seconds: 30, audioStart: 30, titles: [{ id: "t1", text, in: at, out: at + 2 }], elements: [], plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: a title anchored on its own block's measured word is not refused", !mk("cross-ok", "حاكم", 2).includes("TITLE_ANCHOR_UNVERIFIED"));
  ok("negative: a title anchored on a word spoken only in another block is refused", mk("cross-bad", "وايت", 2).includes("TITLE_ANCHOR_UNVERIFIED"));
}


// proximity: an anchor must sit on the title, not merely exist in its block
{
  const d = path.join(dir, "anchor-near");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [
    { text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 },
    { text: "حاكم", status: "exact", kind: "content", start: 20, end: 20.4 },
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name, at) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 30, audioStart: 0, titles: [{ id: "t1", text: "وايت حاكم", in: at, out: at + 2 }], elements: [],
        plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: an anchor that sits on the title's start is accepted", !mk("near-ok", 2).includes("TITLE_ANCHOR_UNVERIFIED"));
  ok("negative: an anchor word in the block but far from the title is refused", mk("near-far", 10).includes("TITLE_ANCHOR_UNVERIFIED"));
}


// units: a title's out is block-relative, the alignment's starts are absolute
{
  const d = path.join(dir, "title-end-units");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [
    { text: "وايت", status: "exact", kind: "content", start: 100, end: 100.4 },
    { text: "إنجلترا", status: "unverified", kind: "content" },
    { text: "رجع", status: "exact", kind: "content", start: 113, end: 113.4 },
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name, out) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 30, audioStart: 100, titles: [{ id: "t1", text: "وايت إنجلترا", in: 0, out }], elements: [],
        plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: out is read block-relative, so 13 s in a block starting at 100 s is right", !mk("units-ok", 13).includes("TITLE_END_UNMEASURED"));
  ok("negative: the absolute time written as out is refused", mk("units-bad", 113).includes("TITLE_END_UNMEASURED"));
}


// NO_VALUE: a documented label is exempt, an undocumented one is not
{
  const d = path.join(dir, "documented");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [{ text: "وايت", status: "exact", kind: "content", start: 2, end: 2.4 }] }));
  fs.writeFileSync(path.join(d, "documented_labels.json"), JSON.stringify({ labels: {
    "رونوك": { kind: "place", source: "the colony the episode is about" },
    "بلا مصدر": { kind: "place" },
  } }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name, caption) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.copyFileSync(path.join(d, "documented_labels.json"), path.join(dd, "documented_labels.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, titles: [],
        elements: [{ ...good.illustration, in: 2, out: 5, anchor: { word: "وايت", at: 2 }, data: { shapes: [{ kind: "text", x: 1, y: 2, text: caption }] } }],
        plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let rules = []; try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
    return rules;
  };
  ok("positive: a documented place name is not refused for being unspoken", !mk("doc-ok", "رونوك").includes("NO_VALUE"));
  ok("negative: an undocumented label is still refused", mk("doc-bad", "اختراع").includes("NO_VALUE"));
  ok("negative: a label in the file without a source is refused", mk("doc-nosrc", "بلا مصدر").includes("NO_VALUE"));
}

/* NO_VALUE: a table header is exempt as a named string, never as a category
 * (owner, 2 Jan 2027 02:08). «العدد» is in the file; «العمود» beside it is not,
 * and it must still fail — otherwise every header in every table would pass. */
{
  const d = path.join(dir, "headers");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [{ text: "العدد", status: "exact", kind: "content", start: 2, end: 2.4 }] }));
  fs.writeFileSync(path.join(d, "documented_labels.json"), JSON.stringify({ labels: {
    "العدد": { kind: "table_header", source: "the second column heading of the fixture table" },
  } }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const mk = (name) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    fs.copyFileSync(path.join(d, "documented_labels.json"), path.join(dd, "documented_labels.json"));
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, titles: [],
        /* the cells are empty on purpose: this fixture is about the headers only */
        elements: [{ ...good.table, in: 2, out: 5, anchor: { word: "العدد", at: 2 }, source: { line: "t", text: "العدد" }, data: { columns: ["العمود", "العدد"], rows: [["", ""]] } }],
        plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let fails = []; try { fails = JSON.parse(r.stdout).failures; } catch {}
    return fails.filter((f) => f.rule === "NO_VALUE").map((f) => f.measured);
  };
  const nv = mk("hdr-one");
  ok("positive: a table header named in the file is not refused", !nv.includes("العدد"), JSON.stringify(nv));
  ok("negative: a table header that is not in the file is still refused", nv.includes("العمود"), JSON.stringify(nv));
  ok("the exemption is one named string, not a header category", nv.length === 1, JSON.stringify(nv));
  const PROJ = JSON.parse(fs.readFileSync(path.join(HERE, "..", "projects", "roanoke_v6", "documented_labels.json"), "utf8"));
  ok("the project documents both table headers, each with a source", ["الفئة", "العدد"].every((h) => PROJ.labels[h] && PROJ.labels[h].kind === "table_header" && !!PROJ.labels[h].source), JSON.stringify(PROJ.labels["الفئة"]));
}

/* NO_VALUE and SPOKEN_EXTENT: a label linked to the words it is drawn from
 * (owner, 2 Jan 2027 02:08 — b17). The link is not an exemption: it names tokens
 * by time, and every one of those names is checked against the pinned alignment. */
{
  const d = path.join(dir, "spokenlink");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "al.json"), JSON.stringify({ tokens: [
    { text: "بعت", status: "similar", kind: "content", start: 2.0, end: 2.24 },
    { text: "يدوّر", status: "similar", kind: "content", start: 2.24, end: 2.48 },
    { text: "عليهم", status: "exact", kind: "content", start: 2.48, end: 2.88 },
  ] }));
  const sha = createHash("sha256").update(fs.readFileSync(path.join(d, "al.json"))).digest("hex");
  const LINK = { tokens: [{ at: 2.0, text: "بعت" }, { at: 2.24, text: "يدوّر" }, { at: 2.48, text: "عليهم" }], rendering: { "بعث": "بعت" } };
  const mk = (name, patch = {}) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.copyFileSync(path.join(d, "al.json"), path.join(dd, "al.json"));
    const el = {
      id: "t.timeline", type: "timeline", in: 2, out: 2.88,
      source: { line: "t", text: "سنة 1590 بعت 1602 يدوّر عليهم" },
      data: { events: [{ at: 1590, label: "بعت" }, { at: 1602, label: "بعث يدوّر عليهم", spoken: LINK }] },
      anchor: { word: "بعت", at: 2 },
    };
    const events = patch.events || el.data.events;
    const out = patch.out != null ? patch.out : el.out;
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b01", seconds: 24, audioStart: 0, titles: [],
        elements: [{ ...el, out, data: { events } }],
        plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let fails = []; try { fails = JSON.parse(r.stdout).failures; } catch {}
    return fails.map((f) => f.rule);
  };
  const withLabel = (label, link) => [{ at: 1590, label: "بعت" }, { at: 1602, label, spoken: link || LINK }];
  ok("positive: a label linked to the words the recording says is not refused", !mk("link-ok").includes("NO_VALUE"));
  ok("positive: an element that leaves with its last word is not past the audio", !mk("link-ok").includes("SPOKEN_EXTENT"));
  ok("negative: an invented label on the same times is refused", mk("link-invented", { events: withLabel("رجالة جايين") }).includes("NO_VALUE"));
  ok("negative: a link that renames a word the alignment has is refused",
    mk("link-renamed", { events: withLabel("بعث يدوّر عليهم", { ...LINK, tokens: [{ at: 2.0, text: "بعث" }, ...LINK.tokens.slice(1)] }) }).includes("NO_VALUE"));
  ok("negative: a link that names a time the alignment has no word at is refused",
    mk("link-time", { events: withLabel("بعث يدوّر عليهم", { ...LINK, tokens: [{ at: 2.0, text: "بعت" }, { at: 2.6, text: "يدوّر" }, { at: 2.48, text: "عليهم" }] }) }).includes("NO_VALUE"));
  ok("negative: a rendering that points at an unrelated word is refused",
    mk("link-render", { events: withLabel("بعث يدوّر عليهم", { ...LINK, rendering: { "بعث": "رجالة" } }) }).includes("NO_VALUE"));
  ok("negative: staying on screen after the last word is refused", mk("link-long", { out: 3.6 }).includes("SPOKEN_EXTENT"));

  /* the real b17 link, against the real pinned alignment */
  const ep = JSON.parse(fs.readFileSync(path.join(HERE, "..", "projects", "roanoke_v6", "episode.json"), "utf8"));
  const al = JSON.parse(fs.readFileSync(path.join(HERE, "..", "projects", "roanoke_v6", ep.wordsAlignment.file), "utf8"));
  const b17 = (ep.blocks || []).find((b) => b.id === "b17");
  const tl = (b17.elements || []).find((e) => e.id === "b17.timeline1");
  const ev = (tl.data.events || []).find((e) => e.spoken);
  ok("b17's label is linked to three measured words", !!ev && verifySpokenLink(ev.label, ev.spoken, al.tokens).length === 0, JSON.stringify(ev && verifySpokenLink(ev.label, ev.spoken, al.tokens)));
  const ext = linkExtent(ev.spoken, al.tokens);
  ok("b17's linked words run 487.86-488.74 s and the element leaves with them", !!ext && Math.abs(ext.from - 487.86) < 0.02 && Math.abs(ext.to - 488.74) < 0.02 && Math.abs((b17.audioStart + tl.out) - ext.to) < 0.02, JSON.stringify({ ext, outAbs: b17.audioStart + tl.out }));
  ok("spokenLinks reads the link off the event it belongs to", spokenLinks(tl).get("بعث يدوّر عليهم") === ev.spoken);
}

/* TITLE_ANCHOR_UNVERIFIED: the block's start is a cut, not a sound event
 * (owner, 2 Jan 2027 02:43). The search window opens 1.5 s before the block and
 * the distance rule stays at 1.5 s — these four cases pin both halves, so the
 * widening cannot become a leak from another block. */
{
  const d = path.join(dir, "anchor-edge");
  fs.mkdirSync(d, { recursive: true });
  const mk = (name, wordStart, titleIn) => {
    const dd = path.join(d, name);
    fs.mkdirSync(dd, { recursive: true });
    fs.writeFileSync(path.join(dd, "al.json"), JSON.stringify({ tokens: [
      { text: "سبتوا", status: "exact", kind: "content", start: wordStart, end: wordStart + 0.3 },
      { text: "المكان", status: "exact", kind: "content", start: 61.5, end: 61.9 },
    ] }));
    const sha = createHash("sha256").update(fs.readFileSync(path.join(dd, "al.json"))).digest("hex");
    fs.writeFileSync(path.join(dd, "episode.json"), JSON.stringify({
      id: name, fps: 30, wordsAlignment: { file: "al.json", sha256: sha },
      blocks: [{ id: "b02", seconds: 30, audioStart: 60, elements: [],
        titles: [{ text: "سبتوا المكان", in: titleIn, out: titleIn + 1.6 }],
        plateReview: { verdict: "clean", note: "fixture", reviewed: "2027-01-01", by: "fixture" } }],
    }));
    const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), dd, "--json"], { encoding: "utf8" });
    let fails = []; try { fails = JSON.parse(r.stdout).failures; } catch {}
    return fails.filter((f) => f.rule === "TITLE_ANCHOR_UNVERIFIED").map((f) => f.detail || "");
  };
  ok("positive: a title whose first word is measured 0.4 s before the block's start passes", mk("edge-ok", 59.6, 0.4).length === 0);
  ok("negative: a first word 1.6 s before the block's start is still refused", mk("edge-1p6", 58.4, 0.4).length === 1);
  ok("negative: a first word 2.0 s inside the block, with the title 2.0 s off it, is still refused", mk("edge-inside", 62.0, 0.4).length === 1);
  ok("negative: a first word 5.0 s before the block's start — another block — is still refused", mk("edge-5", 55.0, 0.4).length === 1);
}

/* DUP_WORD: b13's element must not enter while the title's gold word is on screen
 * (owner, 2 Jan 2027 02:43 — the approved title keeps its «نار», so the element
 * moves to the next measured word and no word is rewritten). */
{
  const ep = JSON.parse(fs.readFileSync(path.join(HERE, "..", "projects", "roanoke_v6", "episode.json"), "utf8"));
  const b13 = (ep.blocks || []).find((b) => b.id === "b13");
  const gold = (b13.titles || []).find((t) => t.gold === "نار");
  const il = (b13.elements || []).find((e) => e.id === "b13.il");
  ok("b13: the element no longer enters while the title's gold «نار» is up", !!gold && !!il && Number(il.in) >= Number(gold.out), JSON.stringify({ gold_out: gold && gold.out, il_in: il && il.in }));
  ok("b13: the element enters on a measured word, not on a guessed time", !!il && il.anchor && typeof il.anchor.at === "number" && Math.abs(il.anchor.at - (Number(b13.audioStart) + Number(il.in))) < 0.001, JSON.stringify(il && il.anchor));
}

/* DUP_WORD: b27's duplicate leaves from the element's side, and the approved title
 * with its gold stays exactly as it is (owner, 2 Jan 2027 02:43). */
{
  const ep = JSON.parse(fs.readFileSync(path.join(HERE, "..", "projects", "roanoke_v6", "episode.json"), "utf8"));
  const b27 = (ep.blocks || []).find((b) => b.id === "b27");
  const tl = (b27.elements || []).find((e) => e.id === "b27.timeline1");
  const labels = ((tl.data.events) || []).map((e) => e.label);
  ok("b27: the timeline no longer draws «الخريطة»", !labels.includes("الخريطة"), JSON.stringify(labels));
  const tt = (b27.titles || []).find((t) => t.text === "مش من الخريطة");
  ok("b27: the approved title and its gold are untouched", !!tt && tt.gold === "الخريطة", JSON.stringify(tt));
  ok("b27: the timeline still has at least two events to draw", labels.length >= 2, JSON.stringify(labels));
}

console.log(JSON.stringify({ pass, fail, dir }));
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
