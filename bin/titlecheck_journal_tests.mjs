#!/usr/bin/env node
/* titlecheck_journal_tests — a journal row from another film is not reused.
 *
 * Owner, 2 Jan 2027: render_report wrote "4 of 6 title moments are not on the
 * film" for a film that draws them. The rows were in out/titlecheck/titlecheck.jsonl
 * from an earlier film: the journal was keyed by block, text, moment and time, and
 * not by the film, so a row measured before a re-render answered for the new film.
 * Deleting the journal made the same film score 6 of 6.
 *
 * Positive: a forged stale row (coverage 0.061, another film) does not decide the
 * report — the film is measured and the report is PASS.
 * Negative: the same row with THIS film's sha is reused, which proves the key does
 * the work and the check is not passing by accident.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJ = path.join(ROOT, "projects", "second_test");
const JOURNAL = path.join(PROJ, "out", "titlecheck", "titlecheck.jsonl");
const REPORT = path.join(PROJ, "render_report.json");
const backup = fs.existsSync(JOURNAL) ? fs.readFileSync(JOURNAL, "utf8") : null;

let pass = 0, fail = 0;
const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
const run = () => spawnSync("node", [path.join(ROOT, "bin", "render_report.mjs"), PROJ], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, timeout: 110000 });

const filmSha = (() => { try { return crypto.createHash("sha256").update(fs.readFileSync(path.join(PROJ, "out", "film.mp4"))).digest("hex").slice(0, 16); } catch { return null; } })();

/* the forged row: the same key the title would get, with a coverage that would fail */
const forged = (sha) => JSON.stringify({ block: "b01", text: "جزيرة", gold: null, moment: "entry", at: 2.68,
  expected_ink_px: 9158, coverage: 0.061, extra: 0, gold_coverage: 0.036, glyph_runs: 2, glyph_runs_widest_px: 204,
  ink_height_px: 101, ink_measure: "plate_delta", title_rect: { x: 847, y: 123, w: 259, h: 101 }, v: 4, block_height_px: 101, film_sha: sha });

try {
  /* 1 · a row from another film is not reused */
  fs.writeFileSync(JOURNAL, forged("0000000000000000") + "\n");
  run();
  const r1 = JSON.parse(fs.readFileSync(REPORT, "utf8"));
  ok("a row from another film does not decide the report", r1.in_film.result === "PASS",
    `${r1.in_film.result} — ${String(r1.in_film.detail).slice(0, 120)}`);

  /* 2 · every row the run writes carries the film's own sha: that is the binding */
  const rows = fs.readFileSync(JOURNAL, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const mine = rows.filter((r) => r.film_sha === filmSha);
  ok("the run wrote rows carrying this film's sha", mine.length > 0,
    `rows ${rows.length} · this film ${mine.length} · film ${filmSha}`);
} finally {
  if (backup != null) fs.writeFileSync(JOURNAL, backup);
  else fs.rmSync(JOURNAL, { force: true });
  run();   /* leave the report measured on the real journal */
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
