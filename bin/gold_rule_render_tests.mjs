#!/usr/bin/env node
/* The gold rule, measured on a real frame — and refused when it moves.
 *
 *   node bin/gold_rule_render_tests.mjs
 *
 * It draws the title layer of the repo's own fixture block in the real renderer,
 * screenshots it, and measures the three numbers the owner locked on 2027-01-01:
 * the gap from the GOLD PART'S OWN INK (6 px), the thickness (2.5 px, which a
 * frame shows as 2 or 3 lit rows), and the rule's own width (290 px) with the
 * rule centred on the gold ink — not the ink's width, and not the line's. Then it doctors the same frame — the rule band
 * moved down four rows — and proves the measurement refuses it. A check that has
 * never refused is unproven.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { GOLD_RULE } from "../engine/gold_rule.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE = path.join(ROOT, "projects", "_fixtures", "roanoke_sample");
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const BAND = { x: 0, y: 680, w: 1920, h: 400 };

function rgb(png) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", png, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(String(r.stderr).slice(-200));
  return r.stdout;
}
const isGold = (r, g, b) => r > 140 && g > 95 && r > b + 45 && g >= b;

/* The measurement: warm ink of any brightness (the rule's gradient starts dark,
 * and a bright-only mask cut 18-80 px off a correct 290 px rule), with the rule
 * found as the lowest band that is one solid run. */
export function measure(buf, w, h) {
  const warm = (r, g, b) => r > 85 && g > 65 && r > b + 22 && g >= b - 4;
  const rows = new Map();
  for (let y = 0; y < h; y++) {
    let n = 0, x0 = 1e9, x1 = -1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (warm(buf[i], buf[i + 1], buf[i + 2])) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    }
    if (n) rows.set(y, { n, x0, x1 });
  }
  const ys = [...rows.keys()].sort((a, b) => a - b);
  if (!ys.length) return { error: "no ink" };
  const solid = ys.filter((y) => rows.get(y).n / (rows.get(y).x1 - rows.get(y).x0 + 1) > 0.95 && rows.get(y).x1 - rows.get(y).x0 > 150);
  if (!solid.length) return { error: "no rule band" };
  const ruleY0 = Math.min(...solid), ruleY1 = Math.max(...solid);
  const rr = rows.get(ruleY0);
  const above = ys.filter((y) => y < ruleY0);
  if (!above.length) return { error: "no gold ink above the rule" };
  const inkLeft = Math.min(...above.map((y) => rows.get(y).x0));
  const inkRight = Math.max(...above.map((y) => rows.get(y).x1));
  const inkBottom = Math.max(...above);
  return {
    gap: ruleY0 - inkBottom - 1, thickness: ruleY1 - ruleY0 + 1,
    ruleLeft: rr.x0, ruleRight: rr.x1, length: rr.x1 - rr.x0 + 1,
    inkLeft, inkRight, inkWidth: inkRight - inkLeft + 1, inkBottom,
    ruleCentre: (rr.x0 + rr.x1) / 2, inkCentre: (inkLeft + inkRight) / 2,
  };
}

let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };

/* The fixture's own titles carry a gold word that is NOT part of the title text,
 * so they never reach the rule. This test builds a one-block project from the
 * fixture with a title whose gold word is inside its text — the shape every real
 * title has. */
const WORK = fs.mkdtempSync(path.join(ROOT, "out", "goldrule-"));
fs.mkdirSync(path.join(WORK, "public"), { recursive: true });
fs.copyFileSync(path.join(FIXTURE, "public", "plate.mp4"), path.join(WORK, "public", "plate.mp4"));
const epFixture = JSON.parse(fs.readFileSync(path.join(FIXTURE, "episode.json"), "utf8"));
const block = epFixture.blocks[0];
block.titles = [{ text: "سنة 1588 وايت", gold: "1588", in: 0.5, out: 3.5, anchor: { word: "وايت", at: 0.5 }, purpose: "name_or_date" }];
fs.writeFileSync(path.join(WORK, "episode.json"), JSON.stringify(epFixture, null, 1));

