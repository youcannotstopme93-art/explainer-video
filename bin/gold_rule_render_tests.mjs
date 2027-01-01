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

/* the measurement: rows and columns of gold ink, and the rule band inside it */
export function measure(buf, w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let n = 0, x0 = 1e9, x1 = -1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (isGold(buf[i], buf[i + 1], buf[i + 2])) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    }
    if (n) rows.push({ y, n, x0, x1 });
  }
  const ruleRows = rows.filter((r) => r.n / (r.x1 - r.x0 + 1) > 0.9 && r.x1 - r.x0 > 150);
  if (!ruleRows.length) return { error: "no rule band found" };
  const y0 = ruleRows[0].y, y1 = ruleRows[ruleRows.length - 1].y;
  const above = rows.filter((r) => r.y < y0);
  if (!above.length) return { error: "no gold ink above the rule" };
  const inkBottom = above[above.length - 1].y;
  const ink = above;
  const inkLeft = Math.min(...ink.map((r) => r.x0)), inkRight = Math.max(...ink.map((r) => r.x1));
  return {
    gap: y0 - inkBottom - 1,
    thickness: y1 - y0 + 1,
    ruleLeft: ruleRows[0].x0, ruleRight: ruleRows[0].x1, length: ruleRows[0].x1 - ruleRows[0].x0 + 1,
    inkLeft, inkRight, inkWidth: inkRight - inkLeft + 1,
    inkTop: ink[0].y, inkBottom,
  };
}

let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };

const { server, port } = await startServer({ systemRoot: ROOT, projectDir: FIXTURE });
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
ok("the rule is centred on the gold ink (±3 px)", Math.abs((m.ruleLeft + m.ruleRight) / 2 - (m.inkLeft + m.inkRight) / 2) <= 3, m);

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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
