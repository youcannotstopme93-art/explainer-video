/* Title word order.
 *
 * A title carries two parts: the keyword in `text` and the rest of the spoken
 * phrase in `gold` (a legacy field name — it is not a colour, it is "the rest").
 * Both belong to one sentence, so the drawn line has to follow the sentence:
 * in Arabic the part spoken first sits on the right, i.e. first in DOM order
 * under a rtl container.
 *
 * The old page put the keyword first in the DOM every time, so a keyword that
 * is spoken second still appeared at the right-hand start of the line
 * ("صليب ارسموا" instead of "ارسموا صليب"). Owner, 2027-01-01:
 * «الكلمة الذهبية لازم تظهر فى مكانها من الجملة، مش على الشمال دايمًا».
 *
 * Order is decided from the word timings, never from a constant, and never
 * from the order the two fields happen to sit in the data.
 */

const norm = (s) => String(s ?? "")
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  /* the script writes ٣ and the title writes 3; they are the same word */
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim()
  .toLowerCase();

const tokens = (s) => { const n = norm(s); return n ? n.split(" ") : []; };

/* Arabic attaches its prepositions and conjunctions to the word, so the script
 * writes «وملقاش» where the title holds «ملقاش». Same word, different letters
 * in front: compare the stems as well as the whole tokens. */
