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
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : null; };

/* the cycle. Each stage names the rule or the tool that refuses it. */
/* A reviewer without a browser can still verify the artefacts; what they cannot do is
 * render. Say that in one sentence with the exact command, instead of failing inside a
 * stage with a stack trace (independent review, 2 Jan 2027). */
export function browserProblem(root) {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(root, "config.json"), "utf8"));
    const pw = cfg.playwrightPath ? path.resolve(root, cfg.playwrightPath) : null;
    const chrome = cfg.chromePath ? path.resolve(root, cfg.chromePath) : null;
    if (pw && !fs.existsSync(pw)) return `config.json names playwrightPath ${cfg.playwrightPath}, which is not on this machine`;
    if (chrome && !fs.existsSync(chrome)) return `config.json names chromePath ${cfg.chromePath}, which is not on this machine`;
    if (!pw && !chrome) return "config.json names no playwrightPath and no chromePath, so the renderer has no browser";
    return null;
  } catch (e) { return `config.json could not be read (${e.message})`; }
}

export const STAGES = [
  { id: "verify", rule: "VERSIONS / CONSTITUTION", run: (ep) => ["bin/verify_versions.mjs"], cwd: ROOT },
  /* the gate's own selftest is a stage, not a habit: an audit found the cycle
   * never ran it, so a gate that could not tell good from bad still shipped */
  { id: "selftest", rule: "GATE_TESTED_ON_GOOD_AND_BAD", run: (ep) => ["bin/gate_selftest.mjs"], cwd: ROOT },
  { id: "episode", rule: "EPISODE_PREFLIGHT / WORDS_ALIGNMENT_COMPLETE", run: (ep) => ["bin/basira.mjs", ep, "--only=frames", "--blocks=__none__"], cwd: ROOT },
  { id: "frames", rule: "PLATE_COVERS_BLOCK", run: (ep) => ["bin/basira.mjs", ep, "--only=frames"], cwd: ROOT },
  { id: "render", rule: "RENDER", run: (ep) => ["bin/basira.mjs", ep, "--only=render"], cwd: ROOT },
  /* what the render produced, measured before anything is mixed: the audit found
   * both of these skipped by the cycle that claims to run it */
  /* the render writes the title measurement; the gate reads it. A stage of its own so a
   * project cannot have a film and no measurement (independent review, 2 Jan 2027) */
  { id: "render_report", rule: "TITLE_IN_FILM", run: (ep) => ["bin/render_report.mjs", ep], cwd: ROOT },
  { id: "measure", rule: "RENDER_COMPLETE", run: (ep) => ["bin/measure_build.mjs", ep], cwd: ROOT },
  { id: "elements", rule: "ELEMENT_VISIBLE_IN_PIXELS", run: (ep) => ["bin/elements_gate.mjs", ep], cwd: ROOT },
  { id: "mix", rule: "MIX / MASTER", run: (ep) => ["bin/basira.mjs", ep, "--only=mix"], cwd: ROOT },
  { id: "encode", rule: "ENCODE", run: (ep) => ["bin/basira.mjs", ep, "--only=encode"], cwd: ROOT },
  { id: "assemble", rule: "ASSEMBLY", run: (ep) => ["bin/basira.mjs", ep, "--only=assemble"], cwd: ROOT },
  { id: "gate", rule: "CONSTITUTION", run: (ep) => ["bin/basira.mjs", ep, "--only=gate"], cwd: ROOT },
  /* delivery is refused when the closure ledger is not honest: an item closed
   * without its seven elements is not a delivered item (owner, 2 Jan 2027) */
  /* delivery is both: the closure ledger must be honest AND the film must be
   * re-gated. Running the ledger check instead of the gate was a swap, not an
   * addition (independent review, 2 Jan 2027). */
  { id: "delivery", rule: "DELIVERY", runs: (ep) => [["bin/closure_record_tests.mjs"], ["bin/status_evidence_tests.mjs"], ["bin/basira.mjs", ep, "--only=gate"]], cwd: ROOT },
];

/* The stage log is written by the cycle itself, not by hand (independent review,
 * 2 Jan 2027). A hand-written log is a claim: it says thirteen stages ran on a
 * HEAD nobody can check. This one carries the exit code of every stage, the
 * seconds it took, the HEAD it ran on and the digest of the code that ran, so a
 * reader can tell a real run from a paragraph. Every one of the cycle's stages
 * appears in it: the ones this run did not reach say so instead of vanishing. */
const sha256File = (p) => { try { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } catch { return null; } };

export function codeDigest(root = ROOT) {
  return {
    produce: sha256File(path.join(root, "bin", "produce.mjs")),
    basira_v2: sha256File(path.join(root, "bin", "basira_v2.mjs")),
    gate_selftest: sha256File(path.join(root, "bin", "gate_selftest.mjs")),
  };
}

