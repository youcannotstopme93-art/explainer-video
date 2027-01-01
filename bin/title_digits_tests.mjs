/* On-screen numbers are Latin. The renderer must not leave an Arabic-Indic digit
 * on a title, and it must not touch a Latin one. Positive and negative cases
 * both, because a normaliser that turns nothing into nothing also "passes". */
import { latinDigits, hasArabicDigits } from "../engine/digits.js";

let pass = 0, fail = 0;
const ok = (name, cond, got) => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${got === undefined ? "" : ` — got ${JSON.stringify(got)}`}`); }
};

ok("Arabic-Indic digits become Latin", latinDigits("سنة ١٥٨٨") === "سنة 1588", latinDigits("سنة ١٥٨٨"));
ok("Extended Arabic-Indic digits become Latin", latinDigits("۱۵۸۸") === "1588", latinDigits("۱۵۸۸"));
ok("Latin digits are left alone", latinDigits("سنة 1588") === "سنة 1588", latinDigits("سنة 1588"));
ok("Arabic decimal and thousands separators become Latin", latinDigits("١٬٢٣٤٫٥") === "1,234.5", latinDigits("١٬٢٣٤٫٥"));
ok("text with no digits is unchanged", latinDigits("وايت جرّب") === "وايت جرّب", latinDigits("وايت جرّب"));
ok("null and undefined give an empty string", latinDigits(null) === "" && latinDigits(undefined) === "");
ok("hasArabicDigits finds a hidden digit", hasArabicDigits("سنة ١٥٨٨") === true);
ok("hasArabicDigits does not fire on Latin text", hasArabicDigits("سنة 1588") === false);

/* negative case: the function must not be a no-op, and must not be a blanket
 * "strip every non-Latin character" either — the Arabic words must survive. */
ok("negative: the Arabic words survive the conversion",
  latinDigits("سنة ١٥٨٨ كانت حاسمة") === "سنة 1588 كانت حاسمة", latinDigits("سنة ١٥٨٨ كانت حاسمة"));

/* the renderer's own contract: block.html must call this at the title draw. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, "..", "engine", "block.html"), "utf8");
ok("block.html imports the one converter", /import \{ latinDigits \} from "\/engine\/digits\.js"/.test(html));
ok("block.html normalises the drawn title text", /text: latinDigits\(t\.text/.test(html));
/* Two normalisers exist and they are not the same thing: digits.js turns digits
 * for DRAWING, and title_rules.normTitle folds digits for MATCHING a title
 * against the script (it never returns text to the screen). The detector below
 * catches both spellings of a digit range — literal and \u-escaped — so the
 * list of files that convert is asserted, not assumed. */
const CONVERTS = /replace\(\s*\/\[[٠-٩۰-۹\\u0660-\\u0669\\u06F0-\\u06F9][^/]*\/[guy]*\s*,/;
ok("the converter detector fires on a literal converter (negative case)",
  CONVERTS.test('s.replace(/[٠-٩]/g, (c) => String(c))'));
ok("the converter detector fires on an escaped converter (negative case)",
  CONVERTS.test('s.replace(/[\\u0660-\\u0669]/g, (d) => String(d))'));
ok("the converter detector does not fire on a comparison",
  !CONVERTS.test('/سنة|عام|١٤|١٥/.test(String(d.label))'));
/* The exact set, asserted rather than assumed: a sixth file that starts folding
 * digits fails here and has to be argued for. digits.js draws; title_rules,
 * title_order and dwell_rule fold digits to match a title against the script;
 * elements.js formats a counter's number for drawing, and its output is Latin
 * (toLocaleString("en-US")). */
const CONVERTING_FILES = "digits.js,dwell_rule.js,elements.js,title_order.js,title_rules.js,title_useful.js";
ok("the files that normalise digits are exactly the known five", (() => {
  const dir = path.join(HERE, "..", "engine");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
  const hits = files.filter((f) => CONVERTS.test(fs.readFileSync(path.join(dir, f), "utf8"))).sort();
  if (hits.join(",") !== CONVERTING_FILES) console.log(`     converters found in: ${hits.join(", ")}`);
  return hits.join(",") === CONVERTING_FILES;
})());
ok("every element number is formatted Latin", /toLocaleString\("en-US"/.test(fs.readFileSync(path.join(HERE, "..", "engine", "elements.js"), "utf8")));
ok("the matching normaliser never draws: block.html draws through latinDigits only",
  /text: latinDigits\(t\.text/.test(html) && !/normTitle/.test(html));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
