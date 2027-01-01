#!/usr/bin/env node
/* The title face must be loaded before anything is drawn.
 *
 * A canvas does not wait for a web font: drawn too early it silently falls back
 * and the title changes shape. This test drives both cases against the real
 * renderer — the face present, and the face refused — and reads what the page
 * says about it.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE = path.join(ROOT, "projects", "_fixtures", "roanoke_sample");
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const { TITLE_FONT } = await import(path.join(ROOT, "engine", "title_font.js"));
const FACE = `${TITLE_FONT.weight} ${TITLE_FONT.size}px ${TITLE_FONT.family}`;

let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };

const { server, port } = await startServer({ systemRoot: ROOT, projectDir: FIXTURE });
const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
try {
  /* 1 · the face is there */
  const p1 = await br.newPage({ viewport: { width: 1920, height: 1080 } });
  const log1 = [];
  p1.on("console", (m) => log1.push(m.text()));
  await p1.goto(`http://127.0.0.1:${port}/engine/block.html?block=b01`, { waitUntil: "networkidle" });
  await p1.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  const r1 = await p1.evaluate((face) => {
    const c = document.createElement("canvas").getContext("2d");
    const T = "سنة 1588";
    c.font = face; const cw = c.measureText(T).width;
    c.font = `400 ${face.split(" ")[1]} NoSuchFaceZZ`; const fw = c.measureText(T).width;
    return { check: document.fonts.check(face), canvasWidth: +cw.toFixed(2), fallbackWidth: +fw.toFixed(2) };
  }, FACE);
  ok(`the face is ready: document.fonts.check("${FACE}")`, r1.check === true, r1);
  ok("and the canvas measures the real face, not a fallback", Math.abs(r1.canvasWidth - r1.fallbackWidth) > 20, r1);
  ok("the page does not report a missing face", !log1.some((l) => /TITLE FACE NOT READY/.test(l)), log1);
  await p1.close();

  /* 2 · the face is refused: the page must say so instead of drawing a fallback */
  const p2 = await br.newPage({ viewport: { width: 1920, height: 1080 } });
  const log2 = [];
  p2.on("console", (m) => log2.push(m.text()));
  await p2.route("**/*.ttf", (route) => (route.request().url().includes("noto-kufi") ? route.abort() : route.continue()));
  await p2.goto(`http://127.0.0.1:${port}/engine/block.html?block=b01`, { waitUntil: "load" });
  await p2.waitForTimeout(2500);
  ok("with the face refused the page reports TITLE FACE NOT READY", log2.some((l) => /TITLE FACE NOT READY/.test(l)), log2.slice(-5));
  await p2.close();
} finally { await br.close(); server.close(); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
