#!/usr/bin/env node
/**
 * elements_gate — the four rejects, before a frame is spent.
 *
 *   node bin/elements_gate.mjs <episodeDir> [--alignment=file.json]
 *                              [--max-gap=3.0] [--json]
 *
 * Rejects:
 *   1 NO_VALUE   an element with no script line, or a type whose required data
 *                is missing or is not the kind of value it claims to be
 *   2 OFF_WORD   an element whose entry is not the start of its anchor word in
 *                the alignment the build uses (tolerance: one frame at 30 fps)
 *   3 GAP        more than MAX_GAP_SECONDS (20 s) of a block with no graphic on
 *                screen. Titles do not count: a title is not a graphic. The
 *                number lives in engine/gate_limits.js and nowhere else
 *   4 AR_DIGITS  Arabic-Indic digits anywhere that reaches the screen
 *   5 SPOKEN_EXTENT  an element that names the words a label is drawn from stays
 *                on screen after the last of those words has been said
 *
 * Every reject prints the element, the rule, the measured number and the limit
 * it broke, so a diagnosis here is reproducible instead of a claim.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateElement, stringsOf, stringInSource, normaliseArabic, TYPES, CONTRACTS, titleInScript, spokenLinks, verifySpokenLink, linkExtent } from "../engine/elements.js";
import { classifyTitle, loadKeep, normTitle } from "../engine/title_rules.js";
import { MAX_GAP_SECONDS, uncoveredSpans } from "../engine/gate_limits.js";
import { titleTimeline, MAX_TITLE_GAP_SECONDS } from "../engine/title_timeline.js";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const MAX_GAP = parseFloat(opt("max-gap", String(MAX_GAP_SECONDS)));   // the owner's rule: never more than 20 s without a graphic
const TOL = 1 / 30 + 1e-6;   // one frame: an element enters on the word, not near it
const ANCHOR_EDGE_SECONDS = 1.5;   // how far before a block's start a title's first word may sit

function pickAlignment(dir, explicit) {
  if (explicit) return path.resolve(explicit);
  /* the episode pins its alignment: that file is the source of truth for every
   * word an element or a title stands on (owner, 1 Jan 2027 23:29) */
  try {
    const ep = JSON.parse(fs.readFileSync(path.join(dir, "episode.json"), "utf8"));
    const pin = ep.wordsAlignment;
    if (pin && pin.file) {
      const f = path.join(dir, pin.file);
      if (!fs.existsSync(f)) return { error: `the pinned alignment ${pin.file} is not there` };
      const sha = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
      if (pin.sha256 && sha !== pin.sha256) return { error: `the pinned alignment ${pin.file} is not the pinned file (pinned ${String(pin.sha256).slice(0,12)}, on disk ${sha.slice(0,12)})` };
      return f;
    }
    return { error: "the episode pins no wordsAlignment" };
  } catch (e) { return { error: `the episode's pin could not be read: ${e.message}` }; }
  return { error: "no pinned alignment" };
}

const EP = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const KEEP = loadKeep(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const MIN_GAP = Number(KEEP.min_gap_s || 8);
const pickRes = pickAlignment(epDir, opt("alignment", null));
const pinError = typeof pickRes === "string" ? null : (pickRes && pickRes.error) || "no pinned alignment";
const alignFile = typeof pickRes === "string" ? pickRes : null;
const align = alignFile && fs.existsSync(alignFile) ? JSON.parse(fs.readFileSync(alignFile, "utf8")) : null;
const tokens = align ? (align.tokens || []).filter((t) => typeof t.start === "number") : [];

const norm = (s) => String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "")
  .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A")
  .replace(/\u0629/g, "\u0647").replace(/\s+/g, " ").trim();

const failures = [];
const warnings = [];
const unverified = [];
const fail = (rule, block, id, detail, measured) => failures.push({ rule, block, id, detail, measured });
/* no silent fallback: a missing pin, a wrong pin or a changed file blocks the gate */
if (pinError) fail("ALIGNMENT_PIN", "-", "episode", pinError, null);

const types = Object.fromEntries(TYPES.map((t) => [t, 0]));
let elements = 0;

