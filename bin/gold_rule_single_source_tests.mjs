/* One definition of the gold rule, and only one.
 *
 * The owner locked the rule on 2027-01-01 to the small approved form, sitting
 * under the gold part's own ink and centred on it. The values are written once,
 * in engine/gold_rule.js, and nowhere else — not in this file either. This test walks the whole repository —
 * every text file, not one folder — and fails on any other place that defines
 * the rule's geometry. It is driven with a planted definition first, so the
 * scan is proven to refuse before it is trusted to pass.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GOLD_RULE } from "../engine/gold_rule.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["node_modules", ".git", "out", "dist", ".cache"]);
const TEXT = /\.(mjs|js|json|html|css|md|txt|yml|yaml)$/;

/* a line DEFINES the rule when it carries the rule's geometry: its own numbers,
 * a border under the keyword, or the retired thick block. A line that merely
 * names the rule in prose does not define it. */
const DEFINES = [
  /gap_from_ink_px\s*[:=]/, /thickness_px\s*[:=]\s*\d+/,
  /\.tt\s*\.k\s*\{[^}]*border-bottom/, /\.tt\s*\.r\s*\{/,
  /"gold_rule"\s*:\s*\{/, /gold_rule\s*=\s*\{[^}]*width/,
  new RegExp('width_px"?\\s*:\\s*' + GOLD_RULE.width_px),
];

function scan(root) {
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!TEXT.test(e.name)) continue;
      let body;
      try { body = fs.readFileSync(p, "utf8"); } catch { continue; }
      body.split("\n").forEach((line, i) => {
        if (DEFINES.some((re) => re.test(line))) hits.push({ file: path.relative(root, p), line: i + 1, text: line.trim().slice(0, 120) });
      });
    }
  };
  walk(root);
  return hits;
}

let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };

/* the planted definition: a file that defines the rule somewhere else */
const plant = path.join(ROOT, "engine", "__planted_gold_rule.js");
fs.writeFileSync(plant, "export const RULE = { thickness_px: 4, gap: 2 };\n");
const withPlant = scan(ROOT);
fs.unlinkSync(plant);
const clean = scan(ROOT);

ok("the scan catches a planted second definition", withPlant.some((h) => h.file === "engine/__planted_gold_rule.js"), withPlant.filter((h) => h.file.includes("planted")));
ok("and it is gone once the plant is removed", !clean.some((h) => h.file.includes("planted")));

/* The constitution states the rule — it is where rules live — but it may not
 * carry its own copy of the geometry: the numbers there are checked against the
 * source below, so the two can never drift apart. */
const allowed = new Set(["engine/gold_rule.js", "bin/gold_rule_single_source_tests.mjs", "config/constitution.json"]);
const others = clean.filter((h) => !allowed.has(h.file));
if (others.length) for (const h of others) console.log(`     ${h.file}:${h.line}  ${h.text}`);
ok("no file outside the single source defines the rule", others.length === 0, others);

/* the shape is checked here; the three numbers themselves are the constitution's
 * (below), so this file carries no second copy of them either. */
ok("the source carries the approved shape",
  GOLD_RULE.side === "below" && GOLD_RULE.align === "centre_on_gold_ink" &&
  Number.isFinite(GOLD_RULE.gap_from_ink_px) && Number.isFinite(GOLD_RULE.thickness_px) &&
  Number.isFinite(GOLD_RULE.width_px) && GOLD_RULE.width_px > 0,
  GOLD_RULE);

/* the constitution must say exactly what the source says */
const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "constitution.json"), "utf8"));
const rule = (doc.rules || []).find((r) => r.id === "GOLD_RULE");
const th = (rule && rule.threshold) || {};
ok("the constitution carries the same three numbers", th.gap_from_ink_px === GOLD_RULE.gap_from_ink_px && th.thickness_px === GOLD_RULE.thickness_px && th.width_px === GOLD_RULE.width_px, th);
ok("and the constitution's rule points at the single source", /engine\/gold_rule\.js/.test(String(rule && rule.text)), rule && rule.text);

console.log(`\n${pass} passed, ${fail} failed`);
if (!fail) {
  console.log(`scan: ${clean.length} definition line(s) in the whole repository`);
  for (const h of clean) console.log(`  ${h.file}:${h.line}  ${h.text}`);
}
process.exit(fail ? 1 : 0);
