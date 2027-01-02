/* The coverage gate must refuse a block that cannot fill its own length.
 *
 * Owner's finding (1 Jan 2027): a 5-second generated plate on a 30-second block
 * rendered 5 seconds of picture and 25 seconds of black, and every report said
 * the block was fine. These cases pin the gate to the material on disk: a
 * covered block passes, a short one is refused with the block and the seconds
 * that have no picture, a declared length smaller than the file is honoured,
 * a missing file is a refusal, and the real render path stops before it renders.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { coverageOf, formatLine, failuresOf } from "./material_coverage.mjs";

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = "/tmp/mc_fix";
fs.rmSync(root, { recursive: true, force: true });
fs.mkdirSync(root, { recursive: true });
const mk = (name, secs) => {
  const f = path.join(root, name);
  spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `testsrc=size=320x180:rate=25:duration=${secs}`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", f], { timeout: 120000 });
  return f;
};
const long = mk("long30.mp4", 30);
const short = mk("short5.mp4", 5.034667);

const ep = (block) => ({ blocks: [block] });

/* 1 · a block whose single material fills it passes */
{
  const rows = coverageOf(ep({ id: "a", seconds: 30, plate: long }), root);
  check("a 30s material covers a 30s block", rows[0].ok, formatLine(rows[0]));
}

/* 2 · the owner's case: 5.0347s of material on a 30s block is refused, with the gap named */
{
  const rows = coverageOf(ep({ id: "b13", seconds: 30, plate: short }), root);
  const line = formatLine(rows[0]);
  check("a 5.035s plate on a 30s block is refused", !rows[0].ok, line);
  check("the refusal names the block and the seconds with no picture",
    /^b13: materials cover 5\.0\d\ds of 30\.000s — 2[45]\.\d+s has no picture$/.test(line), line);
}

/* 3 · a shot declares how much of itself it uses: a 30s file declared 5s covers 5s */
{
  const rows = coverageOf(ep({ id: "c", seconds: 30, shots: [{ path: long, seconds: 5 }] }), root);
  check("a declared shot length smaller than the file is honoured", !rows[0].ok && Math.abs(rows[0].covered - 5) < 0.01, formatLine(rows[0]));
}

/* 4 · shots add up */
{
  const rows = coverageOf(ep({ id: "d", seconds: 30, shots: [{ path: short, seconds: 5.034667 }, { path: long, seconds: 24.965333 }] }), root);
  check("two shots that add up to the block cover it", rows[0].ok, formatLine(rows[0]));
}

/* 5 · a material that is not on disk is a refusal, not a zero */
{
  const rows = coverageOf(ep({ id: "e", seconds: 30, plate: path.join(root, "nope.mp4") }), root);
  check("a missing material is refused", !rows[0].ok && rows[0].parts[0].why === "not on disk", formatLine(rows[0]));
}


/* the build now refuses to start until the episode's authoritative closers are
 * on disk and match their registered sha (owner, 2027-01-01). A fixture that
 * wants to exercise the coverage gate has to satisfy that precondition first,
 * with its own synthetic registry — never with a real asset. */
const cardFor = (dir, name, body) => {
  const p = path.join(dir, name);
  fs.writeFileSync(p, body);
  return p;
};
/* the build runs on one pinned, complete alignment before it renders; the
 * fixtures carry one so these cases measure coverage and not a missing pin */
const pinFor = (dir) => {
  const body = JSON.stringify({ tokens: [{ text: "نار", start: 0.5, end: 1.0, status: "exact", kind: "content" }] });
  fs.writeFileSync(path.join(dir, "words.json"), body);
  return { file: "words.json", sha256: crypto.createHash("sha256").update(body).digest("hex") };
};
const registryFor = (dir, cardPath) => {
  const reg = { assets: [{ id: "fixture.card", filename: path.basename(cardPath), sha256: crypto.createHash("sha256").update(fs.readFileSync(cardPath)).digest("hex"), authoritative: true, status: "approved" }] };
  fs.writeFileSync(path.join(dir, "fixture_registry.json"), JSON.stringify(reg, null, 1));
  return "fixture_registry.json";
};

