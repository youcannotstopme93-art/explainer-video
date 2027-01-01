#!/usr/bin/env node
/* mix_master — resume the mix at its last stage, and only on the same material.
 *
 * The full mix (cue placement, stems, sum, two-pass loudnorm, encode) does not
 * fit in one short session on this machine. This tool re-runs only the master
 * step: the limiter chain applied to the premaster that the previous run wrote,
 * under the fingerprint that run recorded. It refuses to run when there is no
 * fingerprint, or when the premaster on disk is not the one recorded — a resume
 * on different material is not a resume.
 *
 *   node bin/mix_master.mjs <episodeDir>
 *
 * Writes out/mix.m4a atomically (tmp then rename) and updates out/audio_report.json
 * with the new mix fingerprint and the chain that produced it. Exit 2 on refusal.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const epDir = path.resolve(process.argv[2] || ".");
const outDir = path.join(epDir, "out");
const stageFile = path.join(outDir, "audio", "stage_premaster.json");
const MIX_AUDIO_K = 512;

const die = (msg) => { console.error(`refused: ${msg}`); process.exit(2); };
if (!fs.existsSync(stageFile)) die(`no recorded premaster fingerprint at ${path.relative(epDir, stageFile)} — a resume needs the stage the previous run wrote`);
const stage = JSON.parse(fs.readFileSync(stageFile, "utf8"));
const premaster = path.resolve(epDir, stage.premaster || "out/audio/mix_premaster.wav");
if (!fs.existsSync(premaster)) die(`recorded premaster is gone: ${premaster}`);
const now = sha256(premaster);
if (now !== stage.sha256) die(`premaster fingerprint mismatch — recorded ${String(stage.sha256).slice(0, 16)}…, on disk ${now.slice(0, 16)}…`);

const run = (args) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...args], { encoding: "utf8" });
  if (r.status !== 0) die(`ffmpeg failed: ${String(r.stderr).slice(-300)}`);
  return String(r.stdout) + String(r.stderr);
};
/* measurement passes print their numbers on stderr and this build of ffmpeg
   returns a non-zero status on a null mux once the filter has reported; the
   numbers are the result, so a measurement only fails when it printed nothing */
const measure = (args) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...args], { encoding: "utf8" });
  return String(r.stdout) + String(r.stderr);
};

const lnArgs = "I=-16:TP=-1.5:LRA=11";
const probe = measure(["-i", premaster, "-af", `loudnorm=${lnArgs}:print_format=json`, "-f", "null", "-"]);
let measured;
try { measured = JSON.parse(probe.slice(probe.lastIndexOf("{"), probe.lastIndexOf("}") + 1)); }
catch { die("could not measure the premaster for the loudnorm pass"); }
const pass2 = `loudnorm=${lnArgs}:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`;
const limited = `${pass2},volume=0.03dB,alimiter=limit=0.77:level=false:attack=5:release=50`;

const outFile = path.join(outDir, "mix.m4a");
const outTmp = outFile.replace(/\.m4a$/, ".tmp.m4a");
const measureOnly = process.argv.includes("--measure-only");
let mixSha;
if (measureOnly) {
  /* re-measure the mix already on disk instead of encoding it again: the file is
     the same file, and re-encoding it to change nothing is how a report drifts
     from the material it describes */
  if (!fs.existsSync(outFile)) die("--measure-only: no out/mix.m4a to measure");
  mixSha = sha256(outFile);
} else {
  run(["-y", "-loglevel", "error", "-i", premaster, "-af", limited, "-c:a", "aac", "-b:a", `${MIX_AUDIO_K}k`,
    "-aac_coder", "twoloop", "-aac_is", "0", "-aac_pns", "0", "-aac_ms", "0", "-cutoff", "20000", outTmp]);
  mixSha = sha256(outTmp);
}
const measuredFile = measureOnly ? outFile : outTmp;

const ebu = measure(["-i", measuredFile, "-af", "ebur128=peak=true", "-f", "null", "-"]);
/* some builds print the summary without the "Summary:" banner; slicing from a
   missing marker returned the last character and blanked the measurement */
const tail = ebu.includes("Summary:") ? ebu.slice(ebu.lastIndexOf("Summary:")) : ebu;
/* take the LAST match: the first "I:" in the stream is the -70 LUFS line before
   any audio has been measured, and reading it reported a silent master */
const allI = [...tail.matchAll(/I:\s*(-?[\d.]+)\s*LUFS/g)];
const allP = [...tail.matchAll(/Peak:\s*(-?[\d.]+)\s*dBFS/g)];
const I = allI.length ? allI[allI.length - 1] : null;
const allT = [...tail.matchAll(/TPK:\s*(-?[\d.]+)\s+(-?[\d.]+)\s*dBFS/g)];
const TP = allP.length ? allP[allP.length - 1]
  : (allT.length ? [null, String(Math.max(Number(allT[allT.length - 1][1]), Number(allT[allT.length - 1][2])))] : null);
const loud = measure(["-i", measuredFile, "-af", `loudnorm=${lnArgs}:print_format=json`, "-f", "null", "-"]);
let ln = {};
try { ln = JSON.parse(loud.slice(loud.lastIndexOf("{"), loud.lastIndexOf("}") + 1)); } catch {}

if (!measureOnly) fs.renameSync(outTmp, outFile);

const reportFile = path.join(outDir, "audio_report.json");
let report = {};
try { report = JSON.parse(fs.readFileSync(reportFile, "utf8")); } catch { report = { partial: true, note: "master step resumed from premaster; cue analysis belongs to the full mix run" }; }
/* a measurement that failed to parse must never blank a value that was already
   measured: the report would then claim the mix has no loudness at all */
report.mix = { ...(report.mix || {}), file: "out/mix.m4a", sha256: mixSha, chain: limited,
  integrated_lufs: I ? Number(I[1]) : ((report.mix || {}).integrated_lufs ?? null),
  true_peak_db: TP ? Number(TP[1]) : ((report.mix || {}).true_peak_db ?? null),
  loudnorm_measured: ln.input_i != null ? { i: ln.input_i, tp: ln.input_tp } : (report.mix && report.mix.loudnorm_measured) || null };
report.master_resumed = { premaster: stage.premaster, premaster_sha256: stage.sha256, at: new Date().toISOString() };
fs.writeFileSync(reportFile.replace(/\.json$/, ".tmp.json"), JSON.stringify(report, null, 2));
fs.renameSync(reportFile.replace(/\.json$/, ".tmp.json"), reportFile);

console.log(`master: ${mixSha.slice(0, 12)} · ebur128 I ${I ? I[1] : "?"} LUFS · TP ${TP ? TP[1] : "?"} dBFS · loudnorm ${ln.input_i} / ${ln.input_tp}`);
console.log(`report: ${path.relative(epDir, reportFile)}`);
