#!/usr/bin/env node
/* A gold word that is not part of the title's own text cannot be drawn inside the
 * line. The fix is NOT to delete the gold part and NOT to rewrite the title: the
 * gold moves to the word that already carries the meaning inside the text — the
 * year or number first, then a proper name, then the longest word. The text is
 * left exactly as it is, so nothing new is invented.
 *
 *   node bin/title_fix_gold_outside_text.mjs <episodeDir> [--write]
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] || ".");
const WRITE = process.argv.includes("--write");
const ep = JSON.parse(fs.readFileSync(path.join(dir, "episode.json"), "utf8"));
const STOP = new Set(["من", "على", "في", "اللي", "و", "بس", "ما", "زي", "كان", "دي", "ده", "هو", "هي", "مع", "عن", "ثم", "قد", "لا"]);
const norm = (s) => String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const fixed = [];
for (const b of ep.blocks || []) {
  for (const t of b.titles || []) {
    if (!t.gold || String(t.text || "").includes(t.gold)) continue;
    const words = String(t.text || "").split(/\s+/).filter(Boolean);
    const scored = words.map((w) => {
      const x = norm(w);
      let s = x.length;
      if (/^\d{1,4}$/.test(x)) s += 12;          /* a year or a number */
      if (/^ال/.test(x)) s += 3;                  /* a noun with the article */
      if (STOP.has(x)) s -= 20;                   /* never a particle */
      return { w, s };
    }).sort((a, z) => z.s - a.s);
    const gold = scored.length ? scored[0].w : t.gold;
    fixed.push({ block: b.id, text: t.text, from: t.gold, to: gold });
    if (WRITE) t.gold = gold;
  }
}
if (WRITE) fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify(ep, null, 1) + "\n");
console.log(JSON.stringify({ count: fixed.length, fixed }, null, 1));
