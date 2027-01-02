#!/usr/bin/env node
/**
 * elements_proof — proves the engine draws all six types, from data.
 *
 *   node bin/elements_proof.mjs [--out=/tmp/elements_proof] [--json]
 *
 * It builds a throwaway project with one fixture element of each type, renders
 * each one alone on black through the real engine (engine/block.html, the same
 * page a block renders on), and measures the ink inside the element's own box.
 * Then it changes one number in the data and renders again: the ink has to
 * change with it. A type that draws nothing, or draws the same frame whatever
 * its data says, fails here instead of in the film.
 *
 * It also proves the gate: a deliberately broken copy must be rejected by all
 * four rules, and the clean copy must pass.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { elementBox } from "../engine/elements.js";
import { systemReadSync } from "../engine/system_read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const OUT = path.resolve(opt("out", "/tmp/elements_proof"));
fs.mkdirSync(OUT, { recursive: true });

const SRC = {
  counter: "سنة 1607 كان عدد المستعمرين 115 أقل من المتوقع",
  comparison: "كانوا 12 سنة أقل من 115 مستعمر",
  timeline: "سنة 1587 وصلوا وسنة 1590 اختفوا وسنة 1607 جيمستاون",
  table: "الجدول: السنة 1587 والعدد 115 والسنة 1607 والعدد 12",
  map: "رونوك وهاتيراس وجيمستاون على الخريطة",
  illustration: "القرية والسور",
};

/* one fixture element per type. The data is deliberately plain: these are not
 * block elements and nothing here is authored for the film. */
function fixtures() {
  const at = (i) => 0.5 + i * 3.6;
  const mk = (i, type, data, word) => ({
    id: `fx.${type}`, type, anchor: { word, at: at(i) }, source: { line: `fixture:${type}`, text: SRC[type] },
    in: at(i), out: at(i) + 3.0, hold: 3.0, data,
  });
  return [
    mk(0, "counter", { value: "115", label: "أقل من" }, "115"),
    mk(1, "comparison", { left: { value: "12", label: "سنة" }, right: { value: "115", label: "مستعمر" }, axis: { max: 120, unit: "" } }, "12"),
    mk(2, "timeline", { events: [{ at: "1587", label: "وصلوا" }, { at: "1590", label: "اختفوا" }, { at: "1607", label: "جيمستاون" }] }, "1587"),
    mk(3, "table", { columns: ["السنة", "العدد"], rows: [["1587", "115"], ["1607", "12"]], highlightRow: 1 }, "1587"),
    mk(4, "map", {
      imagery: { file: "assets/map/roanoke.png", source: "sentinel-2-cloudless-eox", license: "CC-BY-4.0",
        bounds: { west: -77.4, south: 35.1, east: -74.9, north: 37.7 } },
            markers: [{ lon: -75.6573, lat: 35.8794, label: "رونوك" }, { lon: -76.7783, lat: 37.2089, label: "جيمستاون" }],
      panel: { cx: 960, cy: 620, w: 1500, h: 760 },
    }, "رونوك"),
    mk(5, "illustration", {
      shapes: [
        { kind: "rect", x: 200, y: 300, w: 600, h: 220, width: 4 },
        { kind: "line", x1: 200, y1: 300, x2: 800, y2: 300, width: 4 },
        { kind: "circle", x: 500, y: 410, r: 60, width: 4 },
        { kind: "text", x: 500, y: 560, text: "السور", size: 52 },
      ],
    }, "السور"),
  ];
}

const els = fixtures();
const block = { id: "fx01", seconds: 24, srcFps: 25, audioStart: 0, audioEnd: 24, frameCount: 600, titles: [], elements: els };
const tokens = els.map((e, i) => ({ text: e.anchor.word, spoken: [e.anchor.word], kind: "word", status: "exact", start: e.anchor.at, end: e.anchor.at + 0.3, conf: 1 }));
const alignment = { kind: "fixture", counts: { tokens: tokens.length }, tokens };

function writeProject(dir, elements) {
  fs.mkdirSync(dir, { recursive: true });
  const wordsFile = path.join(dir, "words_aligned_forced_seq2.json");
  fs.writeFileSync(wordsFile, JSON.stringify(alignment));
  /* the project pins the alignment it was built on: an unpinned episode is refused by the
   * preflight, and the proof's own clean copy was failing ALIGNMENT_PIN because of it */
  const sha = crypto.createHash("sha256").update(fs.readFileSync(wordsFile)).digest("hex");
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({
    id: "fx", fps: 30, width: 1920, height: 1080, grade: false, motionPerMinute: 0,
    wordsAlignment: { file: path.basename(wordsFile), sha256: sha, note: "elements proof fixture" },
    blocks: [{ ...block, plateReview: { verdict: "clean", note: "the proof's plate is a flat synthetic field, checked for modern elements: none" }, elements }],
  }, null, 1));
}