export function stageLogDoc({ epDir, log, inPlan, from = null, to = null, stopped = null, blocked = null, root = ROOT }) {
  const head = (() => {
    const r = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" });
    return r.status === 0 ? r.stdout.trim() : null;
  })();
  let film = null;
  try {
    const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
    const f = path.join(epDir, "out", ep.fileName || "episode.mp4");
    if (fs.existsSync(f)) film = { path: path.relative(epDir, f), sha256: sha256File(f), bytes: fs.statSync(f).size };
  } catch {}
  const rows = STAGES.map((s) => {
    const hit = (log || []).find((l) => l.stage === s.id);
    const planned = (inPlan || []).includes(s.id);
    if (hit) return { stage: s.id, rule: s.rule, status: hit.exit === 0 ? "pass" : "fail", exit: hit.exit, seconds: hit.seconds, last: hit.last, in_plan: true };
    return { stage: s.id, rule: s.rule, status: "not_run", exit: null, seconds: null, in_plan: planned };
  });
  const ran = rows.filter((r) => r.status !== "not_run");
  return {
    project: path.basename(epDir),
    at: new Date().toISOString(),
    head,
    code: codeDigest(root),
    from, to,
    plan: STAGES.map((s) => s.id),
    ran: ran.map((r) => r.stage),
    stages: rows,
    stopped: stopped || null,
    blocked: blocked || null,
    note: blocked
      ? "blocked before any stage ran: the machine has no browser, so nothing was rendered and nothing is claimed"
      : `written by bin/produce.mjs: ${ran.length} of ${STAGES.length} stages ran in this invocation; the rest say not_run`,
  };
}

export function writeStageLog(doc, epDir) {
  if (process.env.BASIRA_NO_STAGE_LOG === "1") return null;
  const f = path.join(epDir, "STAGE_LOG.json");
  fs.writeFileSync(f, JSON.stringify(doc, null, 1));
  return f;
}

export function plan(from, to) {
  const ids = STAGES.map((s) => s.id);
  const a = from ? ids.indexOf(from) : 0;
  const b = to ? ids.indexOf(to) : ids.length - 1;
  if (a < 0 || b < 0 || b < a) return null;
  const slice = STAGES.slice(a, b + 1);
  /* --from chooses where the work starts, never whether the versions are checked:
   * the audit showed a resumed run skipping the check entirely */
  return from && from !== STAGES[0].id ? [STAGES[0], ...slice] : slice;
}

/* no flag is accepted that the cycle does not define: an unknown flag used to be
 * ignored, so a mistyped stage ran the whole cycle and looked successful */
export const FLAGS = ["--list", "--from", "--to"];
export function unknownFlags(argv) {
  return argv.filter((a) => a.startsWith("--")).map((a) => a.split("=")[0]).filter((f) => !FLAGS.includes(f));
}

const isMain = process.argv[1] && process.argv[1].endsWith("produce.mjs");
if (isMain) {
  const bad = unknownFlags(args);
  if (bad.length) { console.error(`produce: unknown flag(s): ${bad.join(", ")} — the cycle accepts ${FLAGS.join(", ")}`); process.exit(2); }
  if (args.includes("--list")) { for (const s of STAGES) console.log(`${s.id}\t${s.rule}`); process.exit(0); }
  if (!fs.existsSync(path.join(epDir, "episode.json"))) { console.error(`produce: no episode.json in ${epDir}`); process.exit(2); }
  const stages = plan(opt("from"), opt("to"));
  if (!stages) { console.error("produce: bad --from/--to"); process.exit(2); }
  const log = [];
  /* the renderer needs a browser; a machine without one is BLOCKED, not broken */
  const needsBrowser = stages.some((s) => s.id === "render" || s.id === "measure" || s.id === "elements");
  const bp = needsBrowser ? browserProblem(ROOT) : null;
  if (bp) {
    const cmd = "npm i playwright-core && npx playwright-core install chromium";
    console.error(`BLOCKED: ${bp}.`);
    console.error(`  the artefacts in the project are still verifiable without a render. To render here: ${cmd}`);
    console.error(`  then point config.json at it (playwrightPath is the folder that contains playwright-core, chromePath is the browser binary).`);
    const doc = stageLogDoc({ epDir, log: [], inPlan: [], from: opt("from"), to: opt("to"), blocked: bp });
    writeStageLog(doc, epDir);
    console.log(JSON.stringify({ stopped: "render", rule: "BROWSER", blocked: true, reason: bp, install: cmd, stages: [] }, null, 1));
    process.exit(3);
  }

  for (const s of stages) {
    const cmds = s.runs ? s.runs(epDir) : [s.run(epDir)];
    const t0 = Date.now();
    console.log(`\n=== ${s.id} (${s.rule})`);
    let r = null, line = "";
    for (const [cmd, ...rest] of cmds) {
      r = spawnSync("node", [cmd, ...rest], { cwd: s.cwd, encoding: "utf8", maxBuffer: 1 << 28 });
      const out = `${r.stdout || ""}${r.stderr || ""}`;
      line = out.trim().split("\n").filter(Boolean).slice(-1)[0] || "";
      if (r.status !== 0) break;
    }
    log.push({ stage: s.id, rule: s.rule, exit: r.status, seconds: +((Date.now() - t0) / 1000).toFixed(1), last: line.slice(0, 200) });
    if (r.status !== 0) {
      console.error(`STOPPED at ${s.id} — ${s.rule}\n${line}`);
      const doc = stageLogDoc({ epDir, log, inPlan: stages.map((x) => x.id), from: opt("from"), to: opt("to"), stopped: s.id });
      const f = writeStageLog(doc, epDir);
      if (f) console.log(`stage log: ${path.relative(ROOT, f)} (stopped at ${s.id})`);
      console.log(JSON.stringify({ stopped: s.id, rule: s.rule, exit: r.status, stages: log }, null, 1));
      process.exit(1);
    }
  }
  const doc = stageLogDoc({ epDir, log, inPlan: stages.map((s) => s.id), from: opt("from"), to: opt("to") });
  const f = writeStageLog(doc, epDir);
  if (f) console.log(`stage log: ${path.relative(ROOT, f)} (${doc.ran.length}/${doc.plan.length} stages ran)`);
  console.log(JSON.stringify({ stopped: null, stages: log }, null, 1));
}
