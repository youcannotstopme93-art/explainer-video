#!/usr/bin/env node
/* A tool that sees half the ink answers confidently about half the picture.
 *
 * Positive: a white title and a gold keyword are both found. Negative: a plate with no
 * title yields no box. Independent review, 2 Jan 2027 — the tool masked one gold and was
 * blind to every white title.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const colours = JSON.parse(spawnSync("node", [path.join(ROOT, "bin/frame_ink_boxes.mjs"), "--colours"], { encoding: "utf8" }).stdout);
const has = (hex) => colours.some((c) => c.join(",") === hex);
t("the tool masks the title white", has("250,247,239"), JSON.stringify(colours));
t("and the keyword gold", has("240,212,122"));
t("and the element gold", has("216,184,80"));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ink-"));
const frame = (name, draw) => {
  const f = path.join(dir, name);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=#101010:s=1920x1080:r=30:d=1",
    "-vf", draw, "-frames:v", "1", "-pix_fmt", "rgb24", f]);
  return f;
};
const measure = (film, at = 0) => {
  const r = spawnSync("node", [path.join(ROOT, "bin/frame_ink_boxes.mjs"), film, String(at), "--json"], { encoding: "utf8" });
  const text = String(r.stdout || "");
  const i = text.indexOf("{");
  if (i < 0) return { error: String(r.stderr || "").slice(-160), rows: [] };
  try { return JSON.parse(text.slice(i)); } catch { return { error: "unreadable json", rows: [] }; }
};

const white = frame("white.png", "drawbox=x=200:y=800:w=900:h=90:color=#FAF7EF:t=fill");
let m = measure(white);
t("a white title is found", m && Array.isArray(m.boxes) && m.boxes.length >= 1, m ? JSON.stringify(m.boxes || m.error) : "no json");

const gold = frame("gold.png", "drawbox=x=200:y=800:w=900:h=90:color=#f0d47a:t=fill");
m = measure(gold);
t("a gold keyword is found", m && Array.isArray(m.boxes) && m.boxes.length >= 1, m ? JSON.stringify(m.boxes || m.error) : "no json");

const empty = frame("empty.png", "null");
m = measure(empty);
t("a frame with no ink yields no box", m && Array.isArray(m.boxes) && m.boxes.length === 0, m ? JSON.stringify(m.boxes || m.error) : "no json");

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
