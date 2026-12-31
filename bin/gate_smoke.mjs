// A gate that crashes decides nothing. The self-test calls the checks detached,
// so it can never see a missing name in the code that builds their context: this
// runs the real gate on the sample project and requires it to reach a verdict.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
// The sample film is 28 MB and is not shipped inside the package. Rather than
// skip — a skip that exits 0 reads as a pass — this runs the gate on a project
// that does have a film: the sample if it was built, otherwise the real episode
// at /tmp/roanoke_final. A gate that crashes is what this exists to catch, and a
// crash shows up the same way on either film.
const sampleDir = path.join(SYSTEM, "projects", "_fixtures", "roanoke_sample");
const realDir = "/tmp/roanoke_final";
const dir = [sampleDir, realDir].find((d) => fs.existsSync(path.join(d, "out", "episode.mp4")));
if (!dir) {
  console.log(`BAD  ${"gate smoke".padEnd(28)} ${"the real gate reaches a verdict".padEnd(24)} no film in ${sampleDir} or ${realDir} — the gate was never exercised`);
  process.exit(1);
}
const r = spawnSync(process.execPath, [path.join(SYSTEM, "bin", "basira_v2.mjs"), dir, "--gate-only"],
  { encoding: "utf8", timeout: 600000 });
const out = `${r.stdout || ""}${r.stderr || ""}`;
const crashed = /ReferenceError|TypeError|is not defined|before initialization/.test(out);
const verdict = /\[basira\] gate: (PASS|FAIL|UNVERIFIED)/.exec(out);
const ok = r.status === 0 && !crashed && Boolean(verdict);
console.log(`${ok ? "ok  " : "BAD "} ${"gate smoke".padEnd(28)} ${"the real gate reaches a verdict".padEnd(24)} (${dir}) want no crash got ${crashed ? "a crash: " + (/ReferenceError.*|TypeError.*/.exec(out) || [""])[0].slice(0, 60) : (verdict ? verdict[0].replace("[basira] gate: ", "verdict ") : "no verdict")}`);
if (!ok) process.exitCode = 1;
