#!/usr/bin/env node
/* What the browser itself says about the title face — read from the live
 * document, not inferred from CSS text.
 *
 *   node bin/font_dom_proof.mjs <episodeDir> <blockId>
 *
 * Answers three things and prints them as text:
 *   · is a face named NotoKufiX actually loaded, at weight 900, from which file;
 *   · what does the title element's own computed style say;
 *   · is that face really the one drawing the glyphs (a wrong family name falls
 *     back to a default face, and the measured width then differs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");
const epDir = path.resolve(process.argv[2] || ".");
const blockId = process.argv[3] || "t01";
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
const { TITLE_FONT } = await import(path.join(SYSTEM, "engine/title_font.js"));

const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: epDir });
const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const page = await br.newPage({ viewport: { width: 1920, height: 1080 } });
try {
  await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=${blockId}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  await page.waitForTimeout(300);

  const out = await page.evaluate(async ({ size, weight, family }) => {
    const fonts = [...document.fonts].map((f) => ({
      family: f.family.replace(/["']/g, ""), weight: f.weight, style: f.style, status: f.status,
    }));
    const ttf = performance.getEntriesByType("resource")
      .map((r) => r.name).filter((n) => /\.(ttf|otf|woff2?)$/i.test(n));
    const el = document.querySelector("#titles .tt");
    const cs = el ? getComputedStyle(el) : null;
    // is the face really drawing? a family that does not exist falls back, and
    // the width of the same string then differs from the real face's width.
    const canvas = document.createElement("canvas").getContext("2d");
    const probe = "سنة 1588 وايت جرّب";
    canvas.font = `${weight} ${size}px ${family}`;
    const wReal = canvas.measureText(probe).width;
    canvas.font = `${weight} ${size}px NoSuchFamilyZZZ`;
    const wFallback = canvas.measureText(probe).width;
    return {
      checks: {
        [`document.fonts.check("${weight} ${size}px ${family}")`]: document.fonts.check(`${weight} ${size}px ${family}`),
        [`document.fonts.check("900 109px ${family}")`]: document.fonts.check(`900 109px ${family}`),
      },
      fontsLoaded: fonts,
      fontFiles: ttf,
      title: el ? {
        text: el.textContent.trim(),
        fontFamily: cs.fontFamily,
        fontWeight: cs.fontWeight,
        fontSize: cs.fontSize,
        fontVariationSettings: cs.fontVariationSettings,
        color: cs.color,
        inlineSize: el.style.fontSize,
      } : null,
      titleCount: document.querySelectorAll("#titles .tt").length,
      widthWithFace: +wReal.toFixed(2),
      widthWithFallback: +wFallback.toFixed(2),
      faceIsDrawing: Math.abs(wReal - wFallback) > 0.5,
    };
  }, { size: TITLE_FONT.size, weight: TITLE_FONT.weight, family: TITLE_FONT.family });

  console.log(JSON.stringify(out, null, 2));
} finally {
  await br.close();
  server.close();
}
