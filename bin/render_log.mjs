#!/usr/bin/env node
/* render_log — the state of every block in the render, from the files themselves.
 *
 *   node bin/render_log.mjs <episodeDir> [--json] [--write]
 *
 * For each block: frames needed (seconds x srcFps), frames on disk, whether its
 * chunk exists, and its state — pending / running / rendered / failed. "running"
 * is a .part.mp4 with no finished chunk; "rendered" is a chunk that covers the
 * block. Nothing here is remembered between runs: it is read off the disk.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const EP = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const OUT = path.join(epDir, "out");
const chunks = fs.existsSync(path.join(OUT, "chunks")) ? fs.readdirSync(path.join(OUT, "chunks")) : [];
const rows = [];
for (const b of EP.blocks) {
  const need = Math.ceil(b.seconds * (b.srcFps || 25));
  const fdir = path.join(OUT, "frames", b.id);
  const have = fs.existsSync(fdir) ? fs.readdirSync(fdir).filter((f) => f.startsWith("f_")).length : 0;
  const done = chunks.filter((f) => f.startsWith(`${b.id}_`) && f.endsWith(".mp4") && !f.endsWith(".part.mp4"));
  const part = chunks.filter((f) => f.startsWith(`${b.id}_`) && f.endsWith(".part.mp4"));
  const state = done.length ? "rendered" : part.length ? "running" : have >= need ? "frames-only" : "pending";
  rows.push({ block: b.id, seconds: b.seconds, framesNeeded: need, framesOnDisk: have, chunks: done.length, state });
}
const by = rows.reduce((m, r) => { m[r.state] = (m[r.state] || 0) + 1; return m; }, {});
if (args.includes("--write")) {
  fs.writeFileSync(path.join(epDir, "..", "..", "docs", "RENDER_LOG.json"), JSON.stringify({ at: new Date().toISOString(), head: process.env.GIT_HEAD || null, counts: by, blocks: rows }, null, 1));
}
if (args.includes("--json")) console.log(JSON.stringify({ counts: by, blocks: rows }, null, 1));
else {
  console.log(`blocks: ${rows.length} · ${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  for (const r of rows) console.log(`${r.block}\t${r.state}\tframes ${r.framesOnDisk}/${r.framesNeeded}\tchunks ${r.chunks}`);
}
