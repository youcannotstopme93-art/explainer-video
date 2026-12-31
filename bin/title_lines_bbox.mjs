#!/usr/bin/env node
/* Title line boxes, measured on the film — not read from the data.
 *
 *   node bin/title_lines_bbox.mjs <episodeDir> [--film=out/episode.mp4] [--from=0] [--to=999] [--json]
 *
 * Owner defect (31 Dec 23:06): the hook's big line «الحكاية بدأت» and its gold
 * line «قبل كده بـ3» read as one block, the small line sitting in the big line's
 * letters. TITLE_ELEMENT_NO_OVERLAP compared title rectangles with element
 * rectangles and never compared a title's own lines with each other, so the
 * defect passed.
 *
 * This tool extracts the frame at each title's midpoint and measures the gold
 * ink: the title gold is #D8B850 (216,184,80) and the plate underneath is not.
 * The ink rows of the big line and of the gold line are separated at the widest
 * empty band between them, and the gap between the two boxes is reported in
 * pixels. gap <= 0 is an overlap.
 *
 * Gold on a warm plate is the hard case: a loose threshold counts the fire and
 * the sunset as type. The mask is tight (<=16 per channel) and the scan is
 * limited to the title zone, so footage does not become a line box.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const asJson = args.includes("--json");
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const film = path.resolve(epDir, opt("film", "out/episode.mp4"));
const from = Number(opt("from", "0")), to = Number(opt("to", "1e9"));
const W = Number(ep.width) || 1920, H = Number(ep.height) || 1080;
const GOLD = [216, 184, 80];
const ZONE_TOP = Math.round(H * 0.62);

/* one frame, straight to raw RGB on stdout — no PNG round trip */
function rgbAt(t) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", film, "-frames:v", "1",
    "-vf", `scale=${W}:${H}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0 || r.stdout.length < W * H * 3) throw new Error(`frame at ${t}s: ${String(r.stderr).slice(-160) || `only ${r.stdout.length} bytes`}`);
  return r.stdout;
}

function bands(buf) {
  const rows = [];
  for (let y = ZONE_TOP; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 3;
      if (Math.abs(buf[i] - GOLD[0]) <= 16 && Math.abs(buf[i + 1] - GOLD[1]) <= 16 && Math.abs(buf[i + 2] - GOLD[2]) <= 20) n++;
    }
    rows.push([y, n]);
  }
  const out = [];
  let cur = null;
  for (const [y, n] of rows) {
    if (n >= 3) { if (cur) cur.y1 = y; else cur = { y0: y, y1: y }; }
    else if (cur) { if (cur.y1 - cur.y0 >= 3) out.push(cur); cur = null; }
  }
  if (cur && cur.y1 - cur.y0 >= 3) out.push(cur);
  return out;
}

const rows = [];
for (const b of ep.blocks || []) {
  for (const t of b.titles || []) {
    if (!t.gold) continue;
    const at = b.audioStart + (Number(t.in) + Number(t.out)) / 2;
    if (at < from || at > to) continue;
    let bs = [];
    try { bs = bands(rgbAt(at)); } catch (e) { rows.push({ block: b.id, text: t.text, gold: t.gold, at: +at.toFixed(2), error: e.message }); continue; }
    /* the gold rule sits above the big line; the two type lines are the two
       tallest bands. Their order on screen: big line, then the gold line. */
    const tall = bs.filter((x) => x.y1 - x.y0 >= 8).sort((p, q) => p.y0 - q.y0);
    if (tall.length < 2) {
      rows.push({ block: b.id, text: t.text, gold: t.gold, at: +at.toFixed(2), bands: bs, gap_px: null,
        verdict: "UNVERIFIED", why: `${tall.length} type band(s) found in the title zone` });
      continue;
    }
    const big = tall[0], gold = tall[tall.length - 1];
    const gap = gold.y0 - big.y1 - 1;
    rows.push({ block: b.id, text: t.text, gold: t.gold, at: +at.toFixed(2),
      big_box: [big.y0, big.y1], gold_box: [gold.y0, gold.y1], gap_px: gap,
      verdict: gap > 0 ? "PASS" : "FAIL" });
  }
}

const fails = rows.filter((r) => r.verdict === "FAIL");
const unv = rows.filter((r) => r.verdict !== "PASS" && r.verdict !== "FAIL");
const out = { film, titles_measured: rows.length, pass: rows.length - fails.length - unv.length, fail: fails.length, unverified: unv.length, rows };
if (asJson) console.log(JSON.stringify(out, null, 1));
else {
  for (const r of rows) console.log(`${r.verdict.padEnd(10)} ${r.block} ${String(r.at).padStart(8)}s  big ${JSON.stringify(r.big_box)}  gold ${JSON.stringify(r.gold_box)}  gap ${r.gap_px}  «${r.text}» / «${r.gold}»${r.why ? "  — " + r.why : ""}`);
  console.log(`${rows.length} titles measured: ${out.pass} pass, ${fails.length} fail, ${unv.length} unverified`);
}
process.exit(fails.length ? 1 : 0);
