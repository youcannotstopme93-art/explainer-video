/* endcard_scope_tests — the closer gate belongs to assembly, not to rendering.
 *
 * Owner, 2027-01-01: "لا تجعل إصلاح القفلات يعطل بقية أعمال الحلقة." A block
 * render never consumes an end card, so the approved-set gate must not stand in
 * its way; assembly and delivery do consume it, and must refuse exactly as hard.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";


/* The engine that actually runs: the entry file, plus any local engine it imports.
 * bin/basira.mjs is a shim once the runner points at v2, and a source check has to
 * read the code that runs, not the shim. */
function engineFiles(here) {
  const entry = "basira.mjs";
  const src = fs.readFileSync(path.join(here, entry), "utf8");
  const imported = [...src.matchAll(/import "\.\/([A-Za-z0-9_]+\.mjs)"/g)].map((m) => m[1]);
  return [entry, ...imported];
}

let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "endcard-scope-"));
const run = (dir, args) => {
  const r = spawnSync("node", ["bin/basira.mjs", dir, ...args], { encoding: "utf8", timeout: 120000 });
  return { status: r.status, out: `${r.stdout || ""}${r.stderr || ""}` };
};
/* every fixture here runs the real build, and the build refuses an unpinned
 * alignment before it reaches the coverage or the closer gate. The fixtures pin
 * one, so each case measures the rule it is named for. */
const pinFor = (dir) => {
  const body = JSON.stringify({ tokens: [{ text: "نار", start: 0.5, end: 1.0, status: "exact", kind: "content" }] });
  fs.writeFileSync(path.join(dir, "words.json"), body);
  return { file: "words.json", sha256: crypto.createHash("sha256").update(body).digest("hex") };
};
const plate = path.join(ROOT, "short.mp4");
spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=25:duration=2",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", plate], { timeout: 60000 });

/* 1 — a block render is not a delivery: the closer gate must not appear */
{
  const dir = path.join(ROOT, "render");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({
    id: "scope_render", fps: 30, wordsAlignment: pinFor(dir),
    blocks: [{ id: "zz_one", seconds: 30, srcFps: 25, plateMaterial: "zz_one_plate", plate: "short.mp4", titles: [], elements: [] }],
    materials: [{ id: "zz_one_plate", path: "short.mp4", sha256: "" }],
  }, null, 1));
  const r = run(dir, ["--only=render", "--blocks=zz_one"]);
  ok("1 a block render does not hit the closer gate", !/ENDCARD_SET_INCOMPLETE/.test(r.out), r.out.split("\n").filter(Boolean).slice(-1)[0]);
  ok("1 the render path still refuses on its own grounds (coverage here)", r.status !== 0 && /no picture|coverage/.test(r.out), `exit ${r.status}`);
}

/* 2 — assembly consumes the card: an unverified set refuses before anything is joined */
{
  const dir = path.join(ROOT, "assemble_bad");
  fs.mkdirSync(dir, { recursive: true });
  /* the fixture carries its own registry: the real one is complete now, so an
   * unverified set has to be constructed to exercise the refusal */
  fs.writeFileSync(path.join(dir, "reg.json"), JSON.stringify({ assets: [
    { id: "cand.zz1", filename: "not-on-disk.mp4", sha256: "0".repeat(64), authoritative: true, status: "approved" },
    { id: "cand.zz2", filename: "also-not-on-disk.mp4", sha256: "1".repeat(64), authoritative: true, status: "approved" },
  ] }));
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({
    id: "scope_assemble", fps: 30, wordsAlignment: pinFor(dir), registry: "reg.json",
    blocks: [{ id: "zz_one", seconds: 2, srcFps: 25, plateMaterial: "zz_one_plate", plate: "short.mp4", titles: [], elements: [] }],
    materials: [{ id: "zz_one_plate", path: "short.mp4", sha256: "" }],
  }, null, 1));
  const r = run(dir, ["--only=assemble"]);
  ok("2 assembly with an unverified closer set is refused", r.status !== 0 && /ENDCARD_SET_INCOMPLETE/.test(r.out), `exit ${r.status}`);
  ok("2 it refuses before it looks for chunks", !/no chunks for/.test(r.out), r.out.split("\n").filter(Boolean).slice(-1)[0]);
}

/* 3 — assembly with a complete verified set gets past the gate (and fails later, on chunks) */
{
  const dir = path.join(ROOT, "assemble_ok");
  fs.mkdirSync(dir, { recursive: true });
  const card = path.join(dir, "card.mp4");
  fs.writeFileSync(card, "SYNTHETIC-CARD-NOT-AN-ASSET");
  const crypto = await import("node:crypto");
  const sha = crypto.createHash("sha256").update(fs.readFileSync(card)).digest("hex");
  fs.writeFileSync(path.join(dir, "reg.json"), JSON.stringify({ assets: [{ id: "scope.card", filename: "card.mp4", sha256: sha, authoritative: true, status: "approved" }] }));
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({
    id: "scope_ok", fps: 30, wordsAlignment: pinFor(dir), registry: "reg.json", endCard: "card.mp4",
    blocks: [{ id: "zz_one", seconds: 2, srcFps: 25, plateMaterial: "zz_one_plate", plate: "short.mp4", titles: [], elements: [] }],
    materials: [{ id: "zz_one_plate", path: "short.mp4", sha256: "" }],
  }, null, 1));
  const r = run(dir, ["--only=assemble"]);
  ok("3 a complete verified set passes the gate", !/ENDCARD_SET_INCOMPLETE|ENDCARD_/.test(r.out), r.out.split("\n").filter(Boolean).slice(-1)[0]);
  ok("3 the run then stops on the real next problem, not on the gate", r.status !== 0 && /no chunks for/.test(r.out), `exit ${r.status}`);
}

/* 4 — no assembly path bypasses the gate */
{
  const here2 = path.dirname(new URL(import.meta.url).pathname);
  const src = engineFiles(here2).map((f) => fs.readFileSync(path.join(here2, f), "utf8")).join("\n");
  {
    const start = src.indexOf("async function assembleMix(");
    const gateAt = src.indexOf("requireAuthoritativeSet();", start);
    const loopAt = src.indexOf("for (const b of EP.blocks)", start);
    ok("4 the gate runs at the head of the assembly stage, before any block is joined",
      start > -1 && gateAt > start && loopAt > gateAt, `start ${start} gate ${gateAt} loop ${loopAt}`);
  }
  ok("4 every assembly entry point routes through assembleMix",
    /async function assemble\(timing = \{\}\) \{\s*\n\s*await assembleMix\(timing\);/.test(src) &&
    /if \(only === "mix"\) await assembleMix\(timing\);/.test(src));
  ok("4 the render path no longer calls it", !/if \(only === "all" \|\| only === "render"\) \{\s*\n\s*requireAuthoritativeSet\(\);/.test(src));
  ok("4 the card itself is still resolved strictly inside assembly", /resolveEndCardStrict\(EP, \{/.test(src));
}

fs.rmSync(ROOT, { recursive: true, force: true });
console.log(`\nendcard_scope_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
