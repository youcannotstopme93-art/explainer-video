#!/usr/bin/env node
/* elements_tests — the vocabulary and the four rejects, as tests.
 * Fast, no browser: every case builds a project on disk and runs the real gate.
 *   node bin/elements_tests.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateElement, stringsOf, TYPES, elementBox } from "../engine/elements.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; } else { fail++; console.log(`RED  ${name}${extra ? " :: " + extra : ""}`); } };

/* ---- contracts ---------------------------------------------------------- */
const base = (type, data, text, word, at = 1.0) => ({
  id: `t.${type}`, type, data, source: { line: "test", text }, anchor: { word, at },
  in: at, out: at + 3, hold: 3,
});
const good = {
  counter: base("counter", { value: "115", label: "أقل من" }, "كانوا 115 أقل من المتوقع", "115"),
  comparison: base("comparison", { left: { value: "12" }, right: { value: "115" } }, "كانوا 12 من 115", "12"),
  timeline: base("timeline", { events: [{ at: "1587", label: "وصلوا" }, { at: "1607", label: "جيمستاون" }] }, "سنة 1587 وصلوا وسنة 1607 جيمستاون", "1587"),
  table: base("table", { columns: ["السنة", "العدد"], rows: [["1587", "115"]] }, "السنة 1587 والعدد 115", "1587"),
  map: base("map", { imagery: { file: "assets/map/terrain_roanoke.png", bounds: { west: -78.3, south: 35.4, east: -74.1, north: 37.4 }, source: "mapzen-terrarium + hillshade", license: "CC0" }, markers: [{ lon: -75.6, lat: 35.8, label: "رونوك" }] }, "رونوك على الخريطة", "رونوك"),
  illustration: base("illustration", { shapes: [{ kind: "text", x: 1, y: 2, text: "السور" }] }, "القرية والسور", "السور"),
};
for (const t of TYPES) ok(`contract ${t} accepts a valid element`, validateElement(good[t]).length === 0, JSON.stringify(validateElement(good[t])));
ok("all six types are covered", Object.keys(good).length === TYPES.length);

ok("unknown type rejected", validateElement({ ...good.counter, type: "chart" }).length > 0);
ok("element with no source rejected", validateElement({ ...good.counter, source: undefined }).some((p) => /source/.test(p.why)));
ok("element with no anchor rejected", validateElement({ ...good.counter, anchor: undefined }).some((p) => /anchor/.test(p.why)));
ok("Arabic-Indic digits rejected", validateElement({ ...good.counter, data: { value: "١١٥" } }).some((p) => /Arabic-Indic/.test(p.why)));
ok("non-numeric counter rejected", validateElement({ ...good.counter, data: { value: "كتير" } }).some((p) => /Western-digit/.test(p.why)));
ok("table row/column mismatch rejected", validateElement({ ...good.table, data: { columns: ["a", "b"], rows: [["1"]] } }).some((p) => /cells/.test(p.why)));
ok("timeline with one event rejected", validateElement({ ...good.timeline, data: { events: [{ at: "1", label: "x" }] } }).some((p) => /2 events/.test(p.why)));
ok("map without imagery source rejected", validateElement({ ...good.map, data: { markers: [] } }).some((p) => /imagery.source/.test(p.why)));
ok("illustration with unknown shape rejected", validateElement({ ...good.illustration, data: { shapes: [{ kind: "spiral" }] } }).some((p) => /unknown kind/.test(p.why)));
ok("stringsOf reads only from data", stringsOf(good.counter).join("|") === "115|أقل من");
ok("every type has a box", TYPES.every((t) => { const b = elementBox(good[t]); return b && b.w > 0 && b.h > 0; }));

/* ---- the gate, on real project dirs ------------------------------------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elements-tests-"));
const tokens = TYPES.map((t, i) => ({ text: good[t].anchor.word, spoken: [], kind: "word", status: "exact", start: 1 + i * 3.6, end: 1.3 + i * 3.6, conf: 1 }));
function project(name, elements) {
  const d = path.join(dir, name);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "episode.json"), JSON.stringify({
    id: name, fps: 30, blocks: [{ id: "b01", seconds: 24, audioStart: 0, audioEnd: 24, titles: [], elements }],
  }));
  fs.writeFileSync(path.join(d, "words_aligned_forced_seq2.json"), JSON.stringify({ kind: "test", tokens }));
  return d;
}
const clean = TYPES.map((t, i) => ({ ...good[t], in: 1 + i * 3.6, out: 4.6 + i * 3.6, anchor: { word: good[t].anchor.word, at: 1 + i * 3.6 } }));
const run = (d) => {
  const r = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), d, "--json"], { encoding: "utf8" });
  let rules = [];
  try { rules = JSON.parse(r.stdout).failures.map((f) => f.rule); } catch {}
  return { code: r.status, rules };
};
const c0 = run(project("clean", clean));
ok("gate passes a clean block", c0.code === 0, JSON.stringify(c0));

// patch by type, never by index: TYPES order is the vocabulary's, not a contract
const withType = (list, type, patch) => list.map((e) => (e.type === type ? { ...e, ...patch } : e));

const off = withType(clean, "table", { in: 1 + 3 * 3.6 + 0.4 });
ok("gate rejects OFF_WORD", run(project("offword", off)).rules.includes("OFF_WORD"));

/* a real gap: everything at the head of the block, one element at the tail, so
 * the hole between them is longer than the limit whatever the fixture layout is */
const gap = clean.map((e, i) => (i === 0 ? { ...e, in: 23, out: 24, anchor: { ...e.anchor, at: 23 } } : { ...e, in: 0.2 + i * 0.1, out: 0.9 + i * 0.1 }));
ok("gate rejects GAP", run(project("gap", gap)).rules.includes("GAP"));

const digits = withType(clean, "counter", { data: { value: "١١٥" }, source: { line: "t", text: "١١٥" } });
ok("gate rejects AR_DIGITS", run(project("digits", digits)).rules.includes("AR_DIGITS"));

const noval = withType(clean, "table", { data: { columns: ["السنة", "العدد"], rows: [["1587", "999"]] } });
ok("gate rejects NO_VALUE (a number that is not in the script)", run(project("novalue", noval)).rules.includes("NO_VALUE"));

const noanchor = withType(clean, "timeline", { anchor: { word: "كلمة مش موجودة", at: 1 } });
ok("gate rejects an anchor word that is not in the alignment", run(project("noanchor", noanchor)).rules.includes("OFF_WORD"));

console.log(JSON.stringify({ pass, fail, dir }));
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