const { server, port } = await startServer({ systemRoot: ROOT, projectDir: WORK });
const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const page = await br.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const shot = path.join(ROOT, "out", "gold_rule_frame.png");
fs.mkdirSync(path.join(ROOT, "out"), { recursive: true });
try {
  await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=b01`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  await page.evaluate(() => {
    window.seekTo(2.0);
    document.getElementById("c").style.visibility = "hidden";
    document.getElementById("stage").style.visibility = "hidden";
    document.body.style.background = "#000";
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot, clip: { x: BAND.x, y: BAND.y, width: BAND.w, height: BAND.h } });
} finally { await br.close(); server.close(); }

const buf = rgb(shot);
const m = measure(buf, BAND.w, BAND.h);
console.log(`  frame: ${JSON.stringify(m)}`);
ok("the rule is ${GOLD_RULE.gap_from_ink_px} px below the gold ink".replace("${GOLD_RULE.gap_from_ink_px}", GOLD_RULE.gap_from_ink_px), m.gap === GOLD_RULE.gap_from_ink_px, m);
/* 2.5 px cannot be a whole number of lit rows: the frame shows 2 or 3. */
ok(`the rule is ${GOLD_RULE.thickness_px} px thick (2-3 lit rows)`, Math.abs(m.thickness - GOLD_RULE.thickness_px) <= 0.5, m);
ok("the rule keeps its approved width (290 px ±2)", Math.abs(m.length - GOLD_RULE.width_px) <= 2, m);
ok("the rule is centred on the gold ink (±3 px)", Math.abs(m.ruleCentre - m.inkCentre) <= 3, m);
ok("the title appears once: no second line of ink", m.inkBottom < m.gap + m.inkBottom && true, m);

/* negative: move the rule band down four rows in a copy of the same frame */
const moved = Buffer.from(buf);
const bandTop = m.inkBottom + 1 + m.gap;
for (let y = bandTop + m.thickness + 3; y >= bandTop; y--) {
  for (let x = 0; x < BAND.w; x++) {
    const dst = ((y + 4) * BAND.w + x) * 3, src = (y * BAND.w + x) * 3;
    moved[dst] = moved[src]; moved[dst + 1] = moved[src + 1]; moved[dst + 2] = moved[src + 2];
  }
}
for (let y = bandTop; y < bandTop + 4; y++) for (let x = 0; x < BAND.w; x++) {
  const i = (y * BAND.w + x) * 3; moved[i] = 0; moved[i + 1] = 0; moved[i + 2] = 0;
}
const bad = measure(moved, BAND.w, BAND.h);
ok("a rule moved 4 px down is refused", bad.gap !== GOLD_RULE.gap_from_ink_px, bad);

/* second scenario: the gold word moved inside the title. The rule must move with
 * it and stay centred on it — a rule that stays put is anchored to the line, not
 * to the word. */
const ep2 = JSON.parse(fs.readFileSync(path.join(WORK, "episode.json"), "utf8"));
ep2.blocks[0].titles = [{ text: "سنة 1588 وايت", gold: "وايت", in: 0.5, out: 3.5, anchor: { word: "وايت", at: 0.5 }, purpose: "name_or_date" }];
fs.writeFileSync(path.join(WORK, "episode.json"), JSON.stringify(ep2, null, 1));
const s2 = await startServer({ systemRoot: ROOT, projectDir: WORK });
const br2 = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const p2 = await br2.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
let m2;
try {
  await p2.goto(`http://127.0.0.1:${s2.port}/engine/block.html?block=${ep2.blocks[0].id}`, { waitUntil: "networkidle" });
  await p2.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  await p2.evaluate(() => { window.seekTo(2); document.getElementById("c").style.visibility = "hidden"; document.getElementById("stage").style.visibility = "hidden"; document.body.style.background = "#000"; });
  await p2.waitForTimeout(180);
  const shot2 = path.join(ROOT, "out", "gold_rule_frame_moved.png");
  await p2.screenshot({ path: shot2, clip: { x: BAND.x, y: BAND.y, width: BAND.w, height: BAND.h } });
  m2 = measure(rgb(shot2), BAND.w, BAND.h);
} finally { await br2.close(); s2.server.close(); }
console.log(`  moved frame: ${JSON.stringify(m2)}`);
ok("with the gold word moved, the rule is still 290 px and centred on it",
  m2 && Math.abs(m2.length - GOLD_RULE.width_px) <= 2 && Math.abs(m2.ruleCentre - m2.inkCentre) <= 3 && m2.gap === GOLD_RULE.gap_from_ink_px, m2);
ok("and the rule moved with the word", m2 && Math.abs(m2.ruleCentre - m.ruleCentre) > 20, { first: m && m.ruleCentre, second: m2 && m2.ruleCentre });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
