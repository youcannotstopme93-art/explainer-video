/* Permanent test for title word order.
 *
 * Owner, 2027-01-01: «الكلمة الذهبية لازم تظهر فى مكانها من الجملة، مش على
 * الشمال دايمًا». A title is one sentence: the part spoken first is drawn
 * first (rightmost in Arabic). The old page always drew the keyword first, so
 * "ارسموا صليب" came out as "صليب ارسموا".
 *
 * Fails before the fix (module missing, or the legacy order), passes after.
 * TITLE_ORDER_MODULE lets the suite run against the old builder to show the
 * failing state — never used by the build.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const MOD = process.env.TITLE_ORDER_MODULE || path.join(ROOT, "engine/title_order.js");
const { titleHTML } = await import(MOD);

/* the episode and its forced alignment live in the repo: a test that reads a
 * scratch directory from an earlier run fails on a clean machine for a reason
 * that has nothing to do with the code (owner, 2027-01-01) */
const PROJ = path.join(ROOT, "projects", "roanoke_v6");
const EP = JSON.parse(fs.readFileSync(path.join(PROJ, "episode.json"), "utf8"));
const TOK = JSON.parse(fs.readFileSync(path.join(PROJ, "words_aligned_forced_20261230.json"), "utf8")).tokens;
const blk = (id) => EP.blocks.find((b) => b.id === id);
const title = (id, i) => blk(id).titles[i];
const draw = (id, i) => titleHTML(title(id, i), TOK, { blockStart: blk(id).audioStart });

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}  ${detail}`); }
};

/* 1. b02: "ارسموا صليب" — the keyword is spoken second, so it is drawn second. */
{
  const t = title("b02", 0), r = draw("b02", 0);
  ok("b02 keyword spoken second is drawn second",
    r.ordered && r.html.indexOf("ارسموا") < r.html.indexOf("صليب"),
    `ordered=${r.ordered} why=${r.why} html=${r.html}`);
  ok("b02 keyword keeps the gold span", r.html.includes(`<span class="k">${t.text}</span>`), r.html);
  ok("b02 rest keeps the white span", r.html.includes(`<span class="w">${t.gold}</span>`), r.html);
  ok("b02 line is one run of text", (r.html.match(/<\/span>/g) || []).length === 2, r.html);
}

/* 2. b03: the keyword opens the sentence, so it is drawn first (rightmost). */
{
  const r = draw("b03", 0);
  ok("b03 keyword spoken first is drawn first",
    r.ordered && r.html.indexOf("<span class=\"k\"") === 0,
    `ordered=${r.ordered} why=${r.why} html=${r.html}`);
}

/* 3. Synthetic: rest spoken first, keyword second. */
{
  const words = [{ text: "لقى", start: 10 }, { text: "البيوت", start: 10.6 }];
  const r = titleHTML({ text: "البيوت", gold: "لقى", in: 9, out: 12 }, words, { blockStart: 0 });
  ok("synthetic rest-first", r.ordered && r.html.indexOf("لقى") < r.html.indexOf("البيوت"), r.html);
  const r2 = titleHTML({ text: "لقى", gold: "البيوت", in: 9, out: 12 }, words, { blockStart: 0 });
  ok("synthetic keyword-first", r2.ordered && r2.html.indexOf("لقى") < r2.html.indexOf("البيوت"), r2.html);
}

/* 4. A part with no timing is reported, not silently ordered. */
{
  const r = titleHTML({ text: "صليب", gold: "كلمة غير منطوقة", in: 5.04, out: 7.68 }, TOK, { blockStart: 30 });
  ok("unplaced part is flagged unverified", r.ordered === false && /not found/.test(r.why), `why=${r.why}`);
  ok("unverified keeps the data order", r.html.indexOf("صليب") < r.html.indexOf("كلمة"), r.html);
}

/* 5. Matching survives diacritics and alef/ya forms. */
{
  const words = [{ text: "أَرْسَمُوا", start: 5 }, { text: "صَلِيب", start: 5.5 }];
  const r = titleHTML({ text: "صليب", gold: "ارسموا", in: 4, out: 7 }, words, { blockStart: 0 });
  ok("normalisation matches diacritics", r.ordered && r.html.indexOf("ارسموا") < r.html.indexOf("صليب"), r.html);
}


/* 7. The script decides; a timing that disagrees is recorded, not applied. */
{
  const script = "الراجل ارسموا صليب على الباب";
  const words = [{ text: "صليب", start: 20.0 }, { text: "ارسموا", start: 21.0 }];
  const r = titleHTML({ text: "ارسموا", gold: "صليب", in: 20, out: 23 }, words, { blockStart: 0, blockSeconds: 30, script });
  ok("script order wins over a disagreeing timing",
    r.ordered && r.html.indexOf("ارسموا") < r.html.indexOf("صليب"), r.html);
  ok("disagreement is recorded", !!r.conflict && r.conflict.timing === "rest", JSON.stringify(r.conflict));
}

/* 6. The page must not rebuild the line from the two fields itself. */
{
  const page = fs.readFileSync(path.join(ROOT, "engine/block.html"), "utf8");
  ok("block.html draws titles through titleHTML", page.includes("titleHTML(t,TWORDS"), "no titleHTML call");
  ok("block.html no longer hardcodes keyword-first",
    !page.includes("`<span class=\"k\">${t.text}</span>`"), "old builder still present");
  ok("block.html loads the word timings", page.includes("words_aligned_forced"), "no timings loaded");
}

console.log(`\ntitle order: ${pass} pass, ${fail} fail  (module: ${path.relative(ROOT, MOD)})`);
process.exit(fail ? 1 : 0);