const strip = (w) => w.replace(/^(وال|بال|فال|كال|لل|ال|و|ف|ب|ك|ل)+/, "");
function tokenEq(a, b) {
  if (a === b) return true;
  const sa = strip(a), sb = strip(b);
  if (sa && sa === sb) return true;
  if (sa.length >= 3 && sb.length >= 3 && (sa.startsWith(sb) || sb.startsWith(sa))) return true;
  return false;
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* One entry of the timing list -> the forms it may be spoken as. Accepts the
 * forced alignment (text/spoken/start) and the plain ASR list (w/start). */
function entryForms(w) {
  const forms = new Set();
  for (const f of [w.text, w.w, w.word, ...(Array.isArray(w.spoken) ? w.spoken : [])]) {
    const n = norm(f);
    if (n) forms.add(n);
  }
  return forms;
}

/* Earliest time this phrase is spoken inside [from,to], or null.
 * Greedy in-order match, so a phrase still matches when one of the alignment
 * entries between its words was never placed. */
export function firstSpoken(phrase, words, from, to) {
  const tk = tokens(phrase);
  if (!tk.length || !Array.isArray(words) || !words.length) return null;
  const list = words.map((w) => ({ forms: entryForms(w), s: Number(w.start) })).filter((e) => e.forms.size);
  for (let start = 0; start < list.length; start++) {
    if (!Number.isFinite(list[start].s) || list[start].s < from || list[start].s > to) continue;
    let j = start, first = null, ok = true;
    for (const tok of tk) {
      let found = -1;
      for (let k = j; k < list.length && k <= j + 3; k++) {
        if (list[k].forms.has(tok) && Number.isFinite(list[k].s)) { found = k; break; }
      }
      if (found < 0) { ok = false; break; }
      if (first == null) first = list[found].s;
      j = found + 1;
    }
    if (ok && first != null) return first;
  }
  return null;
}


/* Every time this phrase is spoken inside [lo,hi], earliest first. */
function allSpoken(phrase, words, lo, hi) {
  const tk = tokens(phrase);
  if (!tk.length || !Array.isArray(words) || !words.length) return [];
  const list = words.map((w) => ({ forms: entryForms(w), s: Number(w.start) })).filter((e) => e.forms.size);
  const out = [];
  for (let start = 0; start < list.length; start++) {
    if (!Number.isFinite(list[start].s) || list[start].s < lo || list[start].s > hi) continue;
    let j = start, first = null, ok = true;
    for (const tok of tk) {
      let found = -1;
      for (let k = j; k < list.length && k <= j + 3; k++) {
        if (list[k].forms.has(tok) && Number.isFinite(list[k].s)) { found = k; break; }
      }
      if (found < 0) { ok = false; break; }
      if (first == null) first = list[found].s;
      j = found + 1;
    }
    if (ok && first != null) out.push(first);
  }
  return out;
}

/* The occurrence closest to the title's own anchor. Used when the phrase is
 * not inside the tight window: the title's in-point is the sentence's start,
 * so the nearest reading of each part is the one that belongs to this title. */
export function nearestSpoken(phrase, words, lo, hi, anchor) {
  const all = allSpoken(phrase, words, lo, hi);
  if (!all.length) return null;
  return all.reduce((best, t) => (Math.abs(t - anchor) < Math.abs(best - anchor) ? t : best), all[0]);
}


/* Where each part sits in the sentence the narrator actually read.
 * The script is the sentence's own order, so it settles the drawing order
 * without depending on the alignment: «... ارسموا صليب فوق الاسم ...» means
 * «ارسموا» is drawn first (rightmost), whatever order the two fields hold.
 * Returns {first:"key"|"rest", at:[i,j]} or null when the script lacks a part. */
export function orderFromScript(key, rest, script) {
  const tk = tokens(script);
  if (!tk.length) return null;
  const find = (phrase) => {
    const p = tokens(phrase), hits = [];
    if (!p.length) return hits;
    for (let i = 0; i + p.length <= tk.length; i++) {
      let ok = true;
      for (let k = 0; k < p.length; k++) if (!tokenEq(tk[i + k], p[k])) { ok = false; break; }
      if (ok) hits.push(i);
    }
    return hits;
  };
  const A = find(key), B = find(rest);
  if (!A.length || !B.length) return null;
  let best = null;
  for (const i of A) for (const j of B) {
    const d = Math.abs(i - j);
    if (!best || d < best.d) best = { i, j, d };
  }
  return { first: best.i < best.j ? "key" : "rest", at: [best.i, best.j], gap: best.d };
}

/* Ordered parts of one title, decided by which part is spoken first. */
export function titleParts(t, words, opts = {}) {
  const blockStart = Number(opts.blockStart ?? 0);
  const slack = Number(opts.slack ?? 6);
  const tail = Number(opts.tail ?? 1.5);
  const key = String(t.text ?? "");
  const rest = String(t.gold ?? "");
  if (!rest) return { parts: [{ text: key, keyword: true }], ordered: true, why: "keyword only" };
  /* THE MODEL. A title is one line, and the gold word is a word inside it. When
   * the keyword is part of the line there is nothing to order: the line is drawn
   * as written and the keyword is marked where it sits. Ordering only means
   * something when the two are separate phrases (a title whose keyword is not in
   * its own line), which is the older shape and is still handled below.
   *
   * The two-part path used to be applied to every title. On a title whose gold
   * word is inside its line it put the whole line inside the gold span and then
   * wrote the keyword again in white — b02 drew «لو سبتوا المكان اكتبوا اسم
   * المكان سبتوا», all of it gold. */
  if (key.includes(rest)) {
    return { parts: [{ text: key, keyword: true, inline: rest }], ordered: true, why: "the keyword is a word inside the line", source: "substring", a: null, b: null, conflict: null };
  }
  /* the order the sentence speaks the two parts is data when the alignment
   * cannot place them: two short words said inside one breath have no timing
   * gap to sort by, and the fallback put the keyword first, which reads as the
   * wrong phrase on screen ("تقيلة أدوات"). A title may say which part it
   * hears first; nothing else changes for a title that says nothing. */
  if (t.order === "rest-first") {
    return { parts: [{ text: rest, keyword: false }, { text: key, keyword: true }], ordered: true, why: "declared order: rest first", source: "declared" };
  }
  if (t.order === "key-first") {
    return { parts: [{ text: key, keyword: true }, { text: rest, keyword: false }], ordered: true, why: "declared order: keyword first", source: "declared" };
  }

  const from = blockStart + Number(t.in ?? 0) - slack;
  const to = blockStart + Number(t.out ?? t.in ?? 0) + tail;
  /* 1. the script's own sentence order, when the block's script holds both parts */
  const script = String(opts.script ?? "");
  if (script) {
    const o = orderFromScript(key, rest, script);
    if (o) {
      const parts = o.first === "key"
        ? [{ text: key, keyword: true }, { text: rest, keyword: false }]
        : [{ text: rest, keyword: false }, { text: key, keyword: true }];
      /* cross-check against the spoken timings. The script decides; a timing
       * that puts the parts the other way round is recorded, never applied —
       * a 4-14 s gap means the matcher found a different reading of the word,
       * not that the narrator reordered the sentence. */
      const ta = key ? nearestSpoken(key, words, blockStart - 1, blockStart + Number(opts.blockSeconds ?? 60) + 1, blockStart + Number(t.in ?? 0)) : null;
      const tb = nearestSpoken(rest, words, blockStart - 1, blockStart + Number(opts.blockSeconds ?? 60) + 1, blockStart + Number(t.in ?? 0));
      let conflict = null;
      if (ta != null && tb != null && (ta < tb) !== (o.first === "key")) {
        conflict = { script: o.first, timing: ta < tb ? "key" : "rest", gap: Math.abs(ta - tb), ta, tb };
      }
      return { parts, ordered: true, why: `script order (positions ${o.at[0]}/${o.at[1]})`, source: "script", conflict };
    }
  }
  let a = key ? firstSpoken(key, words, from, to) : null;
  let b = rest ? firstSpoken(rest, words, from, to) : null;
  if (a == null || b == null) {
    /* the tight window failed: fall back to the whole block, nearest to the
     * title's own anchor (its in-point is where the sentence starts). */
    const lo = blockStart - 1, hi = blockStart + Number(opts.blockSeconds ?? 60) + 1;
    const anchor = blockStart + Number(t.in ?? 0);
    if (a == null) a = key ? nearestSpoken(key, words, lo, hi, anchor) : null;
    if (b == null) b = nearestSpoken(rest, words, lo, hi, anchor);
  }

  if (a == null || b == null) {
    return {
      parts: [{ text: key, keyword: true }, { text: rest, keyword: false }],
      ordered: false,
      why: a == null && b == null ? "neither part found in window"
        : a == null ? "keyword not found in window" : "rest not found in window",
      a, b,
    };
  }
  if (b < a) {
    return { parts: [{ text: rest, keyword: false }, { text: key, keyword: true }],
      ordered: true, why: `rest spoken first (${b.toFixed(2)} < ${a.toFixed(2)})`, a, b };
  }
  return { parts: [{ text: key, keyword: true }, { text: rest, keyword: false }],
    ordered: true, why: `keyword spoken first (${a.toFixed(2)} <= ${b.toFixed(2)})`, a, b };
}

/* The line as HTML: one run of text in sentence order, the keyword wrapped. */
export function titleHTML(t, words, opts = {}) {
  const r = titleParts(t, words, opts);
  /* one line with the keyword marked in place: the words before it, the keyword
   * in its gold span, the words after it. The word is written once. */
  const one = r.parts.length === 1 ? r.parts[0] : null;
  if (one && one.inline) {
    const line = one.text, gold = one.inline, i = line.indexOf(gold);
    const pre = line.slice(0, i).trim(), post = line.slice(i + gold.length).trim();
    const html = [pre ? `<span class="w">${esc(pre)}</span>` : "", `<span class="k">${esc(gold)}</span>`, post ? `<span class="w">${esc(post)}</span>` : ""]
      .filter(Boolean).join(" ");
    return { html, ordered: true, why: r.why, parts: r.parts, source: r.source, conflict: null, a: null, b: null };
  }
  const html = r.parts
    .map((p) => (p.keyword ? `<span class="k">${esc(p.text)}</span>` : `<span class="w">${esc(p.text)}</span>`))
    .join(" ");
  return { html, ordered: r.ordered, why: r.why, parts: r.parts, a: r.a, b: r.b, source: r.source || "words", conflict: r.conflict || null };
}