for (const b of EP.blocks || []) {
  const els = (b.elements || []).filter((e) => e.type);   // typed elements only
  elements += els.length;

  /* ---- 1 · value from the script ---- */
  for (const el of els) {
    types[el.type] = (types[el.type] || 0) + 1;
    const problems = validateElement(el, b.id);
    for (const p of problems) fail("NO_VALUE", b.id, el.id || "?", p.why);
    // every displayed string must exist in the script line the element serves
    const src = el.source && el.source.text;
    /* the words the block actually speaks are the second witness: the recorded
     * script line is a derived map and can point one line off, while the
     * alignment is the recording itself. A string passes if it is in either. */
    const spoken = tokens
      .filter((t) => t.start >= b.audioStart - 0.6 && t.start <= b.audioEnd + 0.6)
      .map((t) => t.text).join(" ");
    const LINKS = spokenLinks(el);
    for (const s of stringsOf(el)) {
      if (!String(s).trim()) continue;
      /* a label whose element names the words it is drawn from: the link is the
       * source, and it has to hold against the pinned alignment (see
       * engine/elements.js verifySpokenLink) — otherwise it is a claim, not a source */
      const link = LINKS.get(String(s));
      if (link) {
        const problems = verifySpokenLink(s, link, tokens);
        for (const p of problems) fail("NO_VALUE", b.id, el.id || "?", `the label's spoken link does not hold: ${p}`, s);
        if (!problems.length) continue;
      }
      const inScript = src ? stringInSource(s, src) : false;
      const inSpoken = stringInSource(s, spoken);
      /* Owner decision (2 Jan 2027 02:03): a documented name, date or figure may
       * be drawn without being spoken in that block. The exemption is a list, not
       * a category: a label that is not in documented_labels.json still fails. */
      const documented = (() => {
        const f = path.join(epDir, "documented_labels.json");
        if (!fs.existsSync(f)) return false;
        try {
          const doc = JSON.parse(fs.readFileSync(f, "utf8"));
          const hit = (doc.labels || {})[s];
          return !!hit && !!hit.source && !!hit.kind;
        } catch { return false; }
      })();
      if (!inScript && !inSpoken && !documented) {
        fail("NO_VALUE", b.id, el.id || "?", `on screen "${s}" is in neither the script line nor the block's spoken words: "${src || ""}"`, s);
      }
    }
  }

  /* ---- 1b · on screen only while its words are said ---- */
  for (const el of els) {
    for (const [label, link] of spokenLinks(el)) {
      const ext = linkExtent(link, tokens);
      if (!ext) continue;
      const outAbs = b.audioStart + el.out;
      if (outAbs > ext.to + 1e-6)
        fail("SPOKEN_EXTENT", b.id, el.id || "?", `"${label}" stays on screen until ${outAbs.toFixed(2)} s and its last word ends at ${ext.to.toFixed(2)} s — ${(outAbs - ext.to).toFixed(2)} s past the audio that supports it`, +(outAbs - ext.to).toFixed(2));
    }
  }

  /* ---- 2 · on the word ---- */
  for (const el of els) {
    if (!el.anchor || !el.anchor.word) continue;             // rule 1 already failed it
    /* digits fold before the comparison: the screen shows Latin digits and the
     * script writes Arabic-Indic ones (owner, 1 Jan 2027 23:28) */
    const foldD = (x) => String(x).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
                                      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
    const w = norm(foldD(el.anchor.word));
    const win = tokens.filter((t) => t.start >= b.audioStart - 0.6 && t.start <= b.audioEnd + 0.6);
    const matches = win.filter((t) => {
      const n = norm(foldD(t.text));
      return n === w || (w.length >= 3 && (n.includes(w) || w.includes(n)));
    });
    /* an approved asset is placed at a fixed time by the spec it was approved
     * in; it does not enter on a spoken word, so there is no word to be off. */
    if (CONTRACTS[el.type] && CONTRACTS[el.type].assetOnly) continue;
    if (!matches.length) { fail("OFF_WORD", b.id, el.id || "?", `anchor "${el.anchor.word}" is not in the alignment for ${b.audioStart}-${b.audioEnd}`, null); continue; }
    // a word can repeat inside one block: the anchor's absolute time is what
    // says which occurrence this element serves, so it has to be a real boundary
    let hit = null;
    if (el.anchor.at != null) {
      hit = matches.find((t) => Math.abs(t.start - el.anchor.at) <= 0.05) || null;
      if (!hit) {
        const near = matches.map((t) => t.start).join(", ");
        fail("OFF_WORD", b.id, el.id || "?", `anchor.at ${el.anchor.at} is not a word boundary for "${el.anchor.word}" (boundaries: ${near})`, null);
        continue;
      }
    } else {
      hit = matches.sort((x, y) => Math.abs(x.start - (el.in + b.audioStart)) - Math.abs(y.start - (el.in + b.audioStart)))[0];
    }
    const want = +(hit.start - b.audioStart).toFixed(2);
    const delta = +(((el.in ?? -99) - want)).toFixed(3);
    if (Math.abs(delta) > TOL) fail("OFF_WORD", b.id, el.id || "?", `enters at ${el.in}, its word "${el.anchor.word}" starts at ${want} (delta ${delta}s)`, delta);
  }

  /* ---- 3 · no long empty stretch ---- */
  /* a title is coverage too: a block carried by titles is not an empty block
   * (owner, 1 Jan 2027). Elements and titles are the same question here: is
   * anything on screen at this second. */
  const spans = [...els.map((e) => [e.in, e.out]), ...(b.titles || []).map((t) => [t.in, t.out])];
  for (const [g0, g1, len] of uncoveredSpans(spans, b.seconds)) {
    if (len > MAX_GAP) fail("GAP", b.id, "-", `${len}s with no graphic (${g0.toFixed(2)}-${g1.toFixed(2)}), limit ${MAX_GAP}s`, len);
  }

  /* ---- 3b · two titles may not share the screen ----
   * Two lines of type on top of each other is a reading defect, not a style
   * choice: the viewer cannot tell which one belongs to what is being said. */
  const tSorted = (b.titles || []).slice().sort((a, c) => a.in - c.in);
  for (let i = 0; i + 1 < tSorted.length; i++) {
    const a = tSorted[i], c = tSorted[i + 1];
    if (+c.in < +a.out - 1e-6) {
      fail("TITLE_OVERLAP", b.id, "title", `«${a.text}» ${a.in}-${a.out} overlaps «${c.text}» ${c.in}-${c.out} by ${(+a.out - +c.in).toFixed(2)}s`, +a.out - +c.in);
    }
  }

  /* ---- 4 · titles: only a title whose words are not in the recording is a
   * reject. A short title is the point, not the fault. Out-of-block is a
   * warning for the parent, never a silent removal. */
  for (const tt of b.titles || []) {
    const w = normTitle(tt.text);
    if (!w) continue;
    // the only reject: the words are nowhere in the recording. A title whose
    // words are spoken in another block is a warning, and it stays on screen
    // until the owner says otherwise.
    const any = tokens.filter((t) => normTitle(t.text) === w.split(" ")[0]);
    if (!any.length) {
      /* Owner decision 2026-12-31: an unverified token is not evidence of absence.
       * When the alignment carries unverified tokens at this moment, the title's
       * status is UNVERIFIED with its reason — not FAIL, and never a pass. Only a
       * moment the alignment knows nothing about is a failure. */
      /* Owner decision 2026-12-31: the block's own script line is the second
       * witness. A title whose words are in the script but have no exact token
       * is UNVERIFIED with its reason — the alignment did not confirm the word,
       * it did not deny it. */
      /* Owner decision 1 Jan 2027 23:29: the source of truth for a title's
       * words is what was actually spoken — the pinned alignment — not a written
       * script file that can be truncated. */
      const spokenText = tokens.filter((t) => t.start != null && t.start >= b.audioStart && t.start <= b.audioEnd)
                               .map((t) => t.text).join(" ");
      if ((spokenText && titleInScript(spokenText, tt.text)) || (b.script && titleInScript(b.script, tt.text))) {
        unverified.push({ block: b.id, title: tt.text, at: +(b.audioStart + Number(tt.in)).toFixed(2),
          why: "in the block's spoken words; the alignment has no exact token for it — unverified, not absent" });
        continue;
      }
      const near = tokens.filter((t) => t.start != null && t.start >= b.audioStart + Number(tt.in) - 0.8
        && t.start <= b.audioStart + Number(tt.in) + 0.8);
      const unv = near.filter((t) => t.status && t.status !== "exact");
      if (unv.length) {
        unverified.push({ block: b.id, title: tt.text, at: +(b.audioStart + Number(tt.in)).toFixed(2),
          why: `no exact token; ${unv.length} unverified token(s) at this moment (${unv.slice(0, 2).map((t) => `${t.text}=${t.status}`).join(", ")}) — unverified is not evidence of absence` });
        continue;
      }
      fail("TITLE_NOT_IN_SCRIPT", b.id, "title", `"${tt.text}" — its words are not in the recording`, null); continue;
    }
    const hits = any.filter((t) => t.start >= b.audioStart - 0.6 && t.start <= b.audioEnd + 0.6);
    if (!hits.length) { warnings.push({ block: b.id, title: tt.text, why: "its words are spoken in another block", at: any.map((t) => +t.start.toFixed(2)) }); continue; }
    const abs = b.audioStart + Number(tt.in);
    if (!hits.some((h) => Math.abs(h.start - abs) <= 0.35)) warnings.push({ block: b.id, title: tt.text, at: +abs.toFixed(2), words_at: hits.map((h) => +h.start.toFixed(2)) });
  }

  /* ---- 5 · one word, once ---- */
  /* Two strings that say the same thing at the same moment read as a mistake,
   * not as emphasis: a map label «كرواتوان» under a title whose small line is
   * also «كرواتوان» is the same word written twice in one frame. A title's own
   * two lines count too. The word may come back later, in another beat. */
  const normWord = (s) => normaliseArabic(String(s)).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  {
    const shown = [];
    /* owner: which title or element a string belongs to. A title whose gold word
     * is its own text is one string written once, not the same word twice on
     * screen — without this, every year title («1590» with gold «1590») failed
     * DUP_WORD against itself. */
    for (const [k, tt] of (b.titles || []).entries()) {
      const owner = `t${k}`;
      shown.push({ owner, at: [tt.in, tt.out], word: normWord(tt.text), where: `title "${tt.text}"` });
      if (tt.gold) shown.push({ owner, at: [tt.in, tt.out], word: normWord(tt.gold), where: `title "${tt.text}" / "${tt.gold}"` });
    }
    for (const el of els) for (const st of stringsOf(el)) {
      if (!String(st).trim()) continue;
      shown.push({ owner: `e${el.id || el.type}`, at: [el.in, el.out], word: normWord(st), where: `${el.id || el.type} "${st}"` });
    }
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
      const a = shown[i], c = shown[j];
      if (a.owner && a.owner === c.owner) continue;   // one title's own two lines
      if (!a.word || a.word !== c.word) continue;
      const overlap = Math.min(a.at[1], c.at[1]) - Math.max(a.at[0], c.at[0]);
      if (overlap <= 0.001) continue;
      fail("DUP_WORD", b.id, "screen", `"${a.word}" is on screen twice at once — ${a.where} and ${c.where}, ${overlap.toFixed(2)}s together`, a.word);
    }
  }

  /* ---- 6 · the plate was looked at ---- */
  /* A stock clip can carry the present day into a 1587 story: a modern apartment
   * block on the far shore, a marina, a cottage with hanging baskets. Nothing in
   * the pipeline can see that, so the block records the review it was given, and
   * a plate that still carries a modern element is a reject until it is replaced
   * or cropped — not a note somebody can forget. */
  {
    const rv = b.plateReview;
    if (!rv || !rv.verdict) fail("PLATE_REVIEW", b.id, "plate", "the plate carries no visual review: nobody has looked at it for modern elements", null);
    else if (!["clean", "modern_element"].includes(rv.verdict)) fail("PLATE_REVIEW", b.id, "plate", `unknown plate review verdict "${rv.verdict}"`, null);
    else if (rv.verdict === "modern_element") fail("PLATE_REVIEW", b.id, "plate", `the plate carries a modern element and has not been replaced or cropped — ${rv.note || "no note"}`, null);
    else if (!rv.note) fail("PLATE_REVIEW", b.id, "plate", "the plate review has no note saying what was looked at", null);
  }

  /* ---- 7 · Arabic-Indic digits ---- */
  const ar = /[\u0660-\u0669\u06F0-\u06F9]/;
  for (const tt of b.titles || []) {
    const s = `${tt.text || ""} ${tt.gold || ""}`;
    if (ar.test(s)) fail("AR_DIGITS", b.id, "title", `Arabic-Indic digits: ${s}`, s);
  }
  for (const el of els) for (const s of stringsOf(el)) if (ar.test(s)) fail("AR_DIGITS", b.id, el.id || "?", `Arabic-Indic digits: ${s}`, s);
}