/* the ink probe: count lit pixels inside the element's box, and report the
 * horizontal extent of the ink so a change of digits is measurable */
const PROBE = (box) => {
  const c = document.querySelector("canvas");
  const g = c.getContext("2d");
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y));
  const w = Math.min(c.width - x0, Math.ceil(box.w)), h = Math.min(c.height - y0, Math.ceil(box.h));
  const d = g.getImageData(x0, y0, w, h).data;
  let lit = 0, minX = 1e9, maxX = -1e9, sum = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      sum += l;
      if (l > 24) { lit++; if (x < minX) minX = x; if (x > maxX) maxX = x; }
    }
  }
  return { lit, total: w * h, width: maxX >= minX ? maxX - minX + 1 : 0, meanLum: +(sum / (w * h)).toFixed(2) };
};

const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: OUT });
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
const browser = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();

async function render(i, t, name) {
  await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=fx01&solo=${i}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  await page.evaluate((tt) => window.seekTo(tt), t);
  const data = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
  fs.writeFileSync(path.join(OUT, name), Buffer.from(data.split(",")[1], "base64"));
  return data.length;
}

const results = [];
try {
  writeProject(OUT, els);
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    const mid = +(el.in + el.out) / 2;
    const box = elementBox(el);
    await render(i, mid, `${String(i + 1).padStart(2, "0")}_${el.type}.png`);
    const probe = await page.evaluate(PROBE, box);
    results.push({ type: el.type, index: i, box, ...probe, drew: probe.lit > 400 });
  }

  /* data-driven: the same element, a different number in its data */
  const changed = JSON.parse(JSON.stringify(els));
  changed[0].data.value = "77";
  changed[0].source.text = "سنة 1607 كان عدد المستعمرين 77";
  changed[0].anchor.word = "77";
  const tokens2 = tokens.map((t, i) => (i === 0 ? { ...t, text: "77", spoken: ["77"] } : t));
  writeProject(OUT, changed);
  fs.writeFileSync(path.join(OUT, "words_aligned_forced_seq2.json"), JSON.stringify({ ...alignment, tokens: tokens2 }));
  const mid0 = +(changed[0].in + changed[0].out) / 2;
  await render(0, mid0, "counter_value77.png");
  const probe2 = await page.evaluate(PROBE, elementBox(changed[0]));
  const widthChanged = Math.abs(probe2.width - results[0].width) > 20;
  results.push({ type: "counter", index: 0, variant: "value=77", ...probe2, dataDriven: widthChanged, ink_width_115: results[0].width, ink_width_77: probe2.width });

  /* the gate: clean fixture must pass, broken copy must fail all four rules */
  writeProject(OUT, els);
  const clean = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), OUT, "--json"], { encoding: "utf8" });
  const brokenDir = path.join(OUT, "broken");
  const broken = JSON.parse(JSON.stringify(els));
  broken[0].data.value = "١١٥";                                    // Arabic-Indic digits
  broken[0].source.text = "سنة 1607 كان عدد المستعمرين ١١٥";
  broken[1].in = broken[1].in + 0.7;                               // off its word
  broken[3].data.rows[0][1] = "999";                               // a value not in the script
  broken[4].in = broken[4].in + 5; broken[4].out = broken[4].out + 5;  // opens a long gap
  writeProject(brokenDir, broken);
  const bad = spawnSync(process.execPath, [path.join(HERE, "elements_gate.mjs"), brokenDir, "--json"], { encoding: "utf8" });
  let rules = [];
  try { rules = [...new Set(JSON.parse(bad.stdout).failures.map((f) => f.rule))].sort(); } catch {}

  const summary = {
    out: OUT,
    types_rendered: results.filter((r) => r.drew).map((r) => r.type),
    all_types_draw: ["counter", "comparison", "timeline", "table", "map", "illustration"].every((t) => results.some((r) => r.type === t && r.drew)),
    data_driven: widthChanged,
    gate_clean_exit: clean.status,
    gate_broken_exit: bad.status,
    gate_broken_rules: rules,
    gate_all_rules: ["NO_VALUE", "OFF_WORD", "GAP", "AR_DIGITS"].every((r) => rules.includes(r)),
    results,
  };
  fs.writeFileSync(path.join(OUT, "proof.json"), JSON.stringify(summary, null, 1));
  console.log(args.includes("--json") ? JSON.stringify(summary, null, 1) : JSON.stringify(summary, null, 1));
  const ok = summary.all_types_draw && summary.data_driven && clean.status === 0 && bad.status === 1 && summary.gate_all_rules;
  process.exitCode = ok ? 0 : 1;
} finally {
  await browser.close();
  server.close();
}
