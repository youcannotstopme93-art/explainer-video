#!/usr/bin/env node
/**
 * elements_import — takes the data layer's brief and puts it into the episode.
 *
 *   node bin/elements_import.mjs <episodeDir> --from=file.json [--write]
 *                                [--drop-legacy] [--json]
 *
 * The file may be either
 *   { "blocks": { "b01": [element, …], … } }        (preferred)
 *   { "elements": [ { block: "b01", … }, … ] }
 *
 * Every element is checked against engine/elements.js before anything is
 * written: an invalid element is reported and the import refuses. With --write
 * the typed elements are merged into episode.json per block (an element with the
 * same id replaces its old copy, so a re-import is idempotent), then the
 * alignment is applied and the gate runs. Legacy elements are left alone unless
 * --drop-legacy is given.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateElement, TYPES } from "../engine/elements.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const WRITE = args.includes("--write");
const DROP_LEGACY = args.includes("--drop-legacy");
const PRUNE = args.includes("--prune");   // typed elements of an imported block that the brief no longer lists are removed
const from = opt("from", null);
if (!from) { console.error("usage: elements_import.mjs <episodeDir> --from=file.json [--write]"); process.exit(2); }

const EP = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const RAW = JSON.parse(fs.readFileSync(path.resolve(from), "utf8"));

/* normalise both shapes into block -> elements */
const byBlock = new Map();
if (RAW.blocks && !Array.isArray(RAW.blocks)) {
  for (const [bid, list] of Object.entries(RAW.blocks)) byBlock.set(bid, Array.isArray(list) ? list : []);
} else if (Array.isArray(RAW.elements)) {
  for (const el of RAW.elements) {
    const bid = el.block || el.blockId;
    if (!bid) { console.error(`element ${el.id || "?"} has no block`); process.exit(2); }
    if (!byBlock.has(bid)) byBlock.set(bid, []);
    byBlock.get(bid).push(el);
  }
} else { console.error("file has neither {blocks:{…}} nor {elements:[…]}"); process.exit(2); }

const known = new Set((EP.blocks || []).map((b) => b.id));
const problems = [];
let total = 0;
const perBlock = [];
for (const [bid, list] of byBlock) {
  if (!known.has(bid)) problems.push({ block: bid, id: "-", why: "no such block in episode.json" });
  const seen = new Set();
  for (const el of list) {
    total++;
    if (el.id && seen.has(el.id)) problems.push({ block: bid, id: el.id, why: "duplicate element id in the same block" });
    if (el.id) seen.add(el.id);
    for (const p of validateElement(el, bid)) problems.push({ block: bid, id: el.id || "?", why: p.why });
  }
  perBlock.push({ block: bid, elements: list.length,
    types: TYPES.reduce((m, t) => { const n = list.filter((e) => e.type === t).length; if (n) m[t] = n; return m; }, {}) });
}

const summary = { from: path.relative(epDir, path.resolve(from)) || from, blocks: byBlock.size, elements: total,
  write: WRITE, drop_legacy: DROP_LEGACY, problems: problems.length, per_block: perBlock };
if (problems.length) {
  for (const p of problems) console.log(`RED  ${p.block} ${String(p.id).padEnd(10)} ${p.why}`);
  console.log(JSON.stringify(summary));
  process.exit(1);
}
if (!WRITE) { console.log(JSON.stringify(summary)); process.exit(0); }

/* merge */
let added = 0, replaced = 0;
for (const b of EP.blocks || []) {
  const incoming = byBlock.get(b.id);
  if (!incoming) continue;
  const legacy = DROP_LEGACY ? [] : (b.elements || []).filter((e) => !e.type);
  const oldTyped = (b.elements || []).filter((e) => e.type);
  const oldById = new Map(oldTyped.map((e) => [e.id, e]));
  for (const el of incoming) {
    if (oldById.has(el.id)) { oldById.set(el.id, { ...oldById.get(el.id), ...el }); replaced++; }
    else { oldById.set(el.id, el); added++; }
  }
  const typed = [...oldById.values()].filter((e) => !PRUNE || incoming.some((x) => x.id === e.id));
  b.elements = [...legacy, ...typed];
}
fs.writeFileSync(path.join(epDir, "episode.json"), JSON.stringify(EP, null, 1));

/* bind to the alignment, then gate. Both must pass, or the import is not done. */
const align = spawnSync(process.execPath, [path.join(HERE, "elements_align.mjs"), epDir, "--write"], { encoding: "utf8", stdio: "inherit" });
if (align.status !== 0) { console.error("import stopped: alignment did not resolve every anchor (episode.json already written, nothing rendered)"); process.exit(align.status || 1); }
const gate = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), epDir], { encoding: "utf8", stdio: "inherit" });
console.log(JSON.stringify({ ...summary, added, replaced, gate_exit: gate.status }));
process.exit(gate.status || 0);
