#!/usr/bin/env node
/* A threshold nobody reads is a number with no effect.
 *
 * Independent review, 2 Jan 2027: ten thresholds sat in the constitution while the code
 * used its own constants. Each key that no file reads is registered in
 * docs/UNREAD_THRESHOLDS.json with what happens next; a new unread key fails here.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "config/constitution.json"), "utf8"));
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/UNREAD_THRESHOLDS.json"), "utf8")).keys;

const sources = [];
for (const d of ["bin", "engine"]) for (const f of fs.readdirSync(path.join(ROOT, d))) {
  if (!/\.(mjs|js)$/.test(f) || /_?tests?\.mjs$/.test(f)) continue;
  sources.push(fs.readFileSync(path.join(ROOT, d, f), "utf8"));
}
const all = sources.join("\n");

const unread = [];
for (const r of doc.rules) {
  if (!r.threshold) continue;
  for (const [k, v] of Object.entries(r.threshold)) {
    if (typeof v === "string" && v.length > 25) continue;      // prose, not a number
    if (new RegExp("\\b" + k + "\\b").test(all)) continue;      // something reads it
    unread.push(`${r.id}.${k}`);
  }
}
const unregistered = unread.filter((k) => !reg[k]);
t("every unread threshold is registered with what happens next", unregistered.length === 0, unregistered.join(", "));
t("the register does not claim keys that are read", unread.length === Object.keys(reg).length, `${unread.length} unread, ${Object.keys(reg).length} registered`);

const wire = Object.entries(reg).filter(([, v]) => v.state === "wire").map(([k]) => k);
console.log(`  open: ${wire.length} threshold(s) still need to be read by their rule — ${wire.join(", ")}`);
t("every registered key carries a state and a reason", Object.values(reg).every((v) => ["wire", "documentation", "elsewhere"].includes(v.state) && v.why));

process.exit(fails ? 1 : 0);
