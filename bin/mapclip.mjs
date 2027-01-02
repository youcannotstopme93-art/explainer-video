// Render a short map clip through the real engine path, then pull three frames.
//   node bin/mapclip.mjs [outFile] [seconds]
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
const outFile = path.resolve(process.argv[2] || "/tmp/map_test.mp4");
const seconds = Number(process.argv[3] || 5);
const FPS = 30;
const framesDir = "/tmp/mapframes";
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

const extraFlag = process.argv[5] && !process.argv[5].startsWith("/") ? process.argv[5] : null;
const projectDir = path.resolve(extraFlag ? (process.argv[6] || SYSTEM) : (process.argv[5] || SYSTEM));
const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir });
const browser = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const plate = process.argv[4] || null;
const q = [];
if (plate) q.push(`plate=${encodeURIComponent(plate)}`);
q.push(`duration=${seconds}`);
if (extraFlag) q.push(extraFlag);
const url = `http://127.0.0.1:${port}/engine/maptest.html?` + q.join("&");
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });

const n = Math.round(seconds * FPS);
for (let i = 0; i < n; i++) {
  const t = i / FPS;
  await page.evaluate((time) => window.drawAt(time), t);
  await page.screenshot({ path: path.join(framesDir, `f_${String(i).padStart(5, "0")}.png`),
    clip: { x: 0, y: 0, width: 1920, height: 1080 } });
}
await browser.close(); server.close();

await new Promise((res, rej) => {
  const p = spawn("ffmpeg", ["-y", "-v", "error", "-framerate", String(FPS), "-i", path.join(framesDir, "f_%05d.png"),
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", outFile], { stdio: "inherit" });
  p.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`))));
});
console.log(`wrote ${outFile} · ${n} frames · ${seconds}s @ ${FPS}fps`);
