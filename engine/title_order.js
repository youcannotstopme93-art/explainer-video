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
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim()
  .toLowerCase();

const tokens = (s) => { const n = norm(s); return n ? n.split(" ") : []; };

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

/* Ordered parts of one title, decided by which part is spoken first. */
export function titleParts(t, words, opts = {}) {
  const blockStart = Number(opts.blockStart ?? 0);
  const slack = Number(opts.slack ?? 6);
  const tail = Number(opts.tail ?? 1.5);
  const key = String(t.text ?? "");
  const rest = String(t.gold ?? "");
  if (!rest) return { parts: [{ text: key, keyword: true }], ordered: true, why: "keyword only" };

  const from = blockStart + Number(t.in ?? 0) - slack;
  const to = blockStart + Number(t.out ?? t.in ?? 0) + tail;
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
  const html = r.parts
    .map((p) => (p.keyword ? `<span class="k">${esc(p.text)}</span>` : `<span class="w">${esc(p.text)}</span>`))
    .join(" ");
  return { html, ordered: r.ordered, why: r.why, parts: r.parts, a: r.a, b: r.b };
}
