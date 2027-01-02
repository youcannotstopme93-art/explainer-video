/* Basira — the six element types.
 *
 * One module owns the vocabulary: what each type is, what data it needs, what
 * it draws, and what box it occupies. The engine imports it in the browser and
 * the gate imports it in node, so the thing that renders and the thing that
 * checks can never drift apart.
 *
 * Rules this file exists to enforce:
 *   1. Every string on screen comes from the element's own `data`. Nothing is
 *      read from a shared svg asset, and no type has a hard-coded label.
 *   2. Every type draws only from `data` + its own timing. Given the same data
 *      at the same t it draws the same frame.
 *   3. Western digits only. Arabic-Indic digits are a reject, not a warning.
 *   4. One design voice: the title layer's font, weight and gold, and the
 *      element sits where the titles sit (lower third) unless it is a map or a
 *      table, which own the frame while they are up.
 */

import { SCENES } from "./shapes.js";
import { TITLE_FONT } from "./title_font.js";
export const TYPES = ["map", "table", "comparison", "timeline", "counter", "illustration"];
/* Approved assets are not drawn types: nothing of ours is drawn and no string of
 * ours reaches the screen, so they sit outside TYPES (whose six are the drawn
 * forms the tests cover) and carry their own contracts. */
export const ASSET_TYPES = ["subscribe_button"];

/* ---- the channel's one voice -------------------------------------------- */
/* the channel's one voice: the title face, imported, never re-declared
 * (owner, 1 Jan 2027 — one definition of a font in the whole title/element path) */
export const FONT = TITLE_FONT.family;
export const GOLD_LIGHT = "#f0d47a";
export const GOLD_DARK = "#c9a227";
export const INK_WHITE = "#ffffff";
export const INK_SHADOW = "rgba(0,0,0,0.92)";
export const FADE_IN = 0.12;   // v44 decision: a word is visible while it is said
export const FADE_OUT = 0.20;

const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/;
const DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

