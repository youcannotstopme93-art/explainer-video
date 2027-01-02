/* Every second of a block must have a picture.
 *
 * Owner's finding (1 Jan 2027): a 5-second generated plate was bound to a
 * 30-second block, and the render put the clip on screen for 5 s and black for
 * the other 25. Nothing refused: the block reported "ok", the chunks were
 * written, and the gate only ever looked at the film afterwards. A block whose
 * materials cannot fill its own length is a broken block, and it must stop the
 * render instead of producing a hole.
 *
 * The measurement is ffprobe's own duration of each material on disk, never a
 * number the episode declares. A shot may declare how much of itself it uses;
 * coverage is the smaller of the declared length and the file's real length, so
 * a 30-second file declared as 5 seconds covers 5.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/* 1 ms. This is the resolution of ffprobe's own duration, not a creative
 * margin: a block covered to 29.9995 s is covered, one covered to 24.97 s is not. */
export const EPS = 0.001;

export function probeDuration(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file],
    { encoding: "utf8", timeout: 60000 });
  const d = Number(String(r.stdout || "").trim());
  return Number.isFinite(d) && d > 0 ? d : null;
}

/* A block's picture is its shots in order; a block with no shots has one
 * material, its plate. Nothing else counts as picture. */
export function partsOf(block) {
  const shots = Array.isArray(block.shots) ? block.shots.filter(Boolean) : [];
  /* a shot names its picture as `path` or as `material`, and its length as `seconds`
   * or as the span between its start and end: a derived shot carries material and
   * start/end, and reading only `path` made it invisible to coverage */
  if (shots.length) return shots.map((s, i) => ({
    index: i + 1,
    path: s.path ?? s.material ?? block.plate ?? null,
    declared: typeof s.seconds === "number" ? s.seconds
      : (typeof s.start === "number" && typeof s.end === "number" ? +(s.end - s.start).toFixed(3) : null),
  })).filter((p) => p.path);
  return block.plate ? [{ index: 1, path: block.plate, declared: null }] : [];
}

export function coverageOf(ep, epDir) {
  const out = [];
  for (const b of ep.blocks || []) {
    const parts = partsOf(b);
    const seconds = Number(b.seconds) || 0;
    let covered = 0;
    const detail = [];
    for (const p of parts) {
      const f = path.isAbsolute(p.path) ? p.path : path.resolve(epDir, p.path);
      if (!fs.existsSync(f)) { detail.push({ ...p, dur: null, used: 0, why: "not on disk" }); continue; }
      const dur = probeDuration(f);
      if (dur === null) { detail.push({ ...p, dur: null, used: 0, why: "no readable duration" }); continue; }
      const used = p.declared === null ? dur : Math.min(dur, p.declared);
      covered += used;
      detail.push({ ...p, dur: +dur.toFixed(4), used: +used.toFixed(4) });
    }
    const missing = +(seconds - covered).toFixed(3);
    out.push({ block: b.id, seconds: +seconds.toFixed(3), covered: +covered.toFixed(3),
      missing: missing > 0 ? missing : 0, parts: detail, ok: missing <= EPS });
  }
  return out;
}

export function formatLine(r) {
  const head = `${r.block}: materials cover ${r.covered.toFixed(3)}s of ${r.seconds.toFixed(3)}s`;
  return r.ok ? head : `${head} — ${r.missing.toFixed(3)}s has no picture`;
}

export function failuresOf(rows) { return rows.filter((r) => !r.ok); }

/* the render path calls this before it opens a browser: a block with a hole is
 * a refusal, not a black stretch in the film */
export function assertCovered(ep, epDir, onlyBlocks) {
  const rows = coverageOf(ep, epDir);
  const sel = onlyBlocks && onlyBlocks.length ? rows.filter((r) => onlyBlocks.includes(r.block)) : rows;
  const bad = failuresOf(sel);
  for (const r of bad) console.error(`coverage: ${formatLine(r)}`);
  if (bad.length) {
    const total = +bad.reduce((s, r) => s + r.missing, 0).toFixed(3);
    console.error(`coverage: ${bad.length} block(s) have ${total}s with no picture — refusing to render`);
    return { ok: false, rows: sel, bad };
  }
  return { ok: true, rows: sel, bad: [] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const epDir = path.resolve(process.argv[2] || "projects/roanoke_v6");
  const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
  const rows = coverageOf(ep, epDir);
  for (const r of rows) console.log(formatLine(r));
  const bad = failuresOf(rows);
  console.log(`coverage: ${rows.length - bad.length}/${rows.length} blocks covered; ${bad.length} short`);
  process.exit(bad.length ? 1 : 0);
}
