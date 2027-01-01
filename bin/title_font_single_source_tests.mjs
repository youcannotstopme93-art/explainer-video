#!/usr/bin/env node
/* One font, one definition. The title face is locked to Noto Kufi Arabic Black
 * (owner, 1 Jan 2027) and engine/title_font.js is the only place that names it:
 * the page, the element layer and the governing spec all read from there. A
 * second definition anywhere in that path is a failure, not a style choice. */
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { TITLE_FONT } from "../engine/title_font.js";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };

/* 1 · the source */
ok("the title face is Noto Kufi Arabic", /^Noto Kufi/i.test(TITLE_FONT.family.replace(/X$/, "")) || TITLE_FONT.family === "NotoKufiX", TITLE_FONT.family);
ok("its weight is 900 (Black)", Number(TITLE_FONT.weight) === 900, String(TITLE_FONT.weight));
ok("its file is the one in the repo", TITLE_FONT.file === "/assets/fonts/noto-kufi-arabic.ttf", TITLE_FONT.file);
ok("the file exists on disk", fs.existsSync(path.join(root, TITLE_FONT.file.replace(/^\//, ""))), TITLE_FONT.file);
ok("the fallback is the same face, not another one", TITLE_FONT.fallback === TITLE_FONT.family, TITLE_FONT.fallback);

/* 2 · the element layer imports it instead of naming a font */
const els = read("engine/elements.js");
ok("elements.js imports TITLE_FONT", /import\s*\{[^}]*TITLE_FONT[^}]*\}\s*from\s*["']\.\/title_font\.js["']/.test(els));
ok("elements.js defines no font of its own", /export const FONT = TITLE_FONT\.family;/.test(els) && !/export const FONT = ["'][A-Za-z]/.test(els));

/* 3 · no other font family reaches a title rule */
const page = read("engine/block.html");
const titleRules = [...page.matchAll(/\.tt(?:\s*\.[a-z]+)?\{([^}]*)\}/g)].map((m) => m[1]);
const badTitleFont = titleRules.filter((r) => /font-family\s*:\s*(?!inherit|var\(--title-font)/i.test(r));
ok("every .tt rule takes its family from --title-font or inherits", badTitleFont.length === 0, badTitleFont.join(" | ").slice(0, 120));
ok("the page names no retired face", !new RegExp("lemo" + "nada", "i").test(page));

/* 4 · the governing spec agrees with the source */
const spec = JSON.parse(read("gov/title_spec-f79bbef7.json"));
ok("gov/title_spec names Noto Kufi Arabic", /Noto Kufi Arabic/i.test(spec.font.face || spec.font.display_name || ""), spec.font.face || spec.font.display_name);
ok("gov/title_spec keeps the registered family id the engine uses", spec.font.family === TITLE_FONT.family, `${spec.font.family} vs ${TITLE_FONT.family}`);
ok("gov/title_spec points at the repo file", spec.font.file === "/assets/fonts/noto-kufi-arabic.ttf", spec.font.file);
ok("gov/title_spec asks for weight 900 only", JSON.stringify(spec.font.weights) === "[900]", JSON.stringify(spec.font.weights));

/* 5 · the scanner itself refuses a second definition (the negative case) */
const scan = (text) => /font-family\s*:\s*(?!inherit|var\(--title-font)/i.test(text);
ok("a rule that names another family is caught", scan(".tt{font-family:SomeFaceX;font-size:90px}") === true);
ok("a rule that inherits is not flagged", scan(".tt .g{font-family:inherit;font-size:36px}") === false);


/* 6 · the retired face is gone from the repository, not marked, not kept.
 * The needle is built from two halves so this file does not match itself. */
{
  const needle = "lemo" + "nada";
  /* git grep reads the index, not the working tree file by file: the repo holds
   * 828 MB of media, and walking it took longer than the whole test run. */
  const g = spawnSync("git", ["grep", "-li", "-I", needle, "--", "."], { cwd: root, encoding: "utf8", timeout: 60000 });
  const hits = String(g.stdout || "").split("\n").filter((l) => l && !l.includes(".git/"));
  ok("git grep answered (an empty answer is the pass)", g.status === 0 || g.status === 1, String(g.status));
  ok("no file in the repository mentions the retired face", hits.length === 0, hits.slice(0, 5).join(", "));
  ok("its font file is not on disk", !fs.existsSync(path.join(root, "assets/fonts/" + needle + ".ttf")));
}

console.log(fail ? `\n${fail} test(s) failed` : `\nTITLE FONT SINGLE SOURCE PASS: ${pass}/${pass} — one face, one definition, and a second one fails`);
process.exit(fail ? 1 : 0);
