#!/usr/bin/env node
/* The four rules that judge what is drawn measure the film, and say UNVERIFIED when
 * there is nothing to measure instead of passing.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS } from "./constitution_v2.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pixel-"));

const film = (name, draw) => {
  const f = path.join(dir, name);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=#101010:s=1920x1080:r=30:d=1", "-vf", draw, "-c:v", "libx264", "-pix_fmt", "yuv420p", f]);
  return f;
};
const epWith = (els) => ({ blocks: [{ id: "b01", audioStart: 0, seconds: 1, titles: [{ text: "x", in: 0, out: 0.9, rect: { x: 200, y: 800, w: 400, h: 90 }, lines: [{ x: 200, y: 800, w: 400, h: 90 }] }], elements: els }] });
const ctx = (f, ep) => ({ systemDir: ROOT, epDir: dir, outDir: dir, film: f, ep, rule: {} });

/* no elements: UNVERIFIED, never PASS */
{ const r = await CHECKS.check_title_element_no_overlap(ctx(null, { blocks: [{ id: "b01", titles: [{ text: "x", in: 0, out: 1 }], elements: [] }] }));
  t("TITLE_ELEMENT_NO_OVERLAP with no elements is UNVERIFIED", r.result === "UNVERIFIED", r.detail.slice(0, 80)); }
{ const r = await CHECKS.check_map_full_bleed(ctx(null, { blocks: [{ id: "b01", elements: [] }] }));
  t("MAP_FULL_BLEED with no map is UNVERIFIED", r.result === "UNVERIFIED", r.detail.slice(0, 80)); }
{ const r = await CHECKS.check_template_repetition(ctx(null, { blocks: [{ id: "b01", elements: [] }] }));
  t("TEMPLATE_NOT_REPEATED with no elements is UNVERIFIED", r.result === "UNVERIFIED", r.detail.slice(0, 80)); }

/* two boxes drawn apart: the rule measures them and passes */
const apart = film("apart.mp4", "drawbox=x=200:y=800:w=400:h=90:color=#FAF7EF:t=fill,drawbox=x=1200:y=300:w=400:h=90:color=#FAF7EF:t=fill");
{ const r = await CHECKS.check_title_element_no_overlap(ctx(apart, epWith([{ type: "number", rect: { x: 1200, y: 300, w: 400, h: 90 }, in: 0, out: 0.9 }])));
  t("two separate shapes pass the overlap rule", r.result === "PASS", r.detail.slice(0, 90)); }

/* one merged shape where two things are declared: the rule sees it */
const merged = film("merged.mp4", "drawbox=x=200:y=800:w=1400:h=90:color=#FAF7EF:t=fill");
{ const r = await CHECKS.check_no_line_crosses_speech(ctx(merged, epWith([{ type: "number", rect: { x: 1200, y: 300, w: 400, h: 90 }, in: 0, out: 0.9 }])));
  t("one shape where two are declared fails the line rule", r.result === "FAIL" && /merged/.test(r.detail), r.detail.slice(0, 110)); }

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