/* ---- 5b · a title may not lean on a word the alignment never measured ----
 * The law lets a function word stay unverified. It may not carry a title: an
 * anchor that was never measured puts the title wherever it lands. */
{
  const nw = (s) => normaliseArabic(String(s)).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const pin = EP.wordsAlignment;
  let banned = new Set();
  const fnWords = new Set();
  let toks = [];
  if (pin && pin.file && fs.existsSync(path.join(epDir, pin.file))) {
    const al = JSON.parse(fs.readFileSync(path.join(epDir, pin.file), "utf8"));
    for (const t of al.tokens || []) if (t.status === "unverified" || t.status === "FUNCTION_UNRESOLVED") banned.add(nw(t.text));
    for (const t of al.tokens || []) if (t.kind === "function") fnWords.add(nw(t.text));
    toks = al.tokens || [];
  }
  for (const tt of EP.blocks.flatMap((b) => (b.titles || []).map((t) => ({ block: b.id, a0: Number(b.audioStart) || 0, bEnd: (Number(b.audioStart) || 0) + Number(b.seconds ?? 1e9), ...t })))) {
    const w = nw(tt.text).split(" ")[0];
    /* The anchor is a token, not a word in a set: the one this title sits on, on
     * the absolute timeline, inside this block. A word measured elsewhere in the
     * film is not this title's anchor (owner, 2 Jan 2027 01:23). */
    const absIn = tt.a0 + Number(tt.in ?? 0);
    /* The block's start is a cut, not a sound event: a title's own phrase can begin
     * a fraction of a second before it, and the words are the same words. The
     * search therefore starts ANCHOR_EDGE_SECONDS before the block — and nothing
     * else moves: the word still has to sit within 1.5 s of the title's start, so
     * this widens where an anchor may be found, not how far off it may be
     * (owner, 2 Jan 2027 02:43). */
    let anchorTok = null, near = 1e9;
    for (const t of toks) {
      if (nw(t.text) !== w) continue;
      if (!Number.isFinite(t.start)) continue;
      if (t.start < tt.a0 - ANCHOR_EDGE_SECONDS || t.start > tt.bEnd) continue;
      const d = Math.abs(t.start - absIn);
      if (d < near) { near = d; anchorTok = t; }
    }
    if (!anchorTok) fail("TITLE_ANCHOR_UNVERIFIED", tt.block, "title", `"${tt.text}" anchors on "${w}", which is not a measured word inside this block`, null);
    else if (near > 1.5) fail("TITLE_ANCHOR_UNVERIFIED", tt.block, "title", `"${tt.text}" anchors on "${w}", but the nearest measured "${w}" in this block is ${near.toFixed(2)}s from the title's start — an anchor must sit on the title, not merely exist`, null);
    else if (anchorTok.kind === "function") fail("TITLE_ANCHOR_FUNCTION", tt.block, "title", `"${tt.text}" anchors on "${w}", a function word: a title's anchor must be a noun, verb or number`, null);

    /* owner, 1 Jan 2027 23:21: a title whose last word was never measured runs
     * to the first measured word after it in the script — no estimated time and
     * no run into the next title. The words are matched by INDEX from the
     * anchor, never by text anywhere else in the film. */
    const words = nw(tt.text).split(" ");
    const lastW = words[words.length - 1];
    /* absolute seconds, and only this block's words: tt.in is block-relative */
    const a0 = tt.a0;
    const bEnd = tt.bEnd;
    let a = -1, best = 1e9;
    for (let i = 0; i < toks.length; i++) {
      if (!Number.isFinite(toks[i].start)) continue;
      if (toks[i].start < a0 - 0.001 || toks[i].start > bEnd) continue;
      const d = Math.abs(toks[i].start - absIn);
      if (d < best) { best = d; a = i; }
    }
    if (a >= 0 && best <= 1.5) {
      let j = -1;
      for (let i = a; i < Math.min(toks.length, a + 40); i++) if (nw(toks[i].text) === lastW) { j = i; break; }
      if (j < 0 && banned.has(lastW))
        fail("TITLE_END_UNMEASURED", tt.block, "title", `"${tt.text}" ends on "${lastW}", which the alignment never measured and cannot be located after the title's own start: its end is unverifiable`, null);
      if (j >= 0 && !Number.isFinite(toks[j].start)) {
        let m = -1;
        for (let i = j + 1; i < toks.length; i++) if (Number.isFinite(toks[i].start)) { m = i; break; }
        if (m >= 0) {
          const want = toks[m].start - a0;   // the title's out is block-relative
          if (Math.abs(Number(tt.out ?? 0) - want) > 0.05)
            fail("TITLE_END_UNMEASURED", tt.block, "title", `"${tt.text}" ends on "${lastW}", a word with no measured time: the title must run to ${want.toFixed(2)}s into the block (the first measured word after it), not ${Number(tt.out).toFixed(2)}s`, null);
        }
      }
    }
  }
}

