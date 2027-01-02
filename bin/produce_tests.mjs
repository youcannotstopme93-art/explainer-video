#!/usr/bin/env node
/* produce_tests — the entrypoint stops where it must, and says where.
 *
 * Positive: the plan is the cycle in order, and the real episode gets through
 * verify, the episode preflight and the frames stage.
 * Negative: an episode with no pinned alignment stops at the episode stage and
 * names WORDS_ALIGNMENT_COMPLETE; a tree whose reviewed code changed stops at
 * verify and says REFUSED. A stage that fails is never skipped.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { STAGES, plan, unknownFlags, stageLogDoc } from "./produce.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
let pass = 0, fail = 0;
const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
const run = (args, cwd = ROOT) => spawnSync("node", [path.join(ROOT, "bin", "produce.mjs"), ...args], { cwd, encoding: "utf8", timeout: 110000 });

/* 1 · the plan is the cycle, in order, and nothing is missing */
const ids = STAGES.map((s) => s.id);
ok("the cycle is verify, selftest, episode, frames, render, render_report, measure, elements, mix, encode, assemble, gate, delivery", ids.join(",") === "verify,selftest,episode,frames,render,render_report,measure,elements,mix,encode,assemble,gate,delivery", ids.join(","));
ok("the cycle is thirteen stages", ids.length === 13, String(ids.length));
ok("a plan from a stage to a later stage keeps the order", JSON.stringify(plan("frames", "mix").map((s) => s.id)) === JSON.stringify(["verify", "frames", "render", "render_report", "measure", "elements", "mix"]), plan("frames", "mix").map((s) => s.id).join(","));
ok("a plan that resumes never skips the version check", plan("mix").map((s) => s.id)[0] === "verify", plan("mix").map((s) => s.id).join(","));
ok("the cycle runs the gate selftest", STAGES.some((s) => s.id === "selftest"));
ok("the cycle measures the build before the mix", STAGES.findIndex((s) => s.id === "measure") < STAGES.findIndex((s) => s.id === "mix"));
ok("the cycle runs the elements gate before the mix", STAGES.findIndex((s) => s.id === "elements") < STAGES.findIndex((s) => s.id === "mix"));
ok("an unknown flag is refused", JSON.stringify(unknownFlags(["--from=mix", "--gaet"])) === JSON.stringify(["--gaet"]), JSON.stringify(unknownFlags(["--from=mix", "--gaet"])));
ok("the flags the cycle defines are accepted", unknownFlags(["--from=mix", "--to=gate", "--list"]).length === 0);
ok("a plan that runs backwards is refused", plan("mix", "frames") === null);

/* 2 · positive: the real episode through verify, the preflight and the frames */
{
  const r = run(["projects/roanoke_v6", "--to=frames"]);
  const doc = JSON.parse(r.stdout.slice(r.stdout.indexOf("{")));
  /* the cycle runs the gate's own selftest before it trusts the gate, so a run to
   * frames is four stages, and the order is the point */
  const names = (doc.stages || []).map((s) => s.stage);
  ok("the real episode gets through verify, selftest, episode and frames",
    r.status === 0 && doc.stopped === null && names.join(",") === "verify,selftest,episode,frames",
    `${names.join(",")} · ${r.stdout.slice(-120)}`);
}

/* 3 · negative: no pinned alignment — the run must stop at the episode stage */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "produce-ep-"));
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({ id: "x", fps: 30, width: 320, height: 180, blocks: [] }, null, 1));
  const r = run([dir, "--to=frames"]);
  const doc = JSON.parse(r.stdout.slice(r.stdout.indexOf("{")));
  ok("an unpinned episode stops at the episode stage", r.status === 1 && doc.stopped === "episode", JSON.stringify(doc).slice(0, 200));
  ok("the stop names the rule that refused it", /WORDS_ALIGNMENT_COMPLETE/.test(doc.rule) || /WORDS_ALIGNMENT_COMPLETE/.test(JSON.stringify(doc)), doc.rule);
  /* the cycle writes its own stage log: a stopped run must still show all thirteen
   * stages, the one that failed, and the code that ran */
  const lf = path.join(dir, "STAGE_LOG.json");
  const slog = fs.existsSync(lf) ? JSON.parse(fs.readFileSync(lf, "utf8")) : null;
  ok("a stopped run still writes STAGE_LOG.json", !!slog, "no STAGE_LOG.json in the project");
  ok("the stage log carries all thirteen stages", slog && slog.stages.length === 13, slog ? String(slog.stages.length) : "-");
  ok("the stage log marks the stage that failed as fail with its exit code",
    slog && slog.stages.find((x) => x.stage === "episode")?.status === "fail" && slog.stages.find((x) => x.stage === "episode")?.exit === 1,
    slog ? JSON.stringify(slog.stages.find((x) => x.stage === "episode")) : "-");
  ok("the stage log says the stages after the stop did not run",
    slog && slog.stages.filter((x) => ["frames", "render", "gate"].includes(x.stage)).every((x) => x.status === "not_run"),
    slog ? JSON.stringify(slog.stages.filter((x) => x.status !== "not_run").map((x) => x.stage)) : "-");
  ok("the stage log carries the digest of the code that ran",
    slog && slog.code.produce === crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, "bin", "produce.mjs"))).digest("hex"),
    slog ? String(slog.code.produce).slice(0, 12) : "-");
  ok("the stage log carries the HEAD it ran on",
    slog && slog.head === spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim(),
    slog ? String(slog.head).slice(0, 12) : "-");
  fs.rmSync(dir, { recursive: true, force: true });
}

/* 4 · negative: reviewed code changed — the run must stop at verify */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "produce-tree-"));
  const tree = path.join(dir, "tree");
  fs.mkdirSync(tree);
  const ar = spawnSync("git", ["archive", "HEAD", "scripts", "bin", "config", "engine", "registry", "package.json", "VERSIONS.lock"], { cwd: ROOT, maxBuffer: 1 << 28 });
  spawnSync("tar", ["-x", "-C", tree], { input: ar.stdout, maxBuffer: 1 << 28 });
  /* produce.mjs may be newer than the commit under test: carry it into the copy */
  fs.copyFileSync(path.join(ROOT, "bin", "produce.mjs"), path.join(tree, "bin", "produce.mjs"));
  fs.appendFileSync(path.join(tree, "config", "constitution.json"), "\n");
  const r = spawnSync("node", [path.join(tree, "bin", "produce.mjs"), path.join(ROOT, "projects/roanoke_v6"), "--to=frames"], { cwd: tree, encoding: "utf8", timeout: 110000 });
  const doc = JSON.parse(r.stdout.slice(r.stdout.indexOf("{")));
  ok("a changed reviewed file stops the run at verify", r.status === 1 && doc.stopped === "verify", JSON.stringify(doc).slice(0, 200));
  /* the refusal is asked of the checker itself: produce keeps the stage's last line, and
   * the checker's message now carries advice around it */
  const v = spawnSync("node", [path.join(tree, "bin", "verify_versions.mjs")], { cwd: tree, encoding: "utf8" });
  ok("the stop says REFUSED", /REFUSED/.test(`${v.stdout}\n${v.stderr}`) && v.status === 1,
    (String(v.stderr).match(/REFUSED[^\n]*/) || ["(none)"])[0].slice(0, 90));
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
