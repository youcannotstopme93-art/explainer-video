// Titles, measured from the film itself.
//
// For every title the engine can draw the expected layer: the same page, the
// same stylesheet, the same fonts, seeked to the title's own moment. The film
// gives the same band at the same moment. Comparing the two catches a title
// that was never drawn, a title whose text is wrong, a wrong font, empty glyph
// boxes, and a wrong size — none of which a JSON manifest can catch.
//
// The comparison is per pixel on a 520 px band: the expected layer says which
// pixels must carry ink; the film is compared against a frame from the same band
// with no title, so the plate underneath cancels out.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const BAND = { y: 560, h: 520, w: 1920 };
/* the measure version: a row measured by an older instrument is not reused */
const MEASURE_VERSION = 4;
const INK = 140;        // luminance above which a pixel counts as title ink (block)
const WHITE_INK = 230;  // the white title line alone: #fff 255 vs the lightest gold 210
// D15: the title layer is gold only, with no white line. The visible glyph is
// therefore GOLD, and the band's only other lit object is the gold rule, whose
// luminance is 159. The glyph's own gold runs 150-229 (lightest #f0d47a = 210),
// so a glyph-row threshold of 195 keeps the letters and drops the rule.
const GLYPH_INK = 195;
const DELTA = 45;       // how much brighter than the empty frame a drawn pixel is

const raw = (args) => new Promise((res, rej) => {
  const p = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  const chunks = []; let e = "";
  p.stdout.on("data", (d) => chunks.push(d));
  p.stderr.on("data", (d) => (e += d));
  p.on("close", (c) => (c === 0 ? res(Buffer.concat(chunks)) : rej(new Error(e.slice(-300)))));
  p.on("error", rej);
});

