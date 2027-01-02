#!/usr/bin/env node
/* produce — one entrypoint, the whole cycle, in order, stopping at the first
 * stage that fails and saying which stage and why.
 *
 *   node bin/produce.mjs <episodeDir> [--from=<stage>] [--to=<stage>] [--list]
 *
 * The order is the point: nothing is drawn before the versions are the reviewed
 * versions, nothing is rendered before the alignment is pinned and complete,
 * nothing is mixed before the blocks are rendered (the mix joins the rendered
 * chunks and the narration), and no delivery is claimed before the gates pass. A stage that fails stops the run: there is no flag that skips
 * a stage and no exit code that means "warned".
 *
 * exit 0 — every stage up to --to passed. exit 1 — a stage failed, named.
 * exit 2 — bad usage.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : null; };

/* the cycle. Each stage names the rule or the tool that refuses it. */
export const STAGES = [
  { id: "verify", rule: "VERSIONS / CONSTITUTION", run: (ep) => ["bin/verify_versions.mjs"], cwd: ROOT },
  { id: "episode", rule: "EPISODE_PREFLIGHT / WORDS_ALIGNMENT_COMPLETE", run: (ep) => ["bin/basira.mjs", ep, "--only=frames", "--blocks=__none__"], cwd: ROOT },
  { id: "frames", rule: "PLATE_COVERS_BLOCK", run: (ep) => ["bin/basira.mjs", ep, "--only=frames"], cwd: ROOT },
  { id: "render", rule: "RENDER", run: (ep) => ["bin/basira.mjs", ep, "--only=render"], cwd: ROOT },
  { id: "mix", rule: "MIX / MASTER", run: (ep) => ["bin/basira.mjs", ep, "--only=mix"], cwd: ROOT },
  { id: "encode", rule: "ENCODE", run: (ep) => ["bin/basira.mjs", ep, "--only=encode"], cwd: ROOT },
  { id: "assemble", rule: "ASSEMBLY", run: (ep) => ["bin/basira.mjs", ep, "--only=assemble"], cwd: ROOT },
  { id: "gate", rule: "CONSTITUTION", run: (ep) => ["bin/basira.mjs", ep, "--only=gate"], cwd: ROOT },
  { id: "delivery", rule: "DELIVERY", run: (ep) => ["bin/basira.mjs", ep, "--only=gate"], cwd: ROOT },
];

export function plan(from, to) {
  const ids = STAGES.map((s) => s.id);
  const a = from ? ids.indexOf(from) : 0;
  const b = to ? ids.indexOf(to) : ids.length - 1;
  if (a < 0 || b < 0 || b < a) return null;
  return STAGES.slice(a, b + 1);
}

const isMain = process.argv[1] && process.argv[1].endsWith("produce.mjs");
if (isMain) {
  if (args.includes("--list")) { for (const s of STAGES) console.log(`${s.id}\t${s.rule}`); process.exit(0); }
  if (!fs.existsSync(path.join(epDir, "episode.json"))) { console.error(`produce: no episode.json in ${epDir}`); process.exit(2); }
  const stages = plan(opt("from"), opt("to"));
  if (!stages) { console.error("produce: bad --from/--to"); process.exit(2); }
  const log = [];
  for (const s of stages) {
    const [cmd, ...rest] = s.run(epDir);
    const t0 = Date.now();
    console.log(`\n=== ${s.id} (${s.rule})`);
    const r = spawnSync("node", [cmd, ...rest], { cwd: s.cwd, encoding: "utf8", maxBuffer: 1 << 28 });
    const out = `${r.stdout || ""}${r.stderr || ""}`;
    const line = out.trim().split("\n").filter(Boolean).slice(-1)[0] || "";
    log.push({ stage: s.id, rule: s.rule, exit: r.status, seconds: +((Date.now() - t0) / 1000).toFixed(1), last: line.slice(0, 200) });
    if (r.status !== 0) {
      console.error(`STOPPED at ${s.id} — ${s.rule}\n${line}`);
      console.log(JSON.stringify({ stopped: s.id, rule: s.rule, exit: r.status, stages: log }, null, 1));
      process.exit(1);
    }
  }
  console.log(JSON.stringify({ stopped: null, stages: log }, null, 1));
}
