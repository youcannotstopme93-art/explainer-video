#!/usr/bin/env node
/* Is the face on the FRAME the title face? Measured on pixels, with a control.
 *
 *   node bin/title_face_on_frame.mjs <episodeDir> <blockId> <filmFrame.png> <t>
 *
 * The film frame gives the gold glyph mask. The same page, same stylesheet, same
 * size and same moment gives the expected mask — once with the engine's own
 * title face and once with the face deliberately swapped for another one in the
 * repo. If the film matches the title face and does not match the control, the
 * frame is drawn with the title face. A single mask that matches nothing would
 * prove nothing; the control is what makes this an instrument.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");
const [epDirArg, blockId, filmPng, tArg] = process.argv.slice(2);
const epDir = path.resolve(epDirArg || ".");
const t = Number(tArg || 2);
const BAND = { x: 0, y: 680, w: 1920, h: 320 };
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
const { TITLE_FONT } = await import(path.join(SYSTEM, "engine/title_font.js"));

const grayBand = (png) => {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", png, "-vf", `crop=${BAND.w}:${BAND.h}:${BAND.x}:${BAND.y}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(String(r.stderr).slice(-300));
  return r.stdout;
};
/* gold ink: warm, clearly above the plate. The plate is blue-grey sea and rock,
 * so a warm mask isolates the title's own gradient in every source. */
function goldMask(rgb, w, h) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    m[i] = r > 140 && g > 95 && r > b + 45 && g >= b ? 1 : 0;
  }
  return m;
}
const iou = (a, b) => {
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; }
  return u ? +(i / u).toFixed(4) : 0;
};

const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: epDir });
const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const page = await br.newPage({ viewport: { width: 1920, height: 1080 } });
const out = { block: blockId, t, face: TITLE_FONT.family, size: TITLE_FONT.size };
try {
  await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=${blockId}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  const shoot = async (tag) => {
    await page.evaluate((time) => {
      window.seekTo(time);
      document.getElementById("c").style.visibility = "hidden";
      document.getElementById("stage").style.visibility = "hidden";
      document.body.style.background = "#000";
    }, t);
    await page.waitForTimeout(120);
    const p = `/tmp/face_${tag}.png`;
    await page.screenshot({ path: p, clip: { x: BAND.x, y: BAND.y, width: BAND.w, height: BAND.h } });
    return goldMask(grayBand(p), BAND.w, BAND.h);
  };
  const onFace = await shoot("title_face");
  /* The control has to change what the canvas DRAWS, not a CSS variable: a canvas
   * does not inherit CSS, so setting --title-font moved nothing and the "control"
   * came back identical to the title face (both 0.9963). The control now serves a
   * different font file for the title face's URL and reloads the page, so the
   * expected layer is drawn with Cairo and the comparison means something. */
  await page.route("**/noto-kufi-arabic.ttf*", (route) =>
    route.fulfill({ path: path.join(SYSTEM, "assets", "fonts", "cairo.ttf"), contentType: "font/ttf" }));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  const onControl = await shoot("control_cairo");

  const film = goldMask(grayBand(filmPng), BAND.w, BAND.h);
  const count = (m) => m.reduce((a, v) => a + v, 0);
  out.inkPixels = { film: count(film), titleFace: count(onFace), control: count(onControl) };
  out.iou = { "film vs title face": iou(film, onFace), "film vs control (Cairo)": iou(film, onControl) };
  out.verdict = out.iou["film vs title face"] > 0.85 && out.iou["film vs title face"] > out.iou["film vs control (Cairo)"] + 0.15
    ? `PASS — the frame is drawn with ${TITLE_FONT.family}; the control face does not match it`
    : "FAIL — the frame does not match the title face, or the control matches it too";
  console.log(JSON.stringify(out, null, 2));
} finally {
  await br.close();
  server.close();
}
