#!/usr/bin/env node
/* Mix gate tests — the gate must fail a buried bus and pass a correct one.
 *
 *   node bin/mix_gate_tests.mjs
 *
 * The fixtures are synthesized, not taken from the episode: a 6 s "voice" tone
 * and two buses at different distances, so the test proves the rule and not the
 * state of one episode. The Roanoke case that motivated the rule is reproduced
 * exactly: a bus 22 LU under the voice (the delivered mix) must FAIL.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mixgate-"));
const sh = (args) => {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("ffmpeg: " + (r.stderr || "").slice(-300));
};

/* a voice-like tone at -15 LUFS-ish, 6 s */
const voice = path.join(tmp, "voice.wav");
sh(["-f", "lavfi", "-i", "sine=frequency=220:duration=6:sample_rate=48000", "-af", "volume=0.35", voice]);
/* a bus 22 LU under the voice: the Roanoke defect */
const busBuried = path.join(tmp, "bus_buried.wav");
sh(["-f", "lavfi", "-i", "sine=frequency=900:duration=6:sample_rate=48000", "-af", "volume=0.35*0.0794", busBuried]);
/* a bus 12 LU under the voice: inside the band */
const busOk = path.join(tmp, "bus_ok.wav");
sh(["-f", "lavfi", "-i", "sine=frequency=900:duration=6:sample_rate=48000", "-af", "volume=0.35*0.251", busOk]);
/* a cue sheet with one cue in the middle of the file */
const cues = path.join(tmp, "sfx-cues.json");
fs.writeFileSync(cues, JSON.stringify([{ at: 3.0, file: "t.mp3", level_db: -10 }]));

function run(bus, cueFile = cues) {
  const r = spawnSync(process.execPath, [path.join(process.cwd(), "bin/mix_gate.mjs"), tmp,
    "--film=" + voice, "--voice=" + voice, "--bus=" + bus, "--cues=" + cueFile, "--json"], { encoding: "utf8" });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out };
}

/* a bus that sounds for the first 3 s and is digitally silent after: a cue whose
 * window falls in the silence is not a measurement of burial. Averaging its
 * sentinel in as 999 LU produced the false "43.48 LU under the voice". */
const busHalfSilent = path.join(tmp, "bus_half_silent.wav");
sh(["-i", busOk, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-filter_complex",
  "[0:a]atrim=0:3,asetpts=N/SR/TB[a];[1:a]atrim=0:3,asetpts=N/SR/TB[b];[a][b]concat=n=2:v=0:a=1[out]",
  "-map", "[out]", busHalfSilent]);
const cuesSilentWindow = path.join(tmp, "cues_silent_window.json");
fs.writeFileSync(cuesSilentWindow, JSON.stringify([
  { at: 1.0, file: "a.mp3", level_db: -10 },
  { at: 5.0, file: "b.mp3", level_db: -10 },
]));

const cases = [];
{
  const { code, out } = run(busBuried);
  const ok = code === 1 && out && out.failures.some((f) => /buried/.test(f));
  cases.push({ name: "buried bus (-22 LU) must FAIL", ok, code, failures: out?.failures });
}
{
  const { code, out } = run(busOk);
  const ok = code === 0 && out && out.verdict === "PASS";
  cases.push({ name: "bus inside 10-15 LU must PASS", ok, code, failures: out?.failures });
}

{
  /* the sentinel fix: one sounded cue at 12 LU and one silent window must read
     as 12 LU, not (12 + 999) / 2 */
  const { code, out } = run(busHalfSilent, cuesSilentWindow);
  const ok = code === 0 && out && out.verdict === "PASS"
    && out.cues_excluded_bus_silent === 1 && Math.abs(out.bus_under_voice_lu - 12) < 3
    && (out.cues || []).some((r) => r.bus_sounded === false);
  cases.push({ name: "a silent bus window is excluded from the average, not counted as 999", ok, code,
    failures: out?.failures, note: out ? `mean ${out.bus_under_voice_lu}, excluded ${out.cues_excluded_bus_silent}, rows ${JSON.stringify((out.cues||[]).map((r) => [r.at, r.bus_sounded, r.over_voice_db]))}` : null });
}

/* The owner's rule (1 Jan): an effect sits 10-15 LU under the narrator,
 * closest to 10. A cue quieter than that band is buried and must FAIL on its
 * own window, not only in the average; a bus that is louder than the voice at
 * any point is the same rule broken from the other side. */
const busQuiet = path.join(tmp, "bus_quiet.wav");
sh(["-f", "lavfi", "-i", "sine=frequency=900:duration=6:sample_rate=48000", "-af", "volume=0.35*0.126", busQuiet]);
const busLoud = path.join(tmp, "bus_loud.wav");
sh(["-f", "lavfi", "-i", "sine=frequency=900:duration=6:sample_rate=48000", "-af", "volume=0.35*2.0", busLoud]);
{
  const { code, out } = run(busQuiet);
  const ok = code === 1 && out && (out.failures || []).some((f) => /buried|under the voice/.test(f));
  cases.push({ name: "a cue 18 LU under the narrator must FAIL (buried)", ok, code, failures: out?.failures });
}
{
  const { code, out } = run(busLoud);
  const ok = code === 1 && out && (out.failures || []).some((f) => /too loud|above/.test(f));
  cases.push({ name: "a cue louder than the narrator must FAIL", ok, code, failures: out?.failures });
}

/* the rule and the tool must agree: MIX_GATE's own threshold is what the tool
   enforces, so an edit to one without the other fails here */
{
  const doc = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "config", "constitution.json"), "utf8"));
  const rule = doc.rules.find((r) => r.id === "MIX_GATE");
  const src = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "mix_gate.mjs"), "utf8");
  const band = rule && Array.isArray(rule.threshold.bus_under_voice_lu) ? rule.threshold.bus_under_voice_lu : null;
  const agree = band && src.includes(`bus_min_under_lu: ${band[0]}`) && src.includes(`bus_max_under_lu: ${band[1]}`)
    && src.includes(`true_peak_max_dbfs: ${rule.threshold.true_peak_max_dbfs}`);
  cases.push({ name: "MIX_GATE's threshold is the one the tool enforces", ok: !!agree, code: 0,
    failures: agree ? null : [`rule ${JSON.stringify(band)} vs tool constants`] });
}

let bad = 0;
for (const c of cases) {
  console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}  (exit ${c.code})`);
  if (c.note) console.log(`      ${c.note}`);
  if (!c.ok) { bad++; if (c.failures) console.log("   " + c.failures.join("\n   ")); }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} test(s) failed` : "all mix gate tests passed");
process.exit(bad ? 1 : 0);