/* the comparison form used for "is this word in the script" — never for display */
export function normaliseArabic(s) {
  return String(s || "")
    .replace(DIACRITICS, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u060C\u061B\u061F.,:;!?()\[\]{}«»"'`\u0640]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ---- what each type needs ------------------------------------------------ */
/* Each contract lists its required fields and how to pull the strings that end
 * up on screen. The gate uses `strings` to prove every word came from the
 * script; the engine uses `draw` to put it there. */
export const CONTRACTS = {
  counter: {
    what: "one number that the narration names, with its caption",
    needs: ["value"],
    optional: ["label", "unit", "countUp", "pos", "size"],
    strings: (d) => [String(d.value), d.label, d.unit].filter(Boolean),
  },
  comparison: {
    what: "two quantities the narration compares, on one scale",
    needs: ["left.value", "right.value"],
    optional: ["left.label", "right.label", "axis", "mode", "pos"],
    strings: (d) => [
      String(d.left?.value ?? ""), d.left?.label,
      String(d.right?.value ?? ""), d.right?.label,
      d.axis?.unit,
    ].filter(Boolean),
  },
  timeline: {
    what: "an ordered set of dates or stages the narration walks through",
    needs: ["events"],
    optional: ["direction", "pos"],
    strings: (d) => (d.events || []).flatMap((e) => [String(e.at), e.label]).filter(Boolean),
  },
  table: {
    what: "a small table: columns, rows, one highlighted row",
    needs: ["columns", "rows"],
    optional: ["highlightRow", "pos", "colWidths"],
    strings: (d) => (d.columns || []).concat((d.rows || []).flat()).map(String),
  },
  map: {
    what: "a real map raster with a camera, markers and an optional route",
    needs: ["imagery.file", "imagery.bounds"],
    optional: ["camera", "markers", "route", "labels", "panel"],
    strings: (d) => (d.markers || []).map((m) => m.label)
      .concat((d.labels || []).map((l) => l.text)).filter(Boolean),
  },
  /* The subscribe overlay is an approved asset, not a drawing of ours: its
   * artwork and its two words (Subscribe / Subscribed) come from the file, so
   * there is no data block to fill and no string of ours to check. It is placed
   * at a fixed time from the approved spec, not on a spoken word, which is why
   * the gate skips OFF_WORD for it. */
  subscribe_button: {
    what: "the approved subscribe overlay, drawn as a keyed asset",
    needs: [],
    optional: ["asset", "at", "liftPx"],
    strings: () => [],
    assetOnly: true,
  },
  illustration: {
    what: "a drawing of the thing itself: a scene from the library, or listed shapes",
    /* a scene is the drawing. An element that names a scene needs no shape list,
     * and an element that names neither has nothing to draw. */
    needs: [],
    anyOf: [["scene"], ["shapes"], ["file"]],
    optional: ["viewBox", "pos", "caption", "scene", "rect", "file", "source", "license", "sha256"],
    strings: (d) => (d.shapes || []).filter((s) => s.kind === "text").map((s) => s.text)
      .concat([d.caption]).filter(Boolean),
  },
};

/* is this on-screen string in the script line it claims to come from?
 * Token by token, with the Arabic article tolerated on either side: «الصليب»
 * and «صليب» are the same word, and a gate that calls them different words is
 * a gate that fails correct work. */
export function stringInSource(text, source) {
  const a = normaliseArabic(text).split(" ").filter(Boolean);
  const b = normaliseArabic(source).split(" ").filter(Boolean);
  /* A word can be written joined to a particle: the script says «بـ٣» where
   * the screen says «3», and «سنة» where the film says «السنة». Both spellings
   * name the same thing, so each token is compared by every form it can take. */
  const forms = (t) => {
    const out = new Set([t]);
    if (t.length > 1 && "\u0648\u0628\u0644\u0641\u0643".includes(t[0])) out.add(t.slice(1));
    if (t.length > 3 && t.startsWith("\u0627\u0644")) out.add(t.slice(2));
    for (const f of [...out]) {
      if (f.length > 3 && f.startsWith("\u0627\u0644")) out.add(f.slice(2));
    }
    return out;
  };
  const bare = (t) => {
    let x = t;
    if (x.length > 3 && x.startsWith("\u0648")) x = x.slice(1);        // و prefix
    if (x.length > 3 && x.startsWith("\u0628")) x = x.slice(1);        // ب prefix
    if (x.length > 3 && x.startsWith("\u0627\u0644")) x = x.slice(2);  // ال
    return x;
  };
  const set = new Set(b.map(bare));
  for (const t of b) for (const f of forms(t)) set.add(f);
  if (!a.length) return true;
  if (set.size && a.every((t) => [...forms(t)].some((f) => set.has(f) || set.has(bare(f))))) return true;
  // a short phrase may also appear as a run inside the line
  const bs = b.map(bare);
  for (let i = 0; i + a.length <= bs.length; i++) {
    if (a.every((t, k) => bs[i + k] === bare(t))) return true;
  }
  return false;
}

/* ---- a label drawn from words the recording says in another spelling -----
 * A label may render the narration in a spelling the script line does not carry:
 * b17 draws «بعث يدوّر عليهم» where the recording says «بعت يدوّر عليهم» (the MSA form
 * of the same verb). That is not an exemption and not a fuzzy match: the element
 * names the alignment tokens the label is drawn from, by time, and the gate checks
 * the link against the pinned alignment. Each named token has to exist at that time
 * with that text, the label has to have exactly one word per token, and a word that
 * differs from its token has to be declared as that token's rendering. A label that
 * names no real words fails, and so does a link that names the wrong ones. */
export function spokenLinks(el) {
  const out = new Map();
  for (const e of ((el && el.data && el.data.events) || [])) {
    if (e && e.label && e.spoken) out.set(String(e.label), e.spoken);
  }
  return out;
}

const linkWord = (s) => normaliseArabic(String(s || "")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tokenAt = (tokens, at) => (tokens || []).find((t) => typeof t.start === "number" && Math.abs(t.start - Number(at)) <= 0.02) || null;

export function verifySpokenLink(label, link, tokens) {
  const bad = [];
  const words = linkWord(label).split(" ").filter(Boolean);
  const specs = (link && Array.isArray(link.tokens)) ? link.tokens : [];
  if (!specs.length) return ["the link names no tokens"];
  if (specs.length !== words.length) bad.push(`the label has ${words.length} words and the link names ${specs.length} tokens`);
  specs.forEach((spec, i) => {
    const t = tokenAt(tokens, spec.at);
    if (!t) { bad.push(`the link names a word at ${spec.at} s and the alignment has none there`); return; }
    const spoken = linkWord(t.text);
    if (linkWord(spec.text) !== spoken) bad.push(`the link calls the word at ${spec.at} s "${spec.text}" and the alignment says "${t.text}"`);
    const w = words[i];
    if (!w) return;
    const rendered = (link.rendering || {})[w];
    if (w !== spoken && linkWord(rendered) !== spoken) bad.push(`"${w}" is not the word at ${spec.at} s ("${t.text}") and no rendering declares it`);
  });
  return bad;
}

/* the stretch of recording a linked label is drawn from: first word in, last word out */
export function linkExtent(link, tokens) {
  const starts = [], ends = [];
  for (const spec of ((link && link.tokens) || [])) {
    const t = tokenAt(tokens, spec.at);
    if (!t) continue;
    starts.push(t.start);
    if (typeof t.end === "number") ends.push(t.end);
  }
  if (!ends.length) return null;
  return { from: Math.min(...starts), to: Math.max(...ends) };
}

/* every string this element will put on screen */
export function stringsOf(el) {
  const c = CONTRACTS[el && el.type];
  if (!c) return [];
  try { return c.strings(el.data || {}).map(String).filter((s) => s && s.length); } catch { return []; }
}

/* ---- validation: pure, shared by the gate and the engine ----------------- */
export function validateElement(el, where = "") {
  const bad = [];
  const push = (why) => bad.push({ where, id: el && el.id, why });
  if (!el || typeof el !== "object") { push("element is not an object"); return bad; }
  if (!el.type) { push("no type — every element declares one of " + TYPES.concat(ASSET_TYPES).join("/")); return bad; }
  const c = CONTRACTS[el.type];
  if (!c) { push(`unknown type: ${el.type}`); return bad; }
  const d = el.data;
  /* an assetOnly type is an approved file on screen: nothing of ours is drawn
   * and nothing of ours is written, so there is no data block to require. */
  if (c.assetOnly && (d == null || typeof d !== "object")) {
    if (!el.source || !el.source.text) push("no source.text — an element with no script line has no value to show");
    return bad;
  }
  if (!d || typeof d !== "object") { push(`${el.type} with no data block`); return bad; }

  /* An element whose out is not after its in never draws. It used to be written
   * silently — two titles carried in 30.18 / out 30 because one time was absolute
   * and the other relative to the block — and the only trace was a title that
   * never appeared on the film. A negative or zero duration is a data error, so
   * it is refused here instead of being discovered on a frame weeks later. */
  if (typeof el.in === "number" && typeof el.out === "number" && !(el.out > el.in))
    push(`out ${el.out} is not after in ${el.in} — the element can never draw`);

  for (const k of c.needs) {
    const v = k.split(".").reduce((o, p) => (o == null ? o : o[p]), d);
    const empty = v == null || (Array.isArray(v) && !v.length) || v === "";
    if (empty) push(`${el.type} missing required data.${k}`);
  }
  /* a type may accept any one of several shapes of data: an illustration is a
   * scene or a list of shapes, and neither one alone is "the" requirement. */
  if (c.anyOf) {
    const filled = (k) => {
      const v = k.split(".").reduce((o, p) => (o == null ? o : o[p]), d);
      return !(v == null || (Array.isArray(v) && !v.length) || v === "");
    };
    if (!c.anyOf.some((set) => set.every(filled)))
      push(`${el.type} needs one of: ${c.anyOf.map((set) => "data." + set.join("+data.")).join(" or ")}`);
  }
  if (!el.source || !el.source.text) push("no source.text — an element with no script line has no value to show");
  if (!el.anchor || !el.anchor.word) push("no anchor.word — an element that is not on a word has no entry");

  // per-type shape checks that a "needs" list cannot express
  if (el.type === "counter" && d.value != null && !/^[0-9][0-9,.:%٪\s-]*$/.test(String(d.value).trim()))
    push(`counter value is not a Western-digit number: ${d.value}`);
  if (el.type === "comparison") {
    const l = d.left || {}, r = d.right || {};
    if (!/^[0-9][0-9,.:%٪\s-]*$/.test(String(l.value ?? "").trim())) push(`comparison left value is not a number: ${l.value}`);
    if (!/^[0-9][0-9,.:%٪\s-]*$/.test(String(r.value ?? "").trim())) push(`comparison right value is not a number: ${r.value}`);
  }
  if (el.type === "timeline") {
    const ev = d.events || [];
    if (ev.length < 2) push(`timeline needs at least 2 events, has ${ev.length}`);
    ev.forEach((e, i) => { if (!e || !e.at || !e.label) push(`timeline event ${i} needs at/at+label`); });
  }
  if (el.type === "table") {
    const cols = d.columns || [], rows = d.rows || [];
    rows.forEach((r, i) => { if (r.length !== cols.length) push(`table row ${i} has ${r.length} cells, columns say ${cols.length}`); });
    if (d.highlightRow != null && (d.highlightRow < 0 || d.highlightRow >= rows.length)) push(`table highlightRow ${d.highlightRow} is outside 0..${rows.length - 1}`);
  }
  /* a picture on screen with no recorded origin is a picture we cannot use:
   * an archival still carries its file, its source, its licence and its sha. */
  if (el.type === "illustration" && d.file) {
    if (!d.source) push("illustration still has no source — a picture with no origin cannot be licensed");
    if (d.license == null) push("illustration still has no licence");
    if (!d.sha256) push("illustration still has no sha256 — the file on screen is not the file that was cleared");
  }
  if (el.type === "map") {
    const im = d.imagery || {};
    if (!im.source) push("map imagery.source missing — a map without its source cannot be licensed");
    if (im.license == null) push("map imagery.license missing");
    if (im.file && !im.bounds) push("map imagery.bounds missing — markers cannot be placed on a raster without its window");
    for (const m of d.markers || []) if (typeof m.lon !== "number" || typeof m.lat !== "number") push(`marker ${m.label || "?"} has no numeric lon/lat`);
    if (!(d.markers || []).length && !(d.route || []).length && !d.camera) push("map says nothing: no markers, no route, no camera");
  }
  if (el.type === "illustration") {
    const ok = ["rect", "circle", "line", "poly", "arrow", "text", "path"];
    (d.shapes || []).forEach((s, i) => { if (!ok.includes(s.kind)) push(`illustration shape ${i} has unknown kind: ${s.kind}`); });
  }

  // digits: the display rule, checked on every string the element will show
  for (const s of stringsOf(el)) {
    if (AR_DIGITS.test(s)) push(`Arabic-Indic digits on screen (reject, Western digits only): ${s}`);
  }
  return bad;
}

/* ---- screen box: what the overlap gate measures -------------------------- */
export function elementBox(el) {
  if (!el) return null;
  if (el.box) return { x: el.box[0], y: el.box[1], w: el.box[2], h: el.box[3] };
  const d = el.data || {};
  const pos = d.pos || {};
  if (el.type === "map") {
    const P = d.panel || { cx: 960, cy: 470, w: 1440, h: 660 };
    return { x: P.cx - P.w / 2, y: P.cy - P.h / 2, w: P.w, h: P.h };
  }
  if (el.type === "counter") {
    const cx = pos.x ?? 960, cy = pos.y ?? 560, size = d.size ?? 288;
    const w = Math.max(size * 0.9, String(d.value).length * size * 0.62);
    return { x: cx - w / 2, y: cy - size, w, h: size + 110 };
  }
  if (el.type === "comparison") {
    const cx = pos.x ?? 960, cy = pos.y ?? 500, w = d.width ?? 1200, h = d.height ?? 300;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  if (el.type === "timeline") {
    const cx = pos.x ?? 960, cy = pos.y ?? 560, w = d.width ?? 1400, h = d.height ?? 220;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  if (el.type === "table") {
    const cx = pos.x ?? 960, cy = pos.y ?? 520;
    const cols = (d.columns || []).length || 1, rows = (d.rows || []).length;
    const w = d.width ?? 1200, rh = d.rowHeight ?? 86;
    return { x: cx - w / 2, y: cy - ((rows + 1) * rh) / 2, w, h: (rows + 1) * rh };
  }
  if (el.type === "illustration") {
    const cx = pos.x ?? 960, cy = pos.y ?? 520, w = d.width ?? 1200, h = d.height ?? 640;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  return null;
}

/* ---- drawing helpers: one voice, one set of measurements ---------------- */
function fadeAt(el, t) {
  const a = Math.min(1, (t - el.in) / FADE_IN) * Math.min(1, (el.out - t) / FADE_OUT);
  return Math.max(0, Math.min(1, a));
}
function rule(ctx, cx, y, w, alpha = 1) {
  if (w <= 0) return;
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, GOLD_DARK); g.addColorStop(1, GOLD_LIGHT);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = g; ctx.lineWidth = 2.5; ctx.lineCap = "butt";
  ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx + w / 2, y); ctx.stroke();
  ctx.restore();
}
function inkText(ctx, s, x, y, o = {}) {
  const size = o.size || 64;
  ctx.save();
  ctx.font = `${o.weight || 700} ${size}px ${o.font || FONT}, serif`;
  ctx.textAlign = o.align || "center";
  ctx.textBaseline = "alphabetic";
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  /* D15 applies to every string on screen, not only to titles: a number, a
   * counter, a label and a sign are gold like everything else. The white figure
   * with a heavy black outline that the counter drew was the one element on the
   * film breaking a rule the gate never looked at. The outline stays only as a
   * thin ground for legibility — it is not part of the letterform. */
  ctx.lineWidth = Math.max(4, size * 0.028);
  ctx.strokeStyle = INK_SHADOW;
  ctx.strokeText(s, x, y);
  /* the same gradient the title wears, measured across the string itself: a
   * fixed 400 px window turns flat on a 288 px figure, and one element in a
   * different gold from the rest reads as work assembled from two places. */
  const halfW = Math.max(60, ctx.measureText(s).width / 2);
  const gold = ctx.createLinearGradient(x - halfW, y, x + halfW, y);
  gold.addColorStop(0, GOLD_DARK); gold.addColorStop(0.55, "#e2c25c"); gold.addColorStop(1, GOLD_LIGHT);
  ctx.fillStyle = gold;
  ctx.fillText(s, x, y);
  ctx.restore();
  return ctx.measureText ? 0 : 0;
}
function goldText(ctx, s, x, y, o = {}) {
  const size = o.size || 44;
  ctx.save();
  ctx.font = `${o.weight || 700} ${size}px ${o.font || FONT}, serif`;
  ctx.textAlign = o.align || "center";
  ctx.textBaseline = "alphabetic";
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  const g = ctx.createLinearGradient(x - 200, y, x + 200, y);
  g.addColorStop(0, GOLD_DARK); g.addColorStop(1, GOLD_LIGHT);
  ctx.lineWidth = Math.max(6, size * 0.06);
  ctx.strokeStyle = INK_SHADOW; ctx.strokeText(s, x, y);
  ctx.fillStyle = g; ctx.fillText(s, x, y);
  ctx.restore();
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOut = (v) => 1 - Math.pow(1 - clamp01(v), 3);
const num = (v) => {
  const n = parseFloat(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
};
/* A year is not a quantity: "2,021" on screen is wrong for a year and the
 * number is written the way it is spoken. Only a plain integer in the year
 * range is treated this way; every other figure keeps its grouping, and
 * `group:true` forces it back for a number that really is a count. */
const isYearValue = (n, dec) => dec === 0 && Number.isInteger(n) && n >= 1000 && n <= 2099;
const fmt = (v, opts = {}) => {
  const n = num(v);
  if (n == null) return String(v);
  const dec = (String(v).split(/[.,]/)[1] || "").length;
  const group = opts.group === true ? true : opts.group === false ? false : !isYearValue(n, dec);
  return n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: group });
};

/* ---- the six drawers ---------------------------------------------------- */
/* a counter is not one design repeated: the same number can be a bare figure on
 * a rule, a figure inside a drawn ring, a figure over a growing bar, or a figure
 * counting up inside a frame that never changes width. The treatment is chosen
 * by what the number means, so twenty counters do not look like one counter
 * twenty times. */
function counterVariant(d) {
  if (d.variant) return d.variant;
  const v = Number(d.value);
  if (Number.isFinite(v) && v >= 1000) return "bar";
  if (d.unit) return "bar";
  if (d.label && /سنة|عام|قرن|١٤|١٥|١٦|١٧|١٨|١٩|٢٠/.test(String(d.label))) return "ring";
  const h = String(d.id || d.value || "").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return ["rule", "ring", "bar", "count"][h % 4];
}

function drawCounter(ctx, el, t, p) {
  const d = el.data, W = 1920;
  /* the whole figure group — number, rule, ring, bar and its caption — is moved
   * as one. Moving only the number's baseline left the caption where it was and
   * the ink still ended at y=766, six pixels above the title band at 773; -96
   * opened that to 22px, -160 gives ~85px. */
  ctx.save();
  ctx.translate(0, -160);
  const pos = d.pos || {};
  const size = d.size || 288;
  const cx = pos.x ?? W / 2;
  /* the figure sits in the lower third, but high enough that its ink clears the
   * title band: at 830 a 196px number reached y=765 and the title starts at 773,
   * a measured 7px gap that read as a collision on the frame. 770 leaves ~68px.
   * The element's rect does not place a counter — this is its anchor. */
  const cy = pos.y ?? 830;
  const variant = counterVariant(d);
  // the whole string is measured and drawn every frame. A count-up that scales
  // a number through intermediate values is how a digit stream ends up wider
  // than the frame; the number matters more than the animation.
  /* the figure counts up to its value over the first 0.9 s. The final value is
   * the widest the number ever gets (it counts from zero), so the layout is
   * measured once on the final string and the intermediate frames can only be
   * narrower: a count-up that grows past the frame is what the old comment
   * warned about, and it cannot happen here. */
  const nv = num(d.value);
  const decs = (String(d.value).split(/[.,]/)[1] || "").length;
  const q = clamp01((t - el.in) / 0.9);
  const eased = 1 - Math.pow(1 - q, 3);
  const shown = nv == null ? fmt(d.value)
    : fmt(decs ? (nv * eased).toFixed(decs) : String(Math.round(nv * eased)));
  const label = d.label || "";
  const unit = d.unit ? ` ${d.unit}` : "";
  const body = `${shown}${unit}`;
  ctx.save();
  ctx.font = `700 ${size}px ${FONT}, serif`;
  const w = ctx.measureText(body).width;
  ctx.restore();
  const grow = clamp01((t - el.in) / 0.45);
  if (variant === "rule") {
    /* a rule with no word under it is an orphan line: it is drawn only when
     * there is a label for it to sit above */
    if (label) rule(ctx, cx, cy - size * 0.92, Math.max(w * 0.72, 160), clamp01((t - el.in) / 0.28));
    inkText(ctx, body, cx, cy, { size });
  } else if (variant === "ring") {
    /* the ring draws itself around the figure: the number is framed, not ruled */
    ctx.save();
    ctx.globalAlpha *= grow;
    ctx.strokeStyle = "rgba(232,198,90,0.95)";
    ctx.lineWidth = Math.max(3, size * 0.022);
    const r = Math.max(w * 0.62, size * 0.60);
    /* the caption goes below the ring, never inside it: a ring that closes on a
     * line of type is the same defect as a rule through a word */
    var ringLabelY = cy - size * 0.34 + r + Math.max(78, size * 0.30);
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.34, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * grow);
    ctx.stroke();
    ctx.restore();
    inkText(ctx, body, cx, cy, { size });
  } else if (variant === "bar" && label) {
    /* a bar grows under the figure: the number has a size you can see. With no
     * label under it the bar is an orphan line, and an orphan line is removed. */
    const bw = Math.max(w * 1.25, 420), bh = Math.max(14, size * 0.07);
    const by = cy + (d.labelGap ?? 94) + Math.max(52, size * 0.18);
    ctx.save();
    ctx.globalAlpha *= 0.28;
    ctx.fillStyle = "rgba(240,212,122,1)";
    ctx.fillRect(cx - bw / 2, by, bw, bh);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= 1;
    const g = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
    g.addColorStop(0, GOLD_DARK); g.addColorStop(1, GOLD_LIGHT);
    ctx.fillStyle = g;
    ctx.fillRect(cx - bw / 2, by, bw * grow, bh);
    ctx.restore();
    inkText(ctx, body, cx, cy, { size });
  } else {
    /* count-up inside a frame that never changes width: the final string is
     * measured once, so the digits can climb without the number jumping */
    const v = Number(d.value);
    const n = Number.isFinite(v) ? Math.max(0, Math.round(v * grow)) : null;
    const shownNow = n == null ? shown : fmt(n);
    inkText(ctx, `${shownNow}${unit}`, cx, cy, { size });
    rule(ctx, cx, cy - size * 0.92, Math.max(w * 0.72, 160), clamp01((t - el.in) / 0.28));
  }
  if (label) {
    /* the caption sits under the number's own ink, not at a typed offset: at a
     * large size the figure's descender reached the caption and crossed it */
    let capY = cy + (d.labelGap ?? 94);
    if (variant !== "ring") {
      ctx.save();
      ctx.font = `700 ${size}px ${FONT}, serif`;
      const desc = ctx.measureText(body).actualBoundingBoxDescent || size * 0.28;
      ctx.restore();
      capY = cy + desc + Math.max(44, size * 0.18);
    }
    goldText(ctx, label, cx, variant === "ring" ? ringLabelY : capY, { size: d.labelSize ?? 72 });
  }
  ctx.restore();
}

function drawComparison(ctx, el, t, p) {
  const d = el.data;
  const pos = d.pos || {};
  const cx = pos.x ?? 960, cy = pos.y ?? 500;
  const w = d.width ?? 1200;
  const barH = d.barHeight ?? 64;
  const gap = d.gap ?? 118;
  const l = d.left || {}, r = d.right || {};
  const lv = num(l.value) ?? 0, rv = num(r.value) ?? 0;
  const max = (d.axis && num(d.axis.max)) || Math.max(lv, rv, 1);
  const grow = easeOut((t - el.in) / 0.55);
  // Arabic reads right to left: the number sits on the right edge, its bar runs
  // leftwards from it, and the caption starts at the bar's right end
  const valueW = 300;
  const right = cx + w / 2;
  const barRight = right - valueW;
  const barLeft = cx - w / 2;
  const barMax = barRight - barLeft;
  const rows = [ { side: r, v: rv, y: cy }, { side: l, v: lv, y: cy + gap } ];
  for (const row of rows) {
    const label = row.side.label || "";
    inkText(ctx, fmt(row.side.value), right - 20, row.y + barH * 0.42, { size: d.valueSize ?? 88, align: "right" });
    if (label) goldText(ctx, label, barRight, row.y - 22, { size: d.labelSize ?? 40, align: "right" });
    const len = (row.v / max) * barMax * grow;
    const g = ctx.createLinearGradient(barLeft, 0, barRight, 0);
    g.addColorStop(0, GOLD_DARK); g.addColorStop(1, GOLD_LIGHT);
    ctx.save();
    ctx.fillStyle = g;
    ctx.globalAlpha *= 0.92;
    ctx.fillRect(barRight - Math.max(0, len), row.y, Math.max(0, len), barH * 0.42);
    ctx.restore();
  }
  if (d.axis && d.axis.label) goldText(ctx, d.axis.label, cx, cy + gap + barH + 40, { size: 34 });
}

function drawTimeline(ctx, el, t, p) {
  const d = el.data;
  const pos = d.pos || {};
  const cx = pos.x ?? 960, cy = pos.y ?? 560;
  const w = d.width ?? 1400;
  const ev = d.events || [];
  const n = Math.max(1, ev.length - 1);
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const draw = easeOut((t - el.in) / 0.6);
  // Arabic reads right to left: the first event sits on the right
  const X = (i) => x1 - ((x1 - x0) * i) / n;
  ctx.save();
  ctx.strokeStyle = GOLD_LIGHT; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, cy); ctx.lineTo(x1 - (x1 - x0) * draw, cy); ctx.stroke();
  ctx.restore();
  ev.forEach((e, i) => {
    const x = X(i);
    if (x < x1 - (x1 - x0) * draw - 1) return;
    ctx.save();
    ctx.fillStyle = GOLD_LIGHT;
    ctx.beginPath(); ctx.arc(x, cy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    /* the distance from the line to the year and to the label is data, not a
     * constant: a six-event timeline on one line had 1 px between the ink above
     * and below it, which passes a "no overlap" check and is still unreadable.
     * The defaults are the old values, so an element that says nothing keeps
     * the shape it had. */
    inkText(ctx, String(e.at), x, cy + (d.dateDy ?? 58), { size: d.dateSize ?? 46, color: GOLD_LIGHT });
    if (e.label) inkText(ctx, e.label, x, cy + (d.labelDy ?? -34), { size: d.labelSize ?? 40, align: "center" });
  });
}

/* where the gold rule goes under a line of type: below the deepest descender
 * the line actually has, never through it. A fixed fraction of the row height
 * crosses the words as soon as the type or the row height changes. */
function inkRuleY(ctx, texts, baseline, size) {
  ctx.save();
  ctx.font = `700 ${size}px ${FONT}, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  let d = 0;
  for (const s of texts) {
    const m = ctx.measureText(String(s));
    d = Math.max(d, m.actualBoundingBoxDescent || size * 0.3);
  }
  ctx.restore();
  return baseline + d + Math.max(12, size * 0.26);
}

function drawTable(ctx, el, t, p) {
  const d = el.data;
  const pos = d.pos || {};
  const cx = pos.x ?? 960, cy = pos.y ?? 520;
  const w = d.width ?? 1200;
  const rh = d.rowHeight ?? 74;
  const cols = d.columns || [], rows = d.rows || [];
  const nRows = rows.length + 1;
  const top = cy - (nRows * rh) / 2;
  const cw = w / Math.max(1, cols.length);
  const reveal = easeOut((t - el.in) / 0.5);
  const X = (i) => cx + w / 2 - cw * (i + 0.5);   // right-to-left column order
  /* where the type actually ends, measured from the glyphs and not from the
   * font size: Arabic bowls and tails reach well below the nominal descent, and
   * a rule placed on a guessed y crossed the words it was meant to separate.
   * Every rule in the table is now placed from the deepest ink above it. */
  const inkBottom = (txt, y, size) => {
    ctx.save();
    ctx.font = `700 ${size}px ${FONT}, serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(String(txt));
    const desc = (m && m.actualBoundingBoxDescent) || size * 0.32;
    ctx.restore();
    return y + desc;
  };
  const headSize = d.headSize ?? 40, cellSize = d.cellSize ?? 42;
  /* the header sits higher in its row than the cells do, so the rule has room
   * to clear a descending letter (ج ح خ ر و ي). Measured: the previous baseline
   * left 73.6px of a 74px row and the clamp pulled the rule back up into the
   * tail of the ج in «الاستنتاج». The rule is now always 18px under the deepest
   * glyph, and the row it belongs to is tall enough to hold it. */
  const headBase = top + rh * 0.52;
  cols.forEach((cname, i) => goldText(ctx, cname, X(i), headBase, { size: headSize, alpha: reveal }));
  const headInk = Math.max(...cols.map((cname) => inkBottom(cname, headBase, headSize)));
  rule(ctx, cx, headInk + 18, w * reveal, 1);
  rows.forEach((row, ri) => {
    const y = top + rh * (ri + 1);
    const hi = d.highlightRow === ri;
    const a = easeOut((t - el.in) / 0.5 - ri * 0.12);
    if (a <= 0) return;
    if (hi) {
      ctx.save();
      ctx.globalAlpha *= 0.14 * a;
      const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      g.addColorStop(0, GOLD_DARK); g.addColorStop(1, GOLD_LIGHT);
      ctx.fillStyle = g; ctx.fillRect(cx - w / 2, y + rh * 0.08, w, rh * 0.78);
      ctx.restore();
    }
    row.forEach((cell, ci) => {
      const txt = String(cell);
      if (ci === 0) inkText(ctx, txt, X(ci), y + rh * 0.60, { size: cellSize, alpha: a });
      else inkText(ctx, txt, X(ci), y + rh * 0.60, { size: cellSize, alpha: a, color: hi ? GOLD_LIGHT : INK_WHITE });
    });
    const rowInk = Math.max(...row.map((cell) => inkBottom(cell, y + rh * 0.60, cellSize)));
    rule(ctx, cx, rowInk + 18, w * 0.96, 0.25 * a);
  });
}

/* ---- the map: a real Sentinel-2 raster, projected, never a drawn line ---- */
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const invMerc = (y) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);

function drawRasterMap(ctx, el, t, env) {
  const d = el.data || {};
  const im = d.imagery || {};
  const get = env && env.getImage;
  const img = get ? get(`/project/${im.file}`) : null;
  if (!img || !img.complete || !img.naturalWidth) return false;
  const b = im.bounds;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const W0 = merc(b.north), S0 = merc(b.south);
  const px = (lon) => ((lon - b.west) / (b.east - b.west)) * iw;
  const py = (lat) => ((W0 - merc(lat)) / (W0 - S0)) * ih;

  /* the chart is full-bleed: the raster covers 1920x1080 and the names sit on
   * top of it. No panel, no border, no strip of black around the map. */
  const base = { cx: 960, cy: 540, w: 1920, h: 1080, radius: 0, pad: (d.panel && d.panel.pad) ?? 1.35 };
  const marks = d.markers || [];
  const cam = d.camera || {};

  /* the frame is solved before anything is drawn: the window has to hold every
   * place the element names, and the panel takes the window's own aspect. A
   * wide panel on a square window is what leaves a strip of map in a black
   * rectangle, so the panel is sized to the map instead. */
  const pad = base.pad ?? 1.35;
  let cLon, cLat, winLon, winMerc;
  if (cam.from) {
    cLon = cam.from.lon; cLat = cam.from.lat;
    const sc = cam.from.scale;
    winLon = base.w / sc; winMerc = (base.h / (sc * 57.2958));
  } else if (marks.length) {
    const lats = marks.map((m) => m.lat), lons = marks.map((m) => m.lon);
    const lo = Math.min(...lats), hi = Math.max(...lats);
    cLat = (lo + hi) / 2;
    cLon = (Math.min(...lons) + Math.max(...lons)) / 2;
    winLon = Math.max(0.02, Math.max(...lons) - Math.min(...lons)) * pad;
    winMerc = Math.max(1e-4, merc(hi) - merc(lo)) * pad;
  } else {
    cLon = (b.west + b.east) / 2; cLat = (b.north + b.south) / 2;
    winLon = b.east - b.west; winMerc = W0 - S0;
  }
  // a map that names two places a degree apart must still read as a map, not as
  // a column: below the panel's minimum aspect the window widens along the
  // longitude (more coast on both sides), never along the latitude, so nothing
  // that was in frame falls out of it.
  /* the window takes the frame's own 16:9 shape and is widened on whichever
   * axis needs it: a window that does not match the frame leaves a band of
   * plate where the map should be, which is the black frame around the chart. */
  const FRAME_ASPECT = base.w / base.h;
  const aspect = winLon / (winMerc * 57.2958);
  if (aspect < FRAME_ASPECT) winLon = winMerc * 57.2958 * FRAME_ASPECT;
  else winMerc = winLon / (57.2958 * FRAME_ASPECT);
  const P = { cx: base.cx, cy: base.cy, w: base.w, h: base.h, radius: 0 };
  /* framing from the story, not from a hand-typed scale: the window is fitted
   * to everything the element names, so the route and its names are inside the
   * frame instead of running off the edge of it */
  if (cam.auto !== false) {
    const pts = (d.route && d.route.length > 1 ? d.route : marks.map((m) => [m.lon, m.lat]));
    if (pts.length > 1) {
      const lons2 = pts.map((q) => q[0]), lats2 = pts.map((q) => q[1]);
      const cLon2 = (Math.min(...lons2) + Math.max(...lons2)) / 2;
      const cLat2 = (Math.min(...lats2) + Math.max(...lats2)) / 2;
      const kk = Math.cos((cLat2 * Math.PI) / 180);
      const spanLon = Math.max(1e-3, (Math.max(...lons2) - Math.min(...lons2)) * kk);
      const spanMer = Math.max(1e-4, merc(Math.max(...lats2)) - merc(Math.min(...lats2)));
      const fill = cam.fill ?? 0.78;
      const fit = Math.min((fill * P.w) / spanLon, (fill * P.h) / (spanMer * 57.2958));
      /* the story sits on the coast, so a window fitted to the names puts half
       * the frame in open sea. The camera is biased onto the land: the sea is a
       * margin on the right, not half the picture. */
      const bias = cam.bias || {};
      cLon = cLon2 + (bias.lon ?? 0); cLat = cLat2 + (bias.lat ?? 0); winLon = P.w / fit;
    }
  }
  const fitScale = P.w / Math.max(1e-6, winLon);
  /* how far the raster can be stretched before it is a smear: the image holds
   * iw pixels across its east-west span, so any scale beyond that is
   * interpolation with nothing behind it. The camera is capped there, which
   * turns a point zoom into a wider shot instead of a blur. */
  const native = iw / Math.max(1e-6, b.east - b.west);
  const SCALE_CAP = native * 1.35;
  const from = { lon: cLon, lat: cLat, scale: Math.min(fitScale, SCALE_CAP) };
  const to = cam.to
    ? { lon: cam.to.lon ?? cLon, lat: cam.to.lat ?? cLat, scale: Math.min(cam.to.scale ?? fitScale * 1.08, SCALE_CAP) }
    : { lon: cLon, lat: cLat, scale: Math.min(fitScale * 1.08, SCALE_CAP) };
  const D = Math.max(0.001, el.out - el.in);
  const p = Math.max(0, Math.min(1, (t - el.in) / D));
  const e = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  /* the camera moves for the whole life of the map, at a constant rate: the
   * tween used to be clamped to the middle 70% of the element with a smoothstep
   * on top, which froze every raster map for its first and last ~15%. Measured
   * on the film: 392 repeated frames inside element windows, 122 of them in one
   * map window (b12), all at the start. A camera that starts moving on frame one
   * cannot produce a repeated frame. */
  const cp = Math.max(0, Math.min(1, p));
  let clon = from.lon + (to.lon - from.lon) * cp;
  let clat = from.lat + (to.lat - from.lat) * cp;
  /* the camera never opens a window wider than the picture: below this scale
   * the raster would have to be stretched or the panel filled, and both show as
   * a seam down the frame. The camera is pulled back in instead. */
  const mN = merc(b.north), mS = merc(b.south);
  const sMin = Math.max(P.w / Math.max(1e-6, b.east - b.west), (P.h / Math.max(1e-6, mN - mS)) * (Math.PI / 180));
  const scale = Math.max(from.scale + (to.scale - from.scale) * cp, sMin);   // screen px per degree of longitude
  const kRad = (scale * 180) / Math.PI;                          // screen px per radian
  /* the camera stops at the edge of the picture instead of running past it: the
   * window is shifted until it sits inside the raster, so a pan cannot open a
   * band of bare plate along an edge. A window wider than the raster is centred
   * and the remainder is filled from the picture's own edge, not with a colour. */
  const halfW = P.w / 2 / scale, halfH = P.h / 2 / kRad;
  const loLon = b.west + halfW, hiLon = b.east - halfW;
  clon = loLon <= hiLon ? Math.min(Math.max(clon, loLon), hiLon) : (b.west + b.east) / 2;
  const mLo = merc(b.south) + halfH, mHi = merc(b.north) - halfH;
  const mc = merc(clat);
  clat = invMerc(mLo <= mHi ? Math.min(Math.max(mc, mLo), mHi) : (mLo + mHi) / 2);

  const halfLon = P.w / 2 / scale;
  const mTop = merc(clat) + P.h / 2 / kRad, mBot = merc(clat) - P.h / 2 / kRad;
  const lonL = clon - halfLon, lonR = clon + halfLon;
  const sx0 = Math.max(0, px(lonL)), sx1 = Math.min(iw, px(lonR));
  const sy0 = Math.max(0, py(invMerc(mTop))), sy1 = Math.min(ih, py(invMerc(mBot)));
  const fade = Math.max(0, Math.min(1, (t - el.in) / 0.4, (el.out - t) / 0.4));
  if (fade <= 0.01) return true;

  ctx.save();
  ctx.beginPath();
  const r = P.radius ?? 28;
  const x0 = P.cx - P.w / 2, y0 = P.cy - P.h / 2;
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x0 + P.w, y0, x0 + P.w, y0 + P.h, r);
  ctx.arcTo(x0 + P.w, y0 + P.h, x0, y0 + P.h, r);
  ctx.arcTo(x0, y0 + P.h, x0, y0, r);
  ctx.arcTo(x0, y0, x0 + P.w, y0, r);
  ctx.closePath();
  ctx.globalAlpha *= fade;
  ctx.save();
  ctx.clip();
  // the raster, cropped to what the camera sees, drawn into the panel
  /* the window in raster pixels, before any clamping, and the two scales that
   * map a raster pixel onto the panel. The old code took the clamped source
   * rect and the unclamped destination rect, so as soon as the camera window
   * ran past the raster's edge the picture slid under the projection: the
   * markers and the names drifted off the coast. Both rects now come from the
   * same window, and what falls outside the picture is filled with the sea. */
  const wx0 = px(lonL), wx1 = px(lonR);
  const wy0 = py(invMerc(mTop)), wy1 = py(invMerc(mBot));
  const kx = P.w / Math.max(1e-6, wx1 - wx0);
  const ky = P.h / Math.max(1e-6, wy1 - wy0);
  const cs0 = Math.max(0, wx0), cs1 = Math.min(iw, wx1);
  const cy0 = Math.max(0, wy0), cy1 = Math.min(ih, wy1);
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#0b1c2b";
  ctx.fillRect(x0, y0, P.w, P.h);
  /* the second chart style. The sepia look is the raster's own colour, so a
   * style cannot come from the vector layer underneath it: the raster itself is
   * graded cold and dark, then a lattice is laid on the same projection. The
   * gold route, markers and names are drawn after this and stay gold. */
  const mapStyle = d.style || el.style || "satellite";
  const contour = mapStyle === "contour";
  const relief = mapStyle === "relief";
  const amber = mapStyle === "amber";
  if (contour) ctx.filter = "grayscale(1) brightness(0.62) contrast(1.22)";
  else if (relief) ctx.filter = "grayscale(1) brightness(0.78) contrast(1.65)";
  else if (amber) ctx.filter = "grayscale(1) sepia(0.85) saturate(1.5) brightness(0.72) contrast(1.15)";
  if (cs1 > cs0 + 1 && cy1 > cy0 + 1) {
    const dxr = x0 + (cs0 - wx0) * kx, dyr = y0 + (cy0 - wy0) * ky;
    const dwr = (cs1 - cs0) * kx, dhr = (cy1 - cy0) * ky;
    ctx.drawImage(img, cs0, cy0, cs1 - cs0, cy1 - cy0, dxr, dyr, dwr, dhr);
    /* whatever is left of the panel is painted with the picture's own edge
     * stretched, so a window wider than the raster ends in water that matches
     * the water beside it instead of a band of a different colour */
    const edge = (sx, sy, sw, sh, dx, dy, dw, dh) => {
      if (dw > 0.5 && dh > 0.5) ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    };
    if (dxr > x0) edge(cs0, cy0, 1, cy1 - cy0, x0, dyr, dxr - x0, dhr);
    if (dxr + dwr < x0 + P.w) edge(cs1 - 1, cy0, 1, cy1 - cy0, dxr + dwr, dyr, x0 + P.w - (dxr + dwr), dhr);
    if (dyr > y0) edge(cs0, cy0, cs1 - cs0, 1, dxr, y0, dwr, dyr - y0);
    if (dyr + dhr < y0 + P.h) edge(cs0, cy1 - 1, cs1 - cs0, 1, dxr, dyr + dhr, dwr, y0 + P.h - (dyr + dhr));
  }
  if (relief) {
    /* relief: a cold cast over the hillshade, no lattice — the shape reads from
       the light, which is what a survey relief sheet does */
    ctx.filter = "none";
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.fillStyle = "#123247";
    ctx.fillRect(x0, y0, P.w, P.h);
    ctx.restore();
  }
  if (amber) {
    ctx.filter = "none";
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#3a2a12";
    ctx.fillRect(x0, y0, P.w, P.h);
    ctx.restore();
  }
  if (contour) {
    ctx.filter = "none";
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = "#0b2740";
    ctx.fillRect(x0, y0, P.w, P.h);
    ctx.restore();
    /* the lattice: one line every 2 degrees of longitude and latitude, drawn
       through the same projection as the coast so it moves with the camera */
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = "rgba(168,214,238,0.85)";
    ctx.lineWidth = 1;
    const toX = (lon) => x0 + (px(lon) - wx0) * kx;
    const toY = (lat) => y0 + (py(lat) - wy0) * ky;
    for (let lon = Math.floor(lonL / 2) * 2; lon <= lonR; lon += 2) {
      const gx = toX(lon);
      if (gx < x0 - 1 || gx > x0 + P.w + 1) continue;
      ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + P.h); ctx.stroke();
    }
    for (let lat = Math.floor(b.south / 2) * 2; lat <= b.north; lat += 2) {
      const gy = toY(lat);
      if (gy < y0 - 1 || gy > y0 + P.h + 1) continue;
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + P.w, gy); ctx.stroke();
    }
    ctx.restore();
  }
  // the sea/land read: a soft scrim so the gold type sits on quiet ground
  const g = ctx.createRadialGradient(P.cx, P.cy, Math.min(P.w, P.h) * 0.25, P.cx, P.cy, Math.max(P.w, P.h) * 0.62);
  g.addColorStop(0, "rgba(4,10,17,0.06)");
  g.addColorStop(1, "rgba(4,10,17,0.38)");
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, P.w, P.h);
  ctx.restore();

  const at = (lon, lat) => [P.cx + (lon - clon) * scale, P.cy - (merc(lat) - merc(clat)) * kRad];

  /* the voyage draws itself over the ground: a gold line that grows from its
   * first point to its last, with a lit head, so the map is a motion and not a
   * still with a finished line on it */
  /* A route may have to cross the title block: the owner's rule is that a map
     always shows a moving route between two named places, and that nothing is
     drawn over a title. Both hold when the route is cut where the block sits:
     the line runs above the block and below it, never through it. `routeGap`
     is the block's own [top, bottom] on the frame, so the two halves are the
     same route drawn twice with complementary clips, not two different lines. */
  const ROUTE_GAP = Array.isArray(d.routeGap) && d.routeGap.length >= 2 ? d.routeGap : null;
  if ((d.route || []).length > 1) {
    const pts = d.route.map(([lo, la]) => at(lo, la));
    const prog = Math.max(0, Math.min(1, (p - 0.12) / 0.62));
    let total = 0;
    const seg = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l; }
    const head = total * prog;
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.strokeStyle = "rgba(240,212,122,0.98)";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(232,198,90,0.55)";
    ctx.shadowBlur = 16;
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        if (acc + seg[i - 1] <= head) { ctx.lineTo(pts[i][0], pts[i][1]); acc += seg[i - 1]; }
        else {
          const k = (head - acc) / Math.max(1e-6, seg[i - 1]);
          ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k,
                     pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k);
          break;
        }
      }
    };
    if (ROUTE_GAP) {
      /* the gap is the block's own rectangle [top, bottom, left, right]: only
       * what would be drawn inside the block is held back, so a route that
       * passes the block on its left keeps that part of the line. Four clips
       * tile the frame outside the block; together they are the whole route
       * minus the block. */
      const [gTop, gBot] = ROUTE_GAP;
      const gL = ROUTE_GAP.length > 3 ? ROUTE_GAP[2] : 0;
      const gR = ROUTE_GAP.length > 3 ? ROUTE_GAP[3] : 1920;
      const panes = [
        [0, 0, 1920, gTop],
        [0, gBot, 1920, 1080 - gBot],
        [0, gTop, gL, gBot - gTop],
        [gR, gTop, 1920 - gR, gBot - gTop],
      ];
      for (const [rx, ry, rw, rh] of panes) {
        if (rw < 2 || rh < 2) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        trace();
        ctx.stroke();
        ctx.restore();
      }
    } else {
      trace();
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const m of d.markers || []) {
    const [mx, my] = at(m.lon, m.lat);
    if (mx < x0 + 12 || mx > x0 + P.w - 12 || my < y0 + 12 || my > y0 + P.h - 12) continue;
    const a = Math.max(0, Math.min(1, (p - (m.at ?? 0.35)) / 0.1));
    if (a <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.strokeStyle = GOLD_LIGHT;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(mx, my, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = GOLD_LIGHT;
    ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill();
    if (m.label) {
      /* a name is clamped by its own measured width, not by a fixed margin: a
       * long name at the edge of the frame was being cut in half */
      ctx.save();
      ctx.font = `700 34px ${FONT}, serif`;
      const halfW = (ctx.measureText(String(m.label)).width || 60) / 2 + 34;
      ctx.restore();
      /* a name keeps clear of the frame edge and of the title band: at the top
       * the old margin let a 45px name print past the frame, and at the bottom
       * it could land inside a title. 150 at the top, 700 at the bottom. */
      const safeX = Math.max(halfW, P.w * 0.10);
      const lx = Math.max(x0 + safeX, Math.min(x0 + P.w - safeX, mx + (m.dx ?? -18)));
      const ly = Math.max(y0 + 150, Math.min(y0 + 700, my + (m.dy ?? -54)));
      /* a place name has to read on a phone: 25% larger than it was, and set
       * clear above its marker rather than on top of it */
      inkText(ctx, m.label, lx, ly, { size: 45, align: "center" });
    }
    ctx.restore();
  }
  ctx.restore();
  return true;
}

function drawMapType(ctx, el, t, env) {
  const d0 = el.data || {};
  /* a raster that is missing or has not decoded is not a reason to draw
   * nothing: the vector coastline is the floor, so the frame still carries the
   * place. The miss is reported once per element instead of silently. */
  if (d0.imagery && d0.imagery.file) {
    if (drawRasterMap(ctx, el, t, env)) return true;
    if (env && !env.__rasterMiss) env.__rasterMiss = new Set();
    if (env && !env.__rasterMiss.has(el.id)) {
      env.__rasterMiss.add(el.id);
      console.error(`[map] ${el.id}: raster ${d0.imagery.file} did not draw — vector coastline used`);
    }
  }
  const d = el.data || {};
  const drawMap = env && env.drawMap;
  if (!drawMap) return;
  drawMap(ctx, t - el.in, {
    duration: el.out - el.in,
    geo: env.mapGeo, coast: env.mapCoast,
    camera: d.camera || { from: { lon: -76, lat: 36.4, scale: 8 }, to: { lon: -75.6, lat: 35.9, scale: 10 } },
    /* the vector fallback draws the same route and must honour the same block
     * gap: without it the line ran straight through the title on b11, whose
     * ocean is outside the terrain raster and takes this path. */
    routeGap: d.routeGap,
    route: d.route || [],
    markers: d.markers || [],
    river: d.river || [],
    coastLow: env.mapCoast110, coastMid: env.mapCoast50,
    // a marker's own label is part of the contract: it goes on screen with the
    // pin, so it is fed to the map as a label at the same coordinates
    labels: d.labels || (d.markers || []).filter((m) => m.label)
      .map((m) => ({ lon: m.lon, lat: m.lat, text: m.label, at: m.at != null ? m.at : 0.35, dx: m.dx != null ? m.dx : -18, dy: m.dy != null ? m.dy : -34 })),
    panel: d.panel || env.mapPanel,
  });
}

function drawIllustration(ctx, el, t, p, env) {
  const d = el.data;
  const pos = d.pos || {};
  const cx = pos.x ?? 960, cy = pos.y ?? 520;
  const w = d.width ?? 900, h = d.height ?? 560;
  /* viewBox is written either as [w,h] — the engine's own form — or in SVG's
   * four-number form [minX,minY,w,h]. Reading the four-number form as [w,h]
   * divided by zero and turned every coordinate into NaN, which reached the
   * canvas as "non-finite value" and failed two whole blocks three times each
   * with no clue which element did it. Both forms scale now. */
  const vbRaw = d.viewBox || [1000, 600];
  const vb4 = vbRaw.length === 4 ? vbRaw : null;
  const vb = vb4 ? [vb4[2], vb4[3]] : vbRaw;
  if (!(vb[0] > 0) || !(vb[1] > 0)) throw new Error(`illustration viewBox has no size: ${JSON.stringify(vbRaw)}`);
  const sx = w / vb[0], sy = h / vb[1];
  const s = Math.min(sx, sy);
  const ox = cx - (vb[0] * s) / 2 - (vb4 ? vb4[0] * s : 0);
  const oy = cy - (vb[1] * s) / 2 - (vb4 ? vb4[1] * s : 0);
  const T = (x, y) => [ox + x * s, oy + y * s];
  const shapes = d.shapes || [];
  let capTop = null;   // where the caption band starts, once the drawing is placed
  /* a scene draws the thing itself, before any word: the drawing is chosen by
   * what the element is about, and it builds over its first seconds */
  /* an archival still is the drawing: a period plate or a photograph, placed in
   * the element's box with a slow push so it is not a frozen slide. It carries
   * its source and its licence in its own data — a picture on screen with no
   * recorded origin is a picture we cannot use. */
  const loadImg = env && (env.getImage || env.get);
  if (d.file && loadImg) {
    const img = loadImg(`/project/${d.file}`);
    if (img && img.width) {
      /* a picture that explains takes the frame. A still in a window in the
       * middle of a plate reads as a badge, and a badge is not a shot. */
      const box = d.rect || { x: 0, y: 0, w: 1920, h: 1080 };
      const dur = Math.max(0.001, el.out - el.in);
      const k = Math.max(0, Math.min(1, (t - el.in) / dur));
      const zoom = 1 + 0.06 * k;
      const ar = img.width / img.height, bar = box.w / box.h;
      let dw = box.w, dh = box.h;
      if (ar > bar) dh = box.h; else dw = box.w;
      if (ar > bar) dw = box.h * ar; else dh = box.w / ar;
      dw *= zoom; dh *= zoom;
      const dx = box.x + (box.w - dw) / 2, dy = box.y + (box.h - dh) / 2;
      ctx.save();
      ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
      ctx.globalAlpha = Math.min(1, k * 4 + 0.15);
      ctx.drawImage(img, dx, dy, dw, dh);
      /* an engraving is high-contrast detail everywhere, and type set on it
       * disappears into the lines. The scrim is the plate's own gradient, laid
       * over the still so the words keep their ground. */
      ctx.globalAlpha = 1;
      /* the whole plate sits down a little, so the still belongs to the film's
       * grade rather than sitting on top of it as a bright rectangle */
      ctx.fillStyle = "rgba(4,9,15,0.30)";
      ctx.fillRect(box.x, box.y, box.w, box.h);
      const sc = ctx.createLinearGradient(0, box.y + box.h * 0.42, 0, box.y + box.h);
      sc.addColorStop(0, "rgba(4,9,15,0)");
      sc.addColorStop(0.5, "rgba(4,9,15,0.62)");
      sc.addColorStop(1, "rgba(4,9,15,0.94)");
      ctx.fillStyle = sc;
      ctx.fillRect(box.x, box.y + box.h * 0.42, box.w, box.h * 0.58);
      /* A period plate can carry a name in another alphabet, and a name the
       * viewer cannot read is a word on screen with nobody to explain it. When
       * the element names its place, the place is written on the plate in the
       * film's own language, in the title layer's gold, low on the frame where
       * the scrim is darkest — the same voice as every other word the film
       * draws. The caption is a string like any other: the gate holds it to the
       * script line or to the words the block actually speaks. */
      if (d.caption) {
        const a = clamp01((t - el.in) / 0.6);
        const size = Math.round(Math.min(box.h * 0.052, box.w * 0.045));
        const cy2 = box.y + box.h * 0.86;
        const wCap = Math.min(box.w * 0.5, String(d.caption).length * size * 0.62);
        rule(ctx, box.x + box.w / 2, cy2 - size * 1.45, wCap, a);
        goldText(ctx, d.caption, box.x + box.w / 2, cy2, { size, alpha: a });
      }
      ctx.restore();
      return;
    }
  }
  const scene = d.scene && SCENES[d.scene];
  if (scene) {
    const dur = Math.max(0.001, el.out - el.in);
    const prog = Math.max(0, Math.min(1, (t - el.in) / (dur * 0.55)));
    /* the scene owns the middle of the frame; the words go under it, so the
     * drawing is never sat on by its own caption */
    /* the drawing takes the frame: the box is 92% of the element and each scene
     * is scaled so its own ink spans most of that box, which puts every
     * illustration at 40% of the frame height or more. A drawing that needs the
     * viewer to lean in has failed, and a drawing that sits in a badge in the
     * middle of the frame has failed twice. */
    const sScene = s * 0.92;
    const oxS = cx - (vb[0] * sScene) / 2;
    const oyS = oy - h * 0.20;
    const TS = (x, y) => [oxS + x * sScene, oyS + y * sScene];
    const fit = SCENE_FIT[d.scene] || 1;
    const [fpx, fpy] = TS(500, 560);        // the shared ground line
    ctx.save();
    ctx.globalAlpha *= clamp01((t - el.in) / 0.25);
    ctx.translate(fpx, fpy); ctx.scale(fit, fit); ctx.translate(-fpx, -fpy);
    scene(ctx, TS, prog);
    ctx.restore();
    capTop = oyS + vb[1] * sScene + 18;
  }
  const per = 1 / Math.max(1, shapes.length);
  // a rule above a word is placed from the word's own ink, never from a typed
  // coordinate: the glyph height changes with the font size, so any fixed y
  // ends up drawn through the letters
  const textShapes = shapes.filter((x) => x.kind === "text");
  const drawShapes = d.scene ? [] : shapes;
  let capIndex = 0;
  /* a shape that would sit on top of a word is not drawn: a box through the
   * letters is the same defect as a rule through them */
  const textBoxes = textShapes.map((tx) => {
    const size = (tx.size || 56) * (d.textScale || 1.9);
    const halfW = ((tx.text || "").length * size * 0.30);
    return { x0: tx.x - halfW, x1: tx.x + halfW, y0: tx.y - size * 0.95, y1: tx.y + size * 0.30 };
  });
  const crossesText = (bx) => textBoxes.some((t) => bx.x0 < t.x1 && bx.x1 > t.x0 && bx.y0 < t.y1 && bx.y1 > t.y0);
  const textScale = d.textScale || 1.9;
  const ruleYFor = (i) => {
    const tx = textShapes[i];
    if (!tx) return null;
    const fontV = (tx.size || 56) * textScale;      // in viewBox units
    return tx.y - (1.62 * fontV);
  };
  let lineNo = -1;
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  shapes.forEach((sh, i) => {
    const a = clamp01(((t - el.in) / 0.7 - i * per * 0.6) / 0.4);
    if (a <= 0) return;
    ctx.globalAlpha *= 1;
    ctx.strokeStyle = sh.color || GOLD_LIGHT;
    ctx.fillStyle = sh.fill || "transparent";
    ctx.lineWidth = (sh.width || 3) * (d.lineScale || 1.7);
    if (sh.kind === "rect") {
      if (crossesText({ x0: sh.x, x1: sh.x + sh.w, y0: sh.y, y1: sh.y + sh.h })) return;
      const [x, y] = T(sh.x, sh.y);
      ctx.globalAlpha *= a;
      ctx.beginPath(); ctx.rect(x, y, sh.w * s, sh.h * s); sh.fill ? ctx.fill() : ctx.stroke();
    } else if (sh.kind === "circle") {
      if (crossesText({ x0: sh.x - sh.r, x1: sh.x + sh.r, y0: sh.y - sh.r, y1: sh.y + sh.r })) return;
      const [x, y] = T(sh.x, sh.y);
      ctx.globalAlpha *= a;
      ctx.beginPath(); ctx.arc(x, y, sh.r * s, 0, Math.PI * 2); sh.fill ? ctx.fill() : ctx.stroke();
    } else if (sh.kind === "line") {
      // a decorative rule that can touch a letter is not worth keeping: when the
      // illustration carries words, the words stand alone
      if (textShapes.length) return;
      lineNo++;
      const ry = ruleYFor(lineNo);
      const yv = ry == null ? sh.y1 : ry;
      const [x1, y1] = T(sh.x1, yv), [x2, y2] = T(sh.x2, yv);
      ctx.globalAlpha *= a;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a); ctx.stroke();
    } else if (sh.kind === "arrow") {
      if (crossesText({ x0: Math.min(sh.x1, sh.x2), x1: Math.max(sh.x1, sh.x2), y0: Math.min(sh.y1, sh.y2), y1: Math.max(sh.y1, sh.y2) })) return;
      const [x1, y1] = T(sh.x1, sh.y1), [x2, y2] = T(sh.x2, sh.y2);
      ctx.globalAlpha *= a;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const ang = Math.atan2(y2 - y1, x2 - x1), L = 16;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - L * Math.cos(ang - 0.4), y2 - L * Math.sin(ang - 0.4));
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - L * Math.cos(ang + 0.4), y2 - L * Math.sin(ang + 0.4));
      ctx.stroke();
    } else if (sh.kind === "poly") {
      ctx.globalAlpha *= a;
      ctx.beginPath();
      (sh.points || []).forEach(([px, py], k) => { const [x, y] = T(px, py); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      if (sh.close !== false) ctx.closePath();
      sh.fill ? ctx.fill() : ctx.stroke();
    } else if (sh.kind === "path") {
      ctx.globalAlpha *= a;
      const pts = sh.points || [];
      if (pts.length > 1) {
        ctx.beginPath();
        pts.forEach(([px, py], k) => { const [x, y] = T(px, py); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.stroke();
      }
    } else if (sh.kind === "text") {
      const [x, yBase] = T(sh.x, sh.y);
      const y = d.scene ? ((capTop ?? cy + h * 0.30) + (capIndex++) * h * 0.15) : yBase;
      inkText(ctx, sh.text, x, y, { size: (sh.size || 56) * s * (d.textScale || 1.9), align: sh.align || "center", color: sh.color || INK_WHITE, alpha: a });
    }
  });
  if (d.caption) goldText(ctx, d.caption, cx, cy + h / 2 + 54, { size: 62, alpha: clamp01((t - el.in) / 0.5) });
  ctx.restore();
}

/* ---- the one entry point the engine calls ------------------------------- */
/* how much each scene is enlarged inside its own viewBox so its ink spans the
 * box. Measured against each drawing's own height, not guessed at the box. */
const SCENE_FIT = { post: 1.32, fence: 1.85, house: 2.2, ship: 1.1, oven: 2.05,
  fire: 2.3, grave: 1.7, barrel: 1.9, treeline: 1.75 };

export function drawElement(ctx, el, t, env = {}) {
  if (!el || !el.type || !CONTRACTS[el.type]) return false;
  if (t < el.in || t > el.out) return false;
  const a = fadeAt(el, t);
  if (a <= 0.01) return false;
  const p = clamp01((t - el.in) / Math.max(0.001, el.out - el.in));
  ctx.save();
  ctx.globalAlpha = a;
  /* an element moves for as long as it is on screen. It used to arrive and then
   * sit frozen for the back 70-90% of its life, which reads as a slide, not as
   * motion graphics. This is a slow push (1.2% over the whole life) plus a few
   * pixels of drift, seeded per element so two elements in a row never travel
   * the same way. It is small enough to leave the measured rect honest: at most
   * ~11 px at the frame edge, and every rect keeps a 30 px margin inside it. */
  const seedM = String(el.id || el.type).split("").reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const dirM = seedM % 2 ? 1 : -1;
  const kM = 1 + 0.012 * p;
  ctx.translate(960, 540); ctx.scale(kM, kM); ctx.translate(-960, -540);
  ctx.translate(dirM * 5 * (p - 0.5), -3 * p);
  try {
    if (el.type === "counter") drawCounter(ctx, el, t, p);
    else if (el.type === "comparison") drawComparison(ctx, el, t, p);
    else if (el.type === "timeline") drawTimeline(ctx, el, t, p);
    else if (el.type === "table") drawTable(ctx, el, t, p);
    else if (el.type === "map") drawMapType(ctx, el, t, env);
    else if (el.type === "illustration") drawIllustration(ctx, el, t, p, env);
  } catch (e) {
    /* a draw that throws must name the element it threw on: the page reports
     * "non-finite value" with no idea which of the 33 elements did it, and the
     * block just fails three times. */
    throw new Error(`element ${el.id || el.type} (${el.type}) at ${t.toFixed(3)}s: ${e.message} :: ${String(e.stack||"").split("\n").slice(1,4).join(" | ")}`);
  } finally {
    ctx.restore();
  }
  return true;
}

/* ---- the title's second witness -----------------------------------------
 * The alignment is a derived map of the recording: it carries 494 unverified
 * tokens, so a missing token is not evidence that a word was never spoken.
 * The block's script line is the independent witness. Comparison is by stem so
 * that a leading و/ب/ل/ف/ك, the definite article, a hamza form or a digit set
 * does not turn a spoken word into an absent one. */
export function scriptStem(word) {
  let w = String(word || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  for (const pre of ["\u0648\u0627\u0644", "\u0628\u0627\u0644", "\u0643\u0627\u0644", "\u0641\u0627\u0644", "\u0627\u0644", "\u0648", "\u0628", "\u0644", "\u0641", "\u0643"]) {
    if (w.length > 3 && w.startsWith(pre)) { w = w.slice(pre.length); break; }
  }
  return w;
}
/* Digits: the screen shows Latin digits (owner's design) while the script writes
 * Arabic-Indic ones. The comparison folds both forms to one before matching, so
 * the rule stays literal and the display stays Latin (owner, 1 Jan 2027 23:28). */
export function titleInScript(script, title) {
  const fold = (x) => String(x).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
                                     .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
  const words = fold(script || "").split(/[^\w\u0621-\u064A\u0660-\u0669]+/).filter(Boolean).map(scriptStem);
  const parts = fold(title || "").split(/\s+/).filter(Boolean).map(scriptStem);
  if (!words.length || !parts.length) return false;
  /* the title must be the script's own words, in the script's own order and with
   * its repetitions — a run of consecutive words, not a bag of words (owner,
   * 1 Jan 2027 23:47: a Set let a scrambled title through). */
  for (let i = 0; i + parts.length <= words.length; i++) {
    let ok = true;
    for (let j = 0; j < parts.length; j++) if (words[i + j] !== parts[j]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}
