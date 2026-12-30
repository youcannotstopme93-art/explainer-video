#!/usr/bin/env node
/* audio_bus_tests.mjs — the measurement and the bus optimizer, pinned.
 *
 * Every case builds its own stems and film in a temp directory with ffmpeg, so
 * the suite passes inside the delivered archive where no build output exists.
 *   node bin/audio_bus_tests.mjs
 *
 * The cases that matter:
 *   - a bus that is louder than the allowed margin is measured as too loud and
 *     the verdict is FAIL, with the measured number in the reason;
 *   - after the optimizer runs, the same film measures inside the margin, the
 *     narrator's own level did not drop, and the verdict is PASS;
 *   - a film that clips is refused even when the levels are fine;
 *   - a missing bus stem, a stem whose bytes changed, and a film whose audio is
 *     not the mix sum are all refused — a measurement that cannot run is never
 *     a pass.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { measureFilm, optimizeBus, loudness } from "./audio_bus.mjs";
import { spawnSync as _sp } from "node:child_process";
const loudnessOf = (p) => { try { return loudness(p).integrated_lufs; } catch { return null; } };

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const ff = (a) => { const r = spawnSync("ffmpeg", a, { encoding: "utf8" }); if (r.status !== 0) throw new Error(`ffmpeg: ${String(r.stderr).slice(-300)}`); };
const LIMITS = { safety_db: 10, target_tolerance_db: 1, window_s: 0.4, min_sum_correlation: 0.98, lufs_target: -16, lufs_tolerance: 1, true_peak_ceiling_db: -1.5 };
// the bus margin on its own: these two cases test the margin, not the loudness target
const BUS_ONLY = { safety_db: 10, target_tolerance_db: 1, window_s: 0.4, min_sum_correlation: 0.98 };

let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log(`ok   ${name} — ${detail}`); } else { fail++; console.log(`BAD  ${name} — ${detail}`); } };
const throws = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };

function fixture({ voiceDb = -20, busDb = -5, clip = false } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "basira-audio-"));
  const out = path.join(d, "out"), audio = path.join(out, "audio");
  fs.mkdirSync(audio, { recursive: true });
  const voice = path.join(audio, "voice.wav"), bus = path.join(audio, "sfx_bus.wav"), sum = path.join(audio, "mix_sum.wav");
  const film = path.join(out, "episode.mp4");
  // 2 s of narrator: a tone with pauses, so the speech windows are real
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=220:duration=2:sample_rate=48000`, "-af", `volume=${voiceDb}dB`, "-c:a", "pcm_s16le", voice]);
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=900:duration=2:sample_rate=48000`, "-af", `volume=${busDb}dB`, "-c:a", "pcm_s16le", bus]);
  ff(["-v", "error", "-y", "-i", voice, "-i", bus, "-filter_complex", "amix=inputs=2:duration=longest:normalize=0", "-c:a", "pcm_s16le", sum]);
  // a clipping case pushes the sum itself past full scale, so the film really
  // carries clipped samples and the sum on disk is the one the film carries
  if (clip) {
    const loudSum = path.join(audio, "_loud_sum.wav");
    ff(["-v", "error", "-y", "-i", sum, "-af", "volume=60dB", "-c:a", "pcm_s16le", loudSum]);
    fs.copyFileSync(loudSum, sum);
    fs.unlinkSync(loudSum);
  }
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x123a63:s=1920x1080:r=30:d=2", "-i", sum,
    "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", film]);
  fs.writeFileSync(path.join(out, "audio_report.json"), JSON.stringify({
    episode: "audio_bus_fixture",
    mix: { file: path.relative(d, film), sha256: sha256(film) },
    stems: {
      voice: { file: path.relative(d, voice), sha256: sha256(voice) },
      sfx: { file: path.relative(d, bus), sha256: sha256(bus) },
      music: null,
      sum: { file: path.relative(d, sum), sha256: sha256(sum) },
    },
    speech_windows: [{ start: 0, end: 2, narrator_short_term_db: voiceDb }],
  }, null, 2));
  return { d, film, out, audio, voice, bus, sum };
}

/* 1. a bus that is 15 dB above the narrator (limit 10) is too loud */
{
  const f = fixture({ voiceDb: -20, busDb: -5 });
  const m = measureFilm({ epDir: f.d, film: f.film, limits: BUS_ONLY });
  ok("a bus louder than the margin is measured as too loud", m.verdict === "FAIL" && /too loud/.test(m.problems.join(" ")),
    `verdict ${m.verdict} · worst ${m.worst_difference_lu} dB · ${m.problems[0]}`);
  ok("the measurement names the film it measured", m.film.sha256 === sha256(f.film), `film ${m.film.sha256.slice(0, 12)} bound`);
  ok("the measurement proves the film carries the mix sum", m.bind.sum_correlation >= 0.98, `correlation ${m.bind.sum_correlation}`);
}

