/* Content completeness, read from the episode as built.
 *
 * A "unit" is one stretch of narration: the words under one title, or the words
 * of a stretch that carries no title. The script has no punctuation and no line
 * breaks (checked: 0 periods, 0 commas, 0 newlines per block), so a sentence
 * cannot be read off the text; the unit is what the narrator's own delivery is
 * divided into on screen, and every unit says whether it carries anything.
 *
 * For each unit: the script's words, the time from the word alignment, the
 * title on it, and every element drawn over its window.
 *
 * Usage: node bin/content_matrix.mjs /tmp/v6f
 */
import fs from "node:fs";

const DIR = process.argv[2] || "/tmp/v6f";
const ep = JSON.parse(fs.readFileSync(`${DIR}/episode.json`, "utf8"));
const al = JSON.parse(fs.readFileSync(`${DIR}/words_aligned_filled.json`, "utf8")).tokens
  .filter((t) => t.start != null && t.end != null);

const TYPES = ["title", "table", "timeline", "map", "counter", "comparison", "illustration"];
const units = [];

for (const b of ep.blocks) {
  const words = al.filter((t) => t.start >= b.audioStart - 0.01 && t.end <= b.audioStart + b.seconds + 0.01);
  const titles = (b.titles || []).slice().sort((x, y) => x.in - y.in);
  const els = (b.elements || []).map((el) => ({ type: el.type || el.svg || "svg", in: Number(el.in ?? 0), out: Number(el.out ?? b.seconds), id: el.id || "" }));
  const titleAt = (rel) => titles.find((t) => rel >= t.in - 0.001 && rel <= t.out + 0.001) || null;

  let cur = null;
  const flush = () => { if (cur) units.push(cur); cur = null; };
  for (const w of words) {
    const rel = w.start - b.audioStart;
    const t = titleAt(rel);
    const key = t ? `t:${t.in}:${t.out}` : "gap";
    if (!cur || cur.key !== key) {
      flush();
      cur = { key, block: b.id, start: rel, end: w.end - b.audioStart, words: [], title: t ? { text: t.text, gold: t.gold || "", in: t.in, out: t.out } : null };
    }
    cur.words.push(w.text);
    cur.end = w.end - b.audioStart;
  }
  flush();
}

for (const u of units) {
  const b = ep.blocks.find((x) => x.id === u.block);
  const onScreen = (b.elements || []).filter((el) => {
    const a = Number(el.in ?? 0), z = Number(el.out ?? b.seconds);
    return a < u.end && z > u.start;
  }).map((el) => ({ type: el.type || el.svg || "svg", id: el.id || "" }));
  u.seconds = +(u.end - u.start).toFixed(2);
  u.abs_start = +(b.audioStart + u.start).toFixed(2);
  u.abs_end = +(b.audioStart + u.end).toFixed(2);
  u.text = u.words.join(" ");
  u.elements = onScreen;
  u.types = [...new Set([...(u.title ? ["title"] : []), ...onScreen.map((e) => e.type)])];
  u.has_element = u.types.length > 0;
  delete u.words; delete u.key;
}

const byType = Object.fromEntries(TYPES.map((t) => [t, units.filter((u) => u.types.includes(t)).length]));
const presentInBlocks = Object.fromEntries(TYPES.map((t) => [t, (ep.blocks || []).flatMap((b) => (b.elements || []).map((e) => e.type || e.svg)).filter((x) => x === t).length + (t === "title" ? (ep.blocks || []).reduce((n, b) => n + (b.titles || []).length, 0) : 0)]));

const out = {
  definition: "وحدة = كلام تحت عنوان واحد، أو كلام بلا عنوان. السكريبت بلا نقاط ولا فواصل ولا أسطر (٠ فى كل بلوك)، فالجملة مش مقروءة من النص.",
  film_seconds: +Math.max(...ep.blocks.map((b) => b.audioStart + b.seconds)).toFixed(2),
  units: units.length,
  with_element: units.filter((u) => u.has_element).length,
  without_element: units.filter((u) => !u.has_element).length,
  seconds_without_element: +units.filter((u) => !u.has_element).reduce((n, u) => n + u.seconds, 0).toFixed(1),
  units_by_type: byType,
  elements_present_in_blocks: presentInBlocks,
  rows: units.map((u) => ({ block: u.block, from: u.abs_start, to: u.abs_end, seconds: u.seconds, text: u.text, title: u.title ? `${u.title.text}${u.title.gold ? " / " + u.title.gold : ""}` : "", element_types: u.types.join("+"), has_element: u.has_element })),
};
fs.mkdirSync(`${DIR}/../content`, { recursive: true });
fs.writeFileSync(`content/beat_map.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ units: out.units, with_element: out.with_element, without_element: out.without_element, seconds_without_element: out.seconds_without_element, units_by_type: byType, present: presentInBlocks }, null, 1));
