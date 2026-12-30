#!/usr/bin/env node
/**
 * elements_align — puts every element on its own word.
 *
 * An element does not carry a time until this runs: it carries `anchor.word`,
 * the word in the narration it serves. This resolves that word against the
 * alignment file the build uses and writes the element's in/out from it.
 *
 *   node bin/elements_align.mjs <episodeDir> [--alignment=file.json]
 *                               [--blocks=b26,b27] [--write] [--json]
 *
 * No constant offset, no old file, no fallback to a previous run's timing: if
 * an anchor word is not in the alignment, the element is unresolved and the
 * exit code is 1. A wrong time is worse than a missing element.
 */
import fs from "node:fs";
import path from "node:path";
import { normaliseArabic } from "../engine/elements.js";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const flag = (k) => args.includes(`--${k}`);
const WRITE = flag("write");
const ONLY = (opt("blocks", "") || "").split(",").filter(Boolean);

/* ---- which alignment the build uses -------------------------------------
 * Named first, then the newest forced alignment, then the acoustic one. The
 * file that is picked is printed with its mtime and token count so a run can
 * never quietly bind to an older timing than the one that was approved. */
function pickAlignment(dir, explicit) {
  if (explicit) {
    const p = path.resolve(explicit);
    if (!fs.existsSync(p)) throw new Error(`alignment not found: ${p}`);
    return p;
  }
  const named = path.join(dir, "words_aligned_forced_seq2.json");
  if (fs.existsSync(named)) return named;
  const forced = fs.readdirSync(dir).filter((f) => /^words_aligned_forced.*\.json$/.test(f))
    .map((f) => ({ f: path.join(dir, f), m: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  if (forced.length) return forced[0].f;
  const real = fs.readdirSync(dir).filter((f) => /^words_aligned_real.*\.json$/.test(f))
    .map((f) => ({ f: path.join(dir, f), m: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  if (real.length) return real[0].f;
  throw new Error(`no alignment file in ${dir} (looked for words_aligned_forced_seq2.json, words_aligned_forced*.json, words_aligned_real*.json)`);
}

const alignFile = pickAlignment(epDir, opt("alignment", null));
const ALIGN = JSON.parse(fs.readFileSync(alignFile, "utf8"));
const tokens = (ALIGN.tokens || []).filter((t) => typeof t.start === "number");

const EP = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));

/* score a candidate token against the anchor word: exact beats contained beats
 * a shared stem. Anything below 2 is not a match and the element stays open. */
function score(anchorN, tok) {
  const forms = [tok.text, ...(tok.spoken || [])].map(normaliseArabic).filter(Boolean);
  let best = 0;
  for (const f of forms) {
    if (f === anchorN) best = Math.max(best, 3);
    else if (anchorN.length >= 3 && (f.includes(anchorN) || anchorN.includes(f))) best = Math.max(best, 2);
    else if (anchorN.length >= 5 && f.slice(0, 5) === anchorN.slice(0, 5)) best = Math.max(best, 1);
  }
  return best;
}

const rows = [];
let unresolved = 0, moved = 0;
for (const b of EP.blocks || []) {
  if (ONLY.length && !ONLY.includes(b.id)) continue;
  const t0 = b.audioStart, t1 = b.audioEnd;
  const win = tokens.filter((t) => t.start >= t0 - 0.6 && t.start <= t1 + 0.6);
  for (const el of b.elements || []) {
    // legacy elements (svg line-art, canvas kinds) have no anchor and are not
    // part of the typed vocabulary: they are reported, never failed
    if (!el.type) { rows.push({ block: b.id, id: el.id || el.svg || el.kind || "legacy", status: "LEGACY_SKIPPED" }); continue; }
    if (!el.anchor || !el.anchor.word) { unresolved++; rows.push({ block: b.id, id: el.id || "?", anchor: null, status: "NO_ANCHOR" }); continue; }
    const anchorN = normaliseArabic(el.anchor.word);
    const after = el.anchor.after != null ? el.anchor.after : t0;
    // a word can repeat inside one block. The element's own last known time is
    // the hint that says which occurrence it serves; without it, the first
    // occurrence after `anchor.after` wins. Either way the word must match.
    const hint = el.anchor.at != null ? el.anchor.at : null;
    let best = null, bestScore = 0;
    if (hint != null) {
      for (const tok of win) {
        if (Math.abs(tok.start - hint) > 1.0) continue;
        const s = score(anchorN, tok);
        if (s > bestScore) { bestScore = s; best = tok; }
      }
    }
    if (!best) for (const tok of win) {
      if (tok.start < after - 0.6) continue;
      const s = score(anchorN, tok);
      if (s > bestScore) { bestScore = s; best = tok; if (s === 3) break; }
    }
    if (!best || bestScore < 2) {
      unresolved++;
      rows.push({ block: b.id, id: el.id || "?", anchor: el.anchor.word, status: "NOT_IN_ALIGNMENT", window: [t0, t1] });
      continue;
    }
    const inRel = +(best.start - t0).toFixed(2);
    const hold = el.hold != null ? el.hold : (el.out != null && el.in != null ? +(el.out - el.in).toFixed(2) : 4.0);
    const outRel = +Math.min(b.seconds - 0.2, inRel + hold).toFixed(2);
    const declared = el.anchor.at != null ? +el.anchor.at.toFixed(2) : null;
    const stale = declared != null && Math.abs(declared - best.start) > 0.02;
    rows.push({
      block: b.id, id: el.id || "?", type: el.type || el.kind || el.svg || "legacy",
      anchor: el.anchor.word, word_at: +best.start.toFixed(2), in: inRel, out: outRel,
      delta: declared != null ? +(best.start - declared).toFixed(2) : null,
      status: stale ? "STALE_ANCHOR" : (el.in != null && Math.abs(el.in - inRel) > 0.01 ? "RETIMED" : "ON_WORD"),
      match: ["", "stem", "contains", "exact"][bestScore],
    });
    if (el.in != null && Math.abs(el.in - inRel) > 0.01) moved++;
    if (WRITE) {
      el.anchor.at = +best.start.toFixed(2);
      el.in = inRel; el.out = outRel;
    }
  }
}

const summary = {
  alignment: { file: path.relative(epDir, alignFile) || alignFile, mtime: fs.statSync(alignFile).mtime.toISOString(), tokens: tokens.length },
  write: WRITE, elements: rows.length, retimed: moved, unresolved,
  by_status: rows.reduce((m, r) => (m[r.status] = (m[r.status] || 0) + 1, m), {}),
};
if (flag("json")) console.log(JSON.stringify({ summary, rows }, null, 1));
else {
  console.log(`alignment: ${summary.alignment.file}  (${summary.alignment.tokens} tokens, mtime ${summary.alignment.mtime})`);
  for (const r of rows) {
    const at = r.word_at != null ? r.word_at.toFixed(2) : "  -  ";
    console.log(`${r.status.padEnd(15)} ${r.block} ${String(r.id).padEnd(10)} ${String(r.anchor || "—").padEnd(18)} word@${at}  in=${String(r.in ?? "-").padStart(6)} out=${String(r.out ?? "-").padStart(6)} ${r.match || ""}${r.delta != null ? `  declared ${r.delta > 0 ? "+" : ""}${r.delta}` : ""}`);
  }
  console.log(JSON.stringify(summary));
}
if (WRITE && rows.length) {
  fs.writeFileSync(path.join(epDir, "episode.json"), JSON.stringify(EP, null, 1));
  console.log(`episode.json written: ${rows.length} elements, ${moved} retimed`);
}
process.exit(unresolved ? 1 : 0);