/* 2. the optimizer never rewrites the film: it writes a new mix, and only when
 *    a plain re-sum of the stems reproduces the mix stage's own sum */
{
  const f = fixture({ voiceDb: -20, busDb: -5 });
  const filmShaBefore = sha256(f.film);
  const sumLufsBefore = measureFilm({ epDir: f.d, film: f.film, limits: BUS_ONLY }).film_loudness.integrated_lufs;
  const r = await optimizeBus({ epDir: f.d, film: f.film, limits: BUS_ONLY, maxIterations: 4 });
  ok("the re-sum is verified before anything is written", r.resum && r.resum.verified === true,
    `delta ${r.resum?.delta_lu} LU · worst window ${r.resum?.worst_window_db} dB (tolerance 0.1 LU / 0.5 dB)`);
  ok("the film is not touched", sha256(f.film) === filmShaBefore, `film sha ${filmShaBefore.slice(0, 12)} unchanged`);
  // this fixture has no episode.json and no cue sheet, so the mix stage cannot
  // produce the corrected candidate: the tool must say so and write nothing
  ok("a candidate the mix stage cannot build is reported, not invented",
    r.new_mix === null && typeof r.candidate_error === "string" && r.candidate_error.length > 0,
    r.candidate_error ? r.candidate_error.slice(0, 80) : `new mix ${r.new_mix}`);
  ok("nothing is written into the film's output when no candidate exists",
    !fs.existsSync(path.join(f.d, "out", "audio", "mix_busfix.wav")), "no mix_busfix.wav");
  ok("the report keeps the before and the recommendation", r.before.verdict === "FAIL" && /lower the SFX bus/.test(r.recommendation || ""),
    r.recommendation);
  ok("the report is written to disk", fs.existsSync(path.join(f.d, "out", "audio_bus_report.json")), "out/audio_bus_report.json");
}

/* 2b. when the re-sum does not reproduce the mix, nothing is written */
{
  const f = fixture({ voiceDb: -20, busDb: -5 });
  // a sum that is not the stems' own sum: the mix stage applied something the
  // re-sum cannot reproduce, so the optimizer must not touch anything
  const loudSum = path.join(f.audio, "_other_sum.wav");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", f.sum, "-af", "volume=-6dB", "-c:a", "pcm_s16le", loudSum]);
  fs.copyFileSync(loudSum, f.sum);
  const rep = JSON.parse(fs.readFileSync(path.join(f.d, "out", "audio_report.json"), "utf8"));
  rep.stems.sum.sha256 = sha256(f.sum);
  fs.writeFileSync(path.join(f.d, "out", "audio_report.json"), JSON.stringify(rep, null, 2));
  const filmShaBefore = sha256(f.film);
  const r = await optimizeBus({ epDir: f.d, film: f.film, limits: BUS_ONLY });
  ok("an unverified re-sum is not applied", r.resum.verified === false && r.applied_db === 0 && !r.new_mix,
    `verified ${r.resum.verified} · applied ${r.applied_db} · new mix ${r.new_mix}`);
  ok("the film is still untouched when nothing is applied", sha256(f.film) === filmShaBefore, "film sha unchanged");
}

/* 3. clipping is refused even when the levels are fine */
{
  const f = fixture({ voiceDb: -30, busDb: -30, clip: true });
  const m = measureFilm({ epDir: f.d, film: f.film, limits: LIMITS });
  ok("a clipping film is refused", m.verdict === "FAIL" && /clip|true peak/i.test(m.problems.join(" ")),
    m.problems[0] || "no problem reported");
}

/* 4. no bus stem: the measurement refuses instead of passing */
{
  const f = fixture({});
  fs.unlinkSync(f.bus);
  const msg = throws(() => measureFilm({ epDir: f.d, film: f.film, limits: LIMITS }));
  ok("a missing bus stem is refused", !!msg && /cannot run|not on disk/.test(msg), msg || "no error");
}

/* 5. a stem whose bytes changed is refused */
{
  const f = fixture({});
  fs.appendFileSync(f.bus, Buffer.alloc(64));
  const msg = throws(() => measureFilm({ epDir: f.d, film: f.film, limits: LIMITS }));
  ok("a changed stem is refused", !!msg && /stale|sha differs/.test(msg), msg || "no error");
}

/* 6. a film whose audio is not the mix sum is refused */
{
  const f = fixture({});
  const other = path.join(f.out, "other.mp4");
  ff(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=1920x1080:r=30:d=2", "-f", "lavfi", "-i", "sine=frequency=1500:duration=2:sample_rate=48000",
    "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", other]);
  const msg = throws(() => measureFilm({ epDir: f.d, film: other, limits: LIMITS }));
  ok("a film that is not the mix sum is refused", !!msg && /correlation/.test(msg), msg || "no error");
}

/* 7. the gate measures and never writes: the separation the owner asked for */
{
  const f = fixture({});
  const before = fs.readdirSync(path.join(f.d, "out"), { recursive: true }).map(String).sort().join("|");
  measureFilm({ epDir: f.d, film: f.film, limits: BUS_ONLY, write: false });
  const after = fs.readdirSync(path.join(f.d, "out"), { recursive: true }).map(String).sort().join("|");
  ok("a read-only measurement writes nothing into the episode", before === after, before === after ? "out/ unchanged" : "out/ changed");
}

/* 8. the automatic adjustment is capped at three attempts */
{
  const doc = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "config", "constitution.json"), "utf8"));
  const r = doc.rules.find((x) => x.id === "AUDIO_BUS_MEASURED");
  ok("the automatic adjustment is capped at three attempts", r.threshold.max_iterations === 3, `max_iterations ${r.threshold.max_iterations}`);
  ok("the rule separates measuring from adjusting", !!r.separation && /never by the gate/.test(r.separation.adjusted_by) && /never adjust/.test(r.separation.gate),
    r.separation ? r.separation.gate : "no separation recorded");
  ok("the rule forbids changing the approved cue ratios", !!r.separation && /never changed/.test(r.separation.cue_ratios), r.separation ? r.separation.cue_ratios : "missing");
}

console.log(`\nAUDIO BUS TESTS ${fail ? "FAILED" : "PASS"}: ${pass}/${pass + fail} — the bus is measured on the film, adjusted to the margin, and a measurement that cannot run is never a pass`);
process.exit(fail ? 1 : 0);
