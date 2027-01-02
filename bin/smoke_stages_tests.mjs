#!/usr/bin/env node
/* D-SMOKE-01 — the build runs.
 *
 * Independent review, 2 Jan 2027: a change read a constant before it was initialised, so
 * every build died with a ReferenceError — and the unit tests all passed, because they
 * walk their own paths, not the entrypoint's. This test runs the real entrypoint through
 * every stage on the cleanroom fixture and fails on a programming error even when the
 * stage's message looks sensible.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const PROJECT = path.join(ROOT, "projects", "_cleanroom");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

/* a programming error is not a refusal: it is the build falling over */
const CRASH = /(ReferenceError|TypeError|SyntaxError|before initialization|is not defined|Cannot read properties|Cannot access .* before)/;

/* the whole sweep takes minutes; --stages=gate,verify runs a part of it */
const only = (process.argv.find((a) => a.startsWith("--stages=")) || "").split("=")[1];
const pick = (list) => (only ? list.filter((x) => only.split(",").includes(x)) : list);
const stages = pick(["episode", "frames", "render", "measure", "mix", "encode", "assemble", "gate"]);
for (const stage of stages) {
  const r = spawnSync("node", [path.join(ROOT, "bin", "basira.mjs"), PROJECT, `--only=${stage}`], { encoding: "utf8", timeout: 600000, cwd: ROOT });
  const out = `${r.stdout}\n${r.stderr}`;
  const crash = out.match(CRASH);
  t(`stage ${stage} runs without a programming error`, !crash,
    crash ? `${crash[0]}: ${out.slice(Math.max(0, out.indexOf(crash[0])), out.indexOf(crash[0]) + 120).replace(/\n/g, " ")}` : `exit ${r.status}`);
}

/* and the orchestrator's first stages, which is where the crash was */
for (const to of pick(["verify", "selftest", "episode"])) {
  const r = spawnSync("node", [path.join(ROOT, "bin", "produce.mjs"), PROJECT, `--to=${to}`], { encoding: "utf8", timeout: 600000, cwd: ROOT });
  const out = `${r.stdout}\n${r.stderr}`;
  const crash = out.match(CRASH);
  t(`produce --to=${to} runs without a programming error`, !crash, crash ? crash[0] : `exit ${r.status}`);
}

process.exit(fails ? 1 : 0);
