#!/usr/bin/env node
/* measure_titles_on_film_tests — the title measurement must come from the film.
 *
 * Independent review, 2 Jan 2027: bin/measure_build.mjs reported "b01 title 0/1
 * drew nothing" for a film that plainly draws both titles. It was reading the
 * renderer's DOM (#titles .tt, then a Range over .w and .g) and engine/block.html
 * draws every title line on a canvas, so there were no text nodes to measure.
 *
 * Positive: projects/second_test — both titles measured, from the film, with
 * boxes inside the frame.
 * Negative: the same project with a black film — nothing is measured, and the
 * stage says so instead of falling back to the DOM.
 * Adversarial: the DOM still declares two titles in the black-film copy. A tool
 * that reads the DOM would answer 2/2; this one must answer 0/2.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
let pass = 0, fail = 0;
const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
const run = (ep) => spawnSync("node", [path.join(ROOT, "bin", "measure_build.mjs"), ep, "--force"], { cwd: ROOT, encoding: "utf8", timeout: 110000 });

/* 1 · positive: the second project's two titles are measured on its film */
const epDir = path.join(ROOT, "projects", "second_test");
const epFile = path.join(epDir, "episode.json");
const before = fs.readFileSync(epFile, "utf8");
const r = run(epDir);
const ep = JSON.parse(fs.readFileSync(epFile, "utf8"));
const titles = (ep.blocks || []).flatMap((b) => b.titles || []);
ok("the measure stage runs", r.status === 0, (r.stderr || "").slice(-200));
ok("every title is measured", titles.length > 0 && titles.every((t) => (t.lines || []).length > 0),
  titles.map((t) => `${t.text}:${(t.lines || []).length}`).join(" "));
ok("the measurement says it came from the film", titles.every((t) => t.measured_on === "film"),
  titles.map((t) => String(t.measured_on)).join(","));
ok("the boxes lie inside the frame", titles.every((t) => t.rect && t.rect.x >= 0 && t.rect.y >= 0 && t.rect.x + t.rect.w <= (ep.width || 1920) && t.rect.y + t.rect.h <= (ep.height || 1080)),
  JSON.stringify(titles.map((t) => t.rect)));
fs.writeFileSync(epFile, before);

/* 2 · negative + adversarial: the same project, a black film, the same declared titles */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "measure-black-"));
/* the film's name is the episode's own, and the copied episode must not carry a
 * measurement from another film: a stale line box is exactly the defect the
 * measurement exists to catch */
const epCopy = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const filmName = epCopy.fileName || "episode.mp4";
for (const b of epCopy.blocks || []) for (const t of b.titles || []) { delete t.lines; delete t.rect; delete t.measured_on; delete t.measured_at; }
fs.mkdirSync(path.join(dir, "out"), { recursive: true });
fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify(epCopy, null, 1));
const film = path.join(dir, "out", filmName);
const mk = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=1920x1080:d=11", "-pix_fmt", "yuv420p", "-y", film], { encoding: "utf8" });
ok("a black film was built for the negative case", mk.status === 0 && fs.existsSync(film), (mk.stderr || "").slice(-160));
const r2 = run(dir);
const ep2 = JSON.parse(fs.readFileSync(path.join(dir, "episode.json"), "utf8"));
const titles2 = (ep2.blocks || []).flatMap((b) => b.titles || []);
ok("the declared titles are still in the project", titles2.length === titles.length, `${titles2.length} vs ${titles.length}`);
ok("a film with no ink measures no title line", titles2.every((t) => !(t.lines || []).length),
  JSON.stringify(titles2.map((t) => (t.lines || []).length)));
ok("the stage says the title drew nothing on the film", /drew nothing on the film/.test(`${r2.stderr}${r2.stdout}`), (r2.stderr || "").slice(-200));
ok("no measurement claims the DOM as its source", titles2.every((t) => t.measured_on !== "dom"),
  JSON.stringify(titles2.map((t) => t.measured_on)));
fs.rmSync(dir, { recursive: true, force: true });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