/* 6 · wiring: the render path refuses before it renders anything */
{
  const dir = path.join(root, "ep_uncovered");
  fs.mkdirSync(dir, { recursive: true });
  const card = cardFor(dir, "fixture_card.mp4", "synthetic fixture card, not an asset");
  const reg = registryFor(dir, card);
  const bad = { id: "fixture_uncovered", wordsAlignment: pinFor(dir), registry: reg, endCard: "fixture_card.mp4", fps: 30, blocks: [{ id: "zz_fixture", seconds: 30, srcFps: 25, plate: short, titles: [], elements: [] }], materials: [] };
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify(bad, null, 1));
  const r = spawnSync("node", ["bin/basira.mjs", dir, "--only=render", "--blocks=zz_fixture"], { encoding: "utf8", timeout: 120000 });
  const out = `${r.stdout || ""}${r.stderr || ""}`;
  check("the render path exits non-zero on an uncovered block", r.status !== 0, `exit ${r.status}`);
  check("the render path prints the block and the missing seconds",
    /coverage: zz_fixture: materials cover 5\.0\d\ds of 30\.000s — 2[45]\.\d+s has no picture/.test(out),
    out.split("\n").filter(Boolean).slice(-2).join(" | "));
  const chunks = path.join(dir, "out", "chunks");
  const wrote = fs.existsSync(chunks) ? fs.readdirSync(chunks).filter((f) => f.startsWith("zz_fixture") && f.endsWith(".mp4")) : [];
  check("nothing was rendered for the refused block", wrote.length === 0, `${wrote.length} chunk file(s) for zz_fixture`);
}

/* 7 · stub injection: with a coverage check that always says yes, the same
 * uncovered block renders — so the refusal is the gate doing it, not luck */
{
  const dir = path.join(root, "ep_stub");
  fs.mkdirSync(dir, { recursive: true });
  const one = mk("one1.mp4", 1);
  const card2 = cardFor(dir, "fixture_card.mp4", "synthetic fixture card, not an asset");
  const reg2 = registryFor(dir, card2);
  const ep2 = { id: "fixture_stub", wordsAlignment: pinFor(dir), registry: reg2, endCard: "fixture_card.mp4", fps: 30, blocks: [{ id: "zz_stub", seconds: 2, srcFps: 25, plate: one, titles: [], elements: [] }], materials: [] };
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify(ep2, null, 1));
  const plain = spawnSync("node", ["bin/basira.mjs", dir, "--only=render", "--blocks=zz_stub"], { encoding: "utf8", timeout: 120000 });
  const plainOut = `${plain.stdout || ""}${plain.stderr || ""}`;
  check("without the stub the same fixture is refused", plain.status !== 0 && /has no picture/.test(plainOut), `exit ${plain.status}`);

  const mod = "bin/material_coverage.mjs";
  const backup = fs.readFileSync(mod);
  const sha = crypto.createHash("sha256").update(backup).digest("hex");
  try {
    fs.writeFileSync(mod, 'export const EPS = 0.001;\nexport function coverageOf() { return []; }\nexport function failuresOf() { return []; }\nexport function formatLine() { return ""; }\nexport function assertCovered() { return { ok: true, rows: [], bad: [] }; }\n');
    const stubbed = spawnSync("node", ["bin/basira.mjs", dir, "--only=render", "--blocks=zz_stub"], { encoding: "utf8", timeout: 120000 });
    const stubOut = `${stubbed.stdout || ""}${stubbed.stderr || ""}`;
    check("with a passing stub the same fixture is no longer refused by coverage",
      !/has no picture/.test(stubOut), `exit ${stubbed.status}`);
  } finally {
    fs.writeFileSync(mod, backup);
    const after = crypto.createHash("sha256").update(fs.readFileSync(mod)).digest("hex");
    check("the gate module is restored byte for byte after the stub", after === sha, after.slice(0, 16));
  }
}

process.exit(fails ? 1 : 0);