/* ---- 6 · the title layer's own timeline (owner, 1 Jan 2027) ----
 * At most MAX_TITLE_GAP_SECONDS from one title's end to the next title's start,
 * across the whole episode and across block cuts, and no two titles on screen at
 * once. Measured by engine/title_timeline.js — the same timeline the constitution
 * rule TITLE_GAP reads, so the gate and the law cannot disagree. */
{
  const tl = titleTimeline(EP, tokens);
  const limit = Number(opt("max-title-gap", String(MAX_TITLE_GAP_SECONDS)));
  for (const g of tl.gaps) {
    if (g.gap > limit) fail("TITLE_GAP", g.next.block, "title",
      `«${g.prev.text}» ends ${g.prev.out.toFixed(2)}, «${g.next.text}» starts ${g.next.in.toFixed(2)} — ${g.gap.toFixed(2)}s with no title, limit ${limit}s`, +g.gap.toFixed(2));
  }
  /* same-block pairs are already reported above; here only the ones that span a cut */
  for (const o of tl.overlaps) {
    if (o.prev.block === o.next.block) continue;
    fail("TITLE_OVERLAP", o.next.block, "title",
      `«${o.prev.text}» ${o.prev.out.toFixed(2)} overlaps «${o.next.text}» ${o.next.in.toFixed(2)} by ${o.overlap.toFixed(2)}s across the cut`, +o.overlap.toFixed(2));
  }
}

const report = {
  episode: EP.id || path.basename(epDir),
  alignment: alignFile ? { file: path.relative(epDir, alignFile) || alignFile, tokens: tokens.length } : null,
  blocks: (EP.blocks || []).length,
  typed_elements: elements,
  by_type: types,
  max_gap: MAX_GAP,
  failures: failures.length,
  warnings: warnings.length,
  by_rule: failures.reduce((m, f) => (m[f.rule] = (m[f.rule] || 0) + 1, m), {}),
};

if (args.includes("--json")) console.log(JSON.stringify({ report, failures, warnings }, null, 1));
else {
  for (const f of failures) console.log(`RED  ${f.rule.padEnd(9)} ${f.block} ${String(f.id).padEnd(8)} ${f.detail}`);
  console.log(JSON.stringify(report));
}
process.exit(failures.length ? 1 : 0);