async function grayFromPng(png) {
  return raw(["-v", "error", "-i", png, "-vf", `crop=${BAND.w}:${BAND.h}:0:${BAND.y}`, "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
}

async function grayFromFilm(film, t) {
  return raw(["-v", "error", "-ss", String(Math.max(0, t)), "-i", film, "-frames:v", "1",
    "-vf", `crop=${BAND.w}:${BAND.h}:0:${BAND.y}`, "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
}

// The title is measured on the film's OWN pixels, by absolute luminance, not by
// the difference from an empty frame. The old delta rule (film_now - film_gap >
// DELTA) reads plate movement as ink: over moving water the title's white pixels
// sit on bright moving water and the difference is not > DELTA, so a title that
// is fully drawn scored 0.41-0.60 and failed. White #fff is 255 and the lightest
// gold is 210, so 235 keeps the white line alone; gold is 150-229 in the expected
// layer and 140-234 on the film (one lossy generation moves it a little).
const WHITE = 235, GOLD_LO = 150, GOLD_HI = 229, FILM_GOLD_HI = 234;
const FADE_K = 0.65;  // the film must carry this fraction of the expected ink at the same pixel
const COL_INK_MIN = 3, COL_COVER = 0.5;  // every column of expected ink must be half drawn, at any width
function compare(expected, filmNow, filmGap) {
  const W = BAND.w, H = BAND.h;
  let ink = 0, hit = 0, clean = 0, falseInk = 0, gInk = 0, gHit = 0;
  const colE = new Int32Array(W), colF = new Int32Array(W);
  const n = Math.min(expected.length, filmNow.length, filmGap.length);
  for (let i = 0; i < n; i++) {
    const e = expected[i], f = filmNow[i], x = i % W;
    if (e >= WHITE) {
      // a title fades in and out: at the fade edges the expected layer is bright
      // while the film's copy is the same glyph at partial opacity. An absolute
      // threshold reads that as a missing title (36 of 467 moments were fade-outs
      // scoring 0). The film counts as drawing the pixel when it carries a fixed
      // fraction of the ink the expected layer carries at the same pixel.
      ink++; colE[x]++;
      if (f >= FADE_K * e) { hit++; colF[x]++; }
    } else if (e >= GOLD_LO && e <= GOLD_HI) {
      // D15 made the title gold only and cancelled the white line for good. The
      // coverage that decides the rule must therefore count the GOLD glyph as the
      // title's ink: counting white alone left every moment at ink 0, the check
      // reported "6 empty layers" over a title that measures 18,844 gold pixels
      // on the film, and no gold-only film could ever pass.
      ink++; colE[x]++;
      if (f >= FADE_K * e) { hit++; colF[x]++; }
      gInk++; if (f >= FADE_K * e) gHit++;
    } else { clean++; if (f >= WHITE) falseInk++; }
  }
  // A piece of a letter that is not drawn leaves columns where the expected layer
  // carries ink and the film carries almost none. There is NO minimum run width:
  // a 9-pixel sliver of an isolated alef used to pass a 10-pixel rule (measured:
  // erasing 9x55 and 6x55 left the coverage at 0.972/0.984 and the old rule saw
  // nothing). Every column with at least COL_INK_MIN expected ink must be at least
  // COL_COVER covered, whatever its width.
  let runs = 0, widest = 0, cur = null;
  for (let x = 0; x < W; x++) {
    const bad = colE[x] >= COL_INK_MIN && colF[x] < COL_COVER * colE[x];
    if (bad) { if (!cur) cur = { x0: x, x1: x, ink: 0 }; cur.x1 = x; cur.ink += colE[x]; }
    else if (cur) { runs++; widest = Math.max(widest, cur.x1 - cur.x0 + 1); cur = null; }
  }
  if (cur) { runs++; widest = Math.max(widest, cur.x1 - cur.x0 + 1); }
  return { ink, coverage: ink ? hit / ink : 0, extra: clean ? falseInk / clean : 0,
    gold_ink: gInk, gold_coverage: gInk ? gHit / gInk : null, glyph_runs: runs, glyph_runs_widest_px: widest };
}

/**
 * @returns {{result:"PASS"|"FAIL", detail:string, titles:Array}}
 */
/* No browser, no expected layer: the film is still measurable.
 *
 * Independent review, 2 Jan 2027: a reviewer without playwright-core could not
 * run the gate at all — "[gate] glyph check failed: Cannot find module
 * 'playwright-core'". The browser is how the EXPECTED layer is rendered; the
 * film's own ink does not need it. This path measures the ink on the frame at
 * each title's own moment and says plainly that the expected layer was not
 * compared, so a machine without a browser gets a verdict instead of an error. */
async function filmOnlyTitles({ film, ep, onlyBlocks, thresholds }) {
  const { titleBoxFromGray } = await import("../engine/title_ink.mjs");
  const INK = Number(thresholds.ink_luminance ?? 140);
  const rows = [];
  for (const b of ep.blocks || []) {
    if (onlyBlocks && !onlyBlocks.includes(b.id)) continue;
    for (const t of b.titles || []) {
      const at = (Number(t.in) + Number(t.out)) / 2;
      const g = await grayFromFilm(film, at);
      const box = titleBoxFromGray(g, BAND.w, BAND.h, INK);
      rows.push({ block: b.id, text: t.text, moment: "middle", at: +at.toFixed(2),
        ink_height_px: box ? box.h : null, ink_measure: "film_only", title_rect: box, present: !!box && box.h >= 20 });
    }
  }
  if (!rows.length) return { result: "FAIL", measure: "film_only", detail: "the episode declares no titles — nothing to find on the film", titles: [] };
  const missing = rows.filter((r) => !r.present);
  return {
    result: missing.length ? "FAIL" : "PASS",
    measure: "film_only",
    detail: missing.length
      ? `${missing.length} of ${rows.length} title moment(s) carry no ink on the film (the expected layer was not compared: no browser)`
      : `${rows.length} title moment(s) carry ink on the film (the expected layer was not compared: no browser)`,
    titles: rows,
  };
}

export async function titlesInFilm({ film, epDir, systemDir, ep, browser, port, tmpDir, thresholds = {}, onlyBlocks = null }) {
  /* one import, at the top of the function: these are used inside the loop below, and a
   * dynamic import there left them in the temporal dead zone (2 Jan 2027) */
  const { inkHeightFromDelta, titleBoxFromGray, gapMoment, cropGray } = await import("../engine/title_ink.mjs");
  const MIN_COVERAGE = Number(thresholds.min_coverage ?? 0.55);
  const MAX_STRAY = Number(thresholds.max_stray_ink ?? 0.35);
  /* the rule's numbers, not the module's: a threshold in the constitution that the code
   * ignores is a number with no effect (independent review, 2 Jan 2027) */
  const INK_LEVEL = Number(thresholds.ink_luminance ?? INK);
  const GLYPH_LEVEL = Number(thresholds.ink_luminance ?? GLYPH_INK);
  const DELTA_LEVEL = Number(thresholds.min_delta ?? undefined);
  const out = [];
  // Every measured moment is journalled as it lands and skipped on the next run.
  // A title check over a 15-minute film does not fit one run window; without this
  // the film could never be judged at all.
  const journalPath = path.join(tmpDir, "titlecheck.jsonl");
  /* The journal is keyed by the FILM, not only by the title's name and moment.
   * Rows measured against an older film were reused after the titles moved and
   * after a re-render: "جزيرة" at 2.68 s scored 0.061 for a film that draws it,
   * and a fresh journal scored 1.000 on the same film (measured 2 Jan 2027). */
  const { createHash } = await import("node:crypto");
  const filmSha = (() => { try { return createHash("sha256").update(fs.readFileSync(film)).digest("hex").slice(0, 16); } catch { return "nofilm"; } })();
  const done = new Map();
  try {
    if (fs.existsSync(journalPath)) for (const line of fs.readFileSync(journalPath, "utf8").split("\n")) {
      if (!line.trim()) continue;
      /* A journalled row is only reused when it was produced by the measure in use
       * now. The cleanroom gate read 125 px rows measured before the plate-cancelling
       * measure existed, because a row on disk outlived the code that made it
       * (independent review, 2 Jan 2027). */
      try { const r = JSON.parse(line); if (r.ink_measure !== "plate_delta" || r.v !== MEASURE_VERSION) continue; if (r.film_sha && r.film_sha !== filmSha) continue;
        done.set(r.block + "|" + r.text + "|" + r.moment + "|" + r.at, r); } catch {}
    }
  } catch {}
  if (!browser) return await filmOnlyTitles({ film, ep, onlyBlocks, thresholds });
  let page = null;
  try {
    page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const byBlock = new Map();
    for (const b of ep.blocks || []) {
      if (onlyBlocks && !onlyBlocks.includes(b.id)) continue;
      if ((b.titles || []).length) byBlock.set(b.id, b.titles);
    }
    if (!byBlock.size) return { result: "FAIL", detail: "the episode declares no titles — nothing to find on the film", titles: [] };

    for (const [blockId, titles] of byBlock) {
      await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=${blockId}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
      const blockSeconds = (ep.blocks.find((b) => b.id === blockId) || {}).seconds || 0;

      // a moment in this block with no title on screen, used as the empty band
      const edges = titles.map((t) => [t.in, t.out]);
      const blockOffset = (ep.blocks.slice(0, ep.blocks.findIndex((b) => b.id === blockId))).reduce((a, b) => a + (b.seconds || 0), 0);
      let gap = 0.05;
      const lastOut = Math.max(...edges.map((e) => e[1]));
      if (lastOut + 0.4 < blockSeconds) gap = lastOut + 0.4;
      else {
        const firstIn = Math.min(...edges.map((e) => e[0]));
        gap = firstIn > 0.5 ? firstIn - 0.3 : 0.02;
      }

      const gapGrayAt = async (t, tag) => {
        await page.evaluate((time) => {
          window.seekTo(time);
          document.getElementById("c").style.visibility = "hidden";
          document.getElementById("stage").style.visibility = "hidden";
          document.body.style.background = "#000";
        }, t);
        const g = path.join(tmpDir, `gap_${blockId}_${tag}.png`);
        await page.screenshot({ path: g, clip: { x: 0, y: BAND.y, width: BAND.w, height: BAND.h } });
        return grayFromPng(g);
      };

      for (const [ti, t] of titles.entries()) {
        // sampling: the first five titles of a block get three moments, the rest
        // two (25% and 75%), and a title shorter than half a second gets one —
        // two moments still catch a title cut in the middle or a fade that ends
        // early, and the cost stays inside a few minutes for a full episode
        const len = t.out - t.in;
        const moments = ti < 5
          ? [{ name: "entry", at: t.in + Math.min(0.5, len * 0.35) },
             { name: "middle", at: (t.in + t.out) / 2 },
             { name: "late", at: t.out - Math.min(0.35, len * 0.25) }]
          : len < 0.5
            ? [{ name: "middle", at: (t.in + t.out) / 2 }]
            : [{ name: "quarter", at: t.in + len * 0.25 }, { name: "three_quarters", at: t.in + len * 0.75 }];
        for (const m of moments) {
          if (m.at <= 0 || m.at >= blockSeconds) continue;
          const abs0 = +(blockOffset + m.at).toFixed(2);
          const key = filmSha + "|" + blockId + "|" + t.text + "|" + m.name + "|" + abs0;
          if (done.has(key)) { out.push(done.get(key)); continue; }
          await page.evaluate((time) => {
            window.seekTo(time);
            document.getElementById("c").style.visibility = "hidden";
            document.getElementById("stage").style.visibility = "hidden";
            document.body.style.background = "#000";
          }, m.at);
          const expPng = path.join(tmpDir, `exp_${blockId}_${Math.round(m.at * 1000)}.png`);
          await page.screenshot({ path: expPng, clip: { x: 0, y: BAND.y, width: BAND.w, height: BAND.h } });
          const expGray = await grayFromPng(expPng);
          /* The title's own rectangle, from the EXPECTED layer: that layer holds the
           * title and nothing else, so its ink box is the title's box. The band is wider
           * than the letters, and anything else drawn in it was counted as title ink
           * (222 px at a moment where a counter shared the screen — D-GLYPH-03). */
          const rect = titleBoxFromGray(expGray, BAND.w, BAND.h, INK_LEVEL);

          // the film's own absolute time
          const abs = blockOffset + m.at;
          const nowGray = await grayFromFilm(film, abs);
          // the empty band comes from just outside this title's own window, so the
          // plate under it is the same plate, a fraction of a second earlier
          /* the gap frame must show NO title (engine/title_ink.mjs gapMoment) */
          const gapAt = gapMoment(titles, t, blockSeconds);
          const gapAbs = blockOffset + gapAt;
          const gapGray = await grayFromFilm(film, gapAbs);
          const c = compare(expGray, nowGray, gapGray);
          // the height of the letters as drawn, from the expected layer's ink
          // rule 43 is about the VISIBLE GLYPH, so the height is the white line's
          // own ink box. The band also carries the gold rule and the gold line and
          // the rule's luminance (159) is above the ink threshold, so a whole-block
          // measurement reported 150px for an 84px white glyph. White #fff is 255,
          // the lightest gold in the gradient (#f0d47a) is 210, so 230 keeps the
          // white line alone. The block height is recorded for information only and
          // never decides anything.
          let top = -1, bottom = -1, bTop = -1, bBottom = -1;
          for (let y = 0; y < BAND.h; y++) {
            let anyInk = false, anyWhite = false;
            for (let x = 0; x < BAND.w; x += 2) {
              const g = expGray[y * BAND.w + x];
              if (g > INK_LEVEL) anyInk = true;
              if (g >= GLYPH_LEVEL) anyWhite = true;
              if (anyInk && anyWhite) break;
            }
            if (anyInk) { if (bTop < 0) bTop = y; bBottom = y; }
            if (anyWhite) { if (top < 0) top = y; bottom = y; }
          }
          /* Rule 43 asks how tall the VISIBLE GLYPH is. The white-line measure
           * above was written for a two-line title with a white top line; V6's
           * titles are gold only (D15), so on the film it found the thin gold
           * rule and reported 2px for a 76px word. The measure below takes the
           * tallest CLUSTER of gold ink rows: rows of a text line sit within a
           * few px of each other, while the rule is its own thin line above the
           * text and the plate's bright tan is far less dense per row. */
          /* measured against the same frame with no title, so a bright plate cannot
           * be counted as glyph (see engine/title_ink.mjs — an absolute threshold read
           * 140 px for a 100 px glyph over a bright band) */
          /* measure inside the title's rectangle when the renderer gave one */
          /* rect is already in band coordinates: it was measured on the band crop */
          const band = rect && rect.w > 0 && rect.h > 0
            ? { x: Math.max(0, rect.x), y: Math.max(0, rect.y), w: Math.min(BAND.w - rect.x, rect.w), h: Math.min(BAND.h - rect.y, rect.h) }
            : null;
          const crop = (g) => cropGray(g, BAND.w, BAND.h, band);
          const cn = crop(nowGray), cg = crop(gapGray);
          const goldMeasure = inkHeightFromDelta(cn.g, cg.g, cn.w, cn.h, DELTA_LEVEL ? { delta: DELTA_LEVEL } : {});
          const goldHeight = goldMeasure.height;
          const whiteHeight = top >= 0 ? bottom - top + 1 : null;
          /* The white-line measure reads the EXPECTED layer at an absolute
           * threshold, so a bright plate counts as glyph: on the cleanroom film it
           * reported 125 px while the film itself carries 104 px of ink (measured
           * on the frame at 1.1 s, 2 Jan 2027). The plate-cancelling measure is the
           * one that answers "how tall are the letters"; the absolute one is kept
           * only for a frame with no plate reference to subtract. */
          const inkHeight = goldMeasure.height != null ? goldMeasure.height : null;
          /* no plate frame to subtract means no measurement, not an absolute guess */
          const inkMeasure = goldMeasure.height != null ? "plate_delta" : "none";
          const blockHeight = bTop >= 0 ? bBottom - bTop + 1 : null;
          const row = { block: blockId, text: t.text, gold: t.gold || null, moment: m.name, at: +abs.toFixed(2),
            expected_ink_px: c.ink, coverage: c.ink ? +c.coverage.toFixed(3) : null, extra: +c.extra.toFixed(3),
            gold_coverage: c.gold_coverage == null ? null : +c.gold_coverage.toFixed(3),
            glyph_runs: c.glyph_runs ?? null, glyph_runs_widest_px: c.glyph_runs_widest_px ?? null,
            ink_height_px: inkHeight, ink_measure: inkMeasure, title_rect: rect, v: MEASURE_VERSION, block_height_px: blockHeight, film_sha: filmSha };
          out.push(row);
          try { fs.appendFileSync(journalPath, JSON.stringify(row) + "\n"); } catch {}
        }
      }
    }
  } catch (e) {
    return { result: "FAIL", detail: `the title check could not run: ${e.message.slice(0, 160)}`, titles: out };
  } finally {
    try { if (page) await page.close(); } catch {}
  }

  // a moment where the engine itself draws nothing cannot score; a title that
  // never draws ink at any of its three moments is the defect
  // the gate only prints a summary; when a person needs the table itself, this
  // writes every moment with its coverage next to the film's own out/.
  if (process.env.BASIRA_TITLE_DUMP) {
    try {
      const fs2 = await import("node:fs");
      fs2.writeFileSync(process.env.BASIRA_TITLE_DUMP, JSON.stringify(out, null, 1));
      console.error(`[titlecheck] wrote ${out.length} moments to ${process.env.BASIRA_TITLE_DUMP}`);
    } catch (e) { console.error(`[titlecheck] dump failed: ${e.message}`); }
  }
  const scored = out.filter((o) => o.coverage != null);
  const empty = out.filter((o) => o.coverage == null);
  if (!scored.length)
    return { result: "FAIL", titles: out, detail: `the engine draws no title at any measured moment (${empty.length} empty layers) — nothing to compare` };
  const worst = scored.reduce((a, b) => (b.coverage < a.coverage ? b : a), scored[0]);
  const dirtiest = scored.reduce((a, b) => (b.extra > a.extra ? b : a), scored[0]);
  const missing = scored.filter((o) => o.coverage < MIN_COVERAGE || (o.glyph_runs ?? 0) > 0);
  if (!out.length) return { result: "FAIL", detail: "no title moment could be measured", titles: [] };
  const emptyNote = empty.length ? ` · ${empty.length} moment(s) where the expected layer itself is empty (fade edges)` : "";
  if (missing.length)
    return { result: "FAIL", titles: out,
      detail: `${missing.length} of ${out.length} title moments are not on the film: ` +
        missing.slice(0, 3).map((o) => `"${o.text}" at ${o.at}s (${o.moment}) coverage ${o.coverage} < ${MIN_COVERAGE}`).join("; ") +
        ` · worst ${worst.coverage} (${worst.text} @ ${worst.at}s) · most stray ink ${dirtiest.extra}` };
  if (dirtiest.extra > MAX_STRAY)
    return { result: "FAIL", titles: out,
      detail: `ink appears where no title is expected: ${dirtiest.extra} of the band at ${dirtiest.at}s ("${dirtiest.text}") — the film does not match the expected layer` };
  return { result: "PASS", titles: out,
    detail: `${scored.length} scored title moments of ${out.length} across ${new Set(out.map((o) => o.block)).size} block(s) · worst coverage ${worst.coverage} ("${worst.text}" @ ${worst.at}s) · most stray ink ${dirtiest.extra}${emptyNote}` };
}
