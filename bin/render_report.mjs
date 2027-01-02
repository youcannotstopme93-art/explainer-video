#!/usr/bin/env node
/* The render writes the title measurement; the gate reads it.
 *
 *   node bin/render_report.mjs <episodeDir> [--json]
 *
 * Independent review, 2 Jan 2027: the gate computed this report when it was missing and
 * was told (rightly) not to write it, so a project could have a film and no measurement.
 * The measurement belongs to the render, and this is the command that makes it.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { titlesInFilm } from "./titlecheck.mjs";
import { bindReport } from "../engine/render_report_binding.mjs";
import { measurementDigest } from "../engine/gate_journal.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const epDir = path.resolve(process.argv[2] || ".");
const asJson = process.argv.includes("--json");
const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const film = path.join(epDir, "out", ep.fileName || "episode.mp4");
if (!fs.existsSync(film)) { console.error(`no film at ${path.relative(SYSTEM, film)} — render it first`); process.exit(2); }

/* reading the system is a decision: the two files it needs are on the reviewed list */
const sys = { systemDir: SYSTEM };
const cfg = JSON.parse(systemReadSync(sys, "config.json"));
const doc = JSON.parse(systemReadSync(sys, "config/constitution.json"));
const tRule = (doc.rules || []).find((r) => r.id === "TITLE_IN_FILM") || {};

let srv = null, br = null, report = null;
try {
  srv = await startServer({ systemRoot: SYSTEM, projectDir: epDir, port: 0 });
  br = await launch({ playwrightPath: cfg.playwrightPath, chromePath: cfg.chromePath });
  const tmpDir = path.join(epDir, "out", "titlecheck");
  fs.mkdirSync(tmpDir, { recursive: true });
  const inFilm = await titlesInFilm({ film, epDir, systemDir: SYSTEM, ep, browser: br, port: srv.port, tmpDir,
    thresholds: tRule.threshold || {} });
  report = bindReport({ in_film: inFilm }, { code: measurementDigest(SYSTEM), film: sha256(film) });
  fs.writeFileSync(path.join(epDir, "render_report.json"), JSON.stringify(report, null, 1));
  if (asJson) console.log(JSON.stringify({ film: sha256(film), result: inFilm.result, detail: inFilm.detail, titles: (inFilm.titles || []).length }, null, 1));
  else console.log(`render report written: ${inFilm.result} — ${String(inFilm.detail).slice(0, 90)}`);
  process.exit(0);
} catch (e) {
  console.error(`render report could not be measured: ${e.message}`);
  process.exit(1);
} finally {
  try { await br?.close(); } catch {}
  try { await srv?.close?.(); } catch {}
}
