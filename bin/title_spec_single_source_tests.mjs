#!/usr/bin/env node
/* title_spec_single_source_tests — one size, one face, and no second copy in CSS.
 *
 *   node bin/title_spec_single_source_tests.mjs
 *
 * The owner's approved title: Noto Kufi Arabic Black 900, drawn at the size that
 * measures 105 px of ink (window 93-112), white text with one gold word, and the
 * gold rule from engine/gold_rule.js. The value lives in engine/title_font.js;
 * gov/title_spec states the same number; no stylesheet may carry its own.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TITLE_FONT } from "../engine/title_font.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const rec = (n, pass, d) => { results.push(pass); console.log(`${pass ? "PASS" : "FAIL"}  ${n} — ${d}`); };

const spec = JSON.parse(fs.readFileSync(path.join(ROOT, "gov", "title_spec-f79bbef7.json"), "utf8"));
const html = fs.readFileSync(path.join(ROOT, "engine", "block.html"), "utf8");

rec("the spec's size is the drawn size", Number(spec.size.value) === TITLE_FONT.size,
  `spec ${spec.size.value} vs engine ${TITLE_FONT.size}`);
rec("the spec's approved ink is 105 px in the 93-112 window",
  Number(spec.size.ink_px) === 105 && JSON.stringify(spec.size.ink_window) === JSON.stringify([93, 112]),
  `ink ${spec.size.ink_px} window ${JSON.stringify(spec.size.ink_window)}`);
rec("the spec's face is the one the engine draws",
  spec.font.family.replace(/\s+/g, "") === TITLE_FONT.family && spec.font.weights.includes(TITLE_FONT.weight) && spec.font.file === TITLE_FONT.file,
  `${spec.font.family} ${JSON.stringify(spec.font.weights)} ${spec.font.file}`);

/* no stylesheet may set the title's type size: a second number is a second truth */
const cssSize = [...html.matchAll(/\.tt(?:\.num)?\{([^}]*)\}/g)].map((m) => m[1]).filter((x) => /font-size\s*:/.test(x));
rec("no .tt rule sets a font-size", cssSize.length === 0, cssSize.length ? cssSize.join(" | ") : "none");

/* a second, unapproved face in the same file must be refused */
const faces = [...html.matchAll(/@font-face\{font-family:([A-Za-z0-9_]+)/g)].map((m) => m[1]);
const titleFaceDecls = [...html.matchAll(/font-family:([^;"'}]+)/g)].map((m) => m[1].trim())
  .filter((f) => !f.startsWith("var(") && !f.startsWith("inherit") && /Kufi|Noto/i.test(f));
rec("the only title face named is the approved one", titleFaceDecls.every((f) => f.replace(/\s+/g, "") === TITLE_FONT.family),
  titleFaceDecls.join(" | ") || "(none named directly)");
const injected = /@font-face\{font-family:\$\{TITLE_FONT\.family\};src:url\(\$\{JSON\.stringify\(TITLE_FONT\.file\)\}\)/.test(html);
rec("the title face is registered from engine/title_font.js, file and all", injected,
  injected ? "the injected @font-face reads TITLE_FONT.family and TITLE_FONT.file" : "no injection found");

/* the negative: a planted second size in the stylesheet is caught by the same check */
const planted = html.replace(".tt{", ".tt{font-size:196px;");
const plantedHits = [...planted.matchAll(/\.tt(?:\.num)?\{([^}]*)\}/g)].map((m) => m[1]).filter((x) => /font-size\s*:/.test(x));
rec("a planted second font-size is refused", plantedHits.length === 1, `${plantedHits.length} hit(s): ${plantedHits.join(" | ")}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
