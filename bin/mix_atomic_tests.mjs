#!/usr/bin/env node
/* mix_atomic_tests — the failures that cost evidence must be refused, not hoped against.
 *
 * Five negative cases, each with a known-bad input and a required refusal:
 *  1. a mix run killed mid-way leaves the previous mix and report exactly as they
 *     were, and leaves no .tmp file behind  (the run that lost audio_report.json)
 *  2. resuming from a premaster with no recorded fingerprint -> refused
 *  3. resuming from a premaster whose fingerprint does not match -> refused
 *  4. the encode gate handed the historical un-limited mix -> refused
 *  5. the encode gate handed a mix whose recorded chain has no alimiter -> refused
 *
 * Exit 0 when every case is refused for the stated reason, 1 otherwise.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
/* the episode this test builds its throwaway project from; override it to prove the
 * guard below refuses a project that never reaches the gate */
const EPISODE = process.env.MIX_TEST_EPISODE || path.join(ROOT, "projects", "roanoke_v6", "episode.json");
const results = [];
const rec = (name, pass, detail) => { results.push({ name, pass, detail }); console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${detail}`); };

/* ---- 1. killed run ------------------------------------------------------- */
{
  /* a self-contained project: a test that depends on /tmp/v6f from an earlier
   * run fails on a clean machine for a reason that is not the code */
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), "killed-"));
  fs.mkdirSync(path.join(proj, "out"), { recursive: true });
  fs.copyFileSync(EPISODE, path.join(proj, "episode.json"));
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:a", "aac", path.join(proj, "out/mix.m4a")]);
  const mix = path.join(proj, "out/mix.m4a");
  const before = fs.existsSync(mix) ? sha256(mix) : null;
  const beforeTmp = fs.readdirSync(path.join(proj, "out")).filter((f) => f.endsWith(".tmp"));
  spawnSync("timeout", ["8", "node", "bin/mix.mjs", proj], { cwd: ROOT, encoding: "utf8" });
  const after = fs.existsSync(mix) ? sha256(mix) : null;
  const afterTmp = fs.readdirSync(path.join(proj, "out")).filter((f) => f.endsWith(".tmp"));
  rec("killed run keeps the previous mix", before !== null && before === after,
    `sha before ${String(before).slice(0, 12)}… after ${String(after).slice(0, 12)}…`);
  rec("killed run leaves no .tmp file", afterTmp.length === 0,
    `${afterTmp.length} tmp file(s)${afterTmp.length ? ": " + afterTmp.join(", ") : ""} (before: ${beforeTmp.length})`);
  fs.rmSync(proj, { recursive: true, force: true });
}

/* ---- 2 and 3. resume refusals ------------------------------------------- */
{
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "resume-"));
  fs.mkdirSync(path.join(d, "out/audio"), { recursive: true });
  const r2 = spawnSync("node", ["bin/mix_master.mjs", d], { cwd: ROOT, encoding: "utf8" });
  rec("resume without a recorded fingerprint is refused", r2.status !== 0 && /no recorded premaster fingerprint/.test(r2.stderr),
    `exit ${r2.status} · ${r2.stderr.trim().slice(0, 90)}`);

  const pre = path.join(d, "out/audio/mix_premaster.wav");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", pre]);
  fs.writeFileSync(path.join(d, "out/audio/stage_premaster.json"),
    JSON.stringify({ premaster: "out/audio/mix_premaster.wav", sha256: "0".repeat(64), bytes: 1, seconds: 2 }));
  const r3 = spawnSync("node", ["bin/mix_master.mjs", d], { cwd: ROOT, encoding: "utf8" });
  rec("resume on a different premaster is refused", r3.status !== 0 && /fingerprint mismatch/.test(r3.stderr),
    `exit ${r3.status} · ${r3.stderr.trim().slice(0, 90)}`);
  fs.rmSync(d, { recursive: true, force: true });
}

/* ---- 4 and 5. encode gate ------------------------------------------------ */
{
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"));
  fs.mkdirSync(path.join(d, "out"), { recursive: true });
  fs.copyFileSync(EPISODE, path.join(d, "episode.json"));
  /* The encode gate can only be tested by a run that reaches it. The episode's
   * materials live beside it, and a copy without them dies in coverage before the
   * gate: that is why these two cases never proved anything. Symlink them — the
   * test needs the paths to resolve, not a second copy of 4 GB of stock. */
  { const src = path.dirname(EPISODE);
    for (const sub of ["media", "assets"]) {
      const from = path.join(src, sub);
      if (fs.existsSync(from)) { try { fs.symlinkSync(from, path.join(d, sub)); } catch {} }
    }
    for (const f of ["sfx-cues.json", "plate_letters.json", "documented_labels.json"]) {
      const from = path.join(src, f);
      if (fs.existsSync(from)) { try { fs.copyFileSync(from, path.join(d, f)); } catch {} }
    }
    for (const f of fs.readdirSync(src).filter((x) => /^words_aligned.*\.json$/i.test(x))) {
      try { fs.copyFileSync(path.join(src, f), path.join(d, f)); } catch {}
    }
  }
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=640x360:r=30:d=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", path.join(d, "out/master.mp4")]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:a", "aac", path.join(d, "out/mix.m4a")]);
  const mixSha = sha256(path.join(d, "out/mix.m4a"));

  /* The two cases below can only measure the gate if the run reaches it. A broken
   * episode makes the run die in episode.json preflight first, and then a missing
   * gate sentence looks like a gate defect when it is a data defect: that is how
   * this test read 4/6 for weeks while the gate was fine. So say which one it is. */
  const pre = spawnSync("node", ["bin/basira.mjs", d, "--only=encode"], { cwd: ROOT, encoding: "utf8" });
  const preMsg = `${pre.stdout}\n${pre.stderr}`;
  const preflightBroke = /episode\.json preflight failed/.test(preMsg);
  rec("the gate's test project gets past episode preflight",
    !preflightBroke,
    preflightBroke
      ? `episode preflight refused the run, so the gate below is untested: ${(preMsg.match(/preflight failed:[\s\S]{0,160}/) || ["(no text)"])[0].replace(/\n/g, " ")}`
      : "reached the encode gate");

  // 4: the historical state — a mix on disk and no report that matches it
  const r4 = spawnSync("node", ["bin/basira.mjs", d, "--only=encode"], { cwd: ROOT, encoding: "utf8" });
  const msg4 = `${r4.stdout}\n${r4.stderr}`;
  /* the refusal has to be the gate's own sentence. A crash also exits non-zero,
     and a test that accepts a stack trace proves nothing about the gate. */
  const own4 = /Error: encode: (out\/mix\.m4a has no audio_report\.json|out\/mix\.m4a is not the mix in audio_report\.json|the mix on disk carries no recorded chain)/.test(msg4);
  rec("gate refuses a mix with no matching report", r4.status !== 0 && own4,
    `exit ${r4.status} · own message ${own4 ? "yes" : "NO"} · ${(msg4.match(/Error: encode: [^\n]*/) || ["(none)"])[0].slice(0, 100)}`);

  // 5: a report that matches the file but records a chain without the limiter
  fs.writeFileSync(path.join(d, "out/audio_report.json"),
    JSON.stringify({ mix: { file: "out/mix.m4a", sha256: mixSha, chain: "loudnorm=I=-16:TP=-1.5:LRA=11:linear=true" } }, null, 1));
  const r5 = spawnSync("node", ["bin/basira.mjs", d, "--only=encode"], { cwd: ROOT, encoding: "utf8" });
  const msg5 = `${r5.stdout}\n${r5.stderr}`;
  const own5 = /Error: encode: the measured mix was made without the limiter/.test(msg5);
  rec("gate refuses a mix made without the limiter", r5.status !== 0 && own5,
    `exit ${r5.status} · own message ${own5 ? "yes" : "NO"} · ${(msg5.match(/Error: encode: [^\n]*/) || ["(none)"])[0].slice(0, 100)}`);
  fs.rmSync(d, { recursive: true, force: true });
}

console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
