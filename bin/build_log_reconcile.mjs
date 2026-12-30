#!/usr/bin/env node
/* Reconcile out/build_log.json: one record per declared block, the newest.
 *
 * A per-block render loop writes one log per block, so the file accumulates
 * several records for the same block — including attempts that failed hours
 * earlier and were re-rendered successfully. RENDER_COMPLETE reads every record
 * it finds, so a stale failure fails a block that is on disk and complete.
 *
 * This does not delete anything and does not decide anything: it keeps the
 * newest record per block (with all of that record's attempts inside it), states
 * how many records it read, and puts the filesystem evidence next to it — the
 * chunk count per block and the newest chunk's mtime. A block whose newest
 * record is not ok stays not ok.
 *
 *   node bin/build_log_reconcile.mjs <episodeDir>
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const epDir = process.argv[2] || "/tmp/roanoke_new";
const out = path.join(epDir, "out");
const logFile = path.join(out, "build_log.json");
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const declared = (ep.blocks || []).map((b) => b.id);

const raw = fs.readFileSync(logFile);
const sha = crypto.createHash("sha256").update(raw).digest("hex");
const before = JSON.parse(raw.toString("utf8"));
const backup = path.join(out, `build_log.before-reconcile-${sha.slice(0, 12)}.json`);
fs.writeFileSync(backup, raw);

const records = before.blocks || [];
const newest = new Map();
for (const r of records) {
  const key = r.id;
  const stamp = String(r.started_at || r.at || "");
  const cur = newest.get(key);
  if (!cur || stamp > String(cur.started_at || cur.at || "")) newest.set(key, r);
}

const chunksDir = path.join(out, "chunks");
const evidence = {};
for (const id of declared) {
  const files = fs.existsSync(chunksDir) ? fs.readdirSync(chunksDir).filter((f) => f.startsWith(id + "_") && f.endsWith(".mp4") && !f.includes("part")) : [];
  const newestMtime = files.length ? files.map((f) => fs.statSync(path.join(chunksDir, f)).mtimeMs).sort().pop() : null;
  evidence[id] = { chunks: files.length, newest_chunk_at: newestMtime ? new Date(newestMtime).toISOString() : null };
}

const blocks = declared.map((id) => {
  const rec = newest.get(id) || { id, status: "missing" };
  return { ...rec, chunks_on_disk: evidence[id].chunks, newest_chunk_at: evidence[id].newest_chunk_at };
});
const failed = blocks.filter((b) => b.status !== "ok").map((b) => b.id);

const after = {
  ...before,
  blocks,
  failed,
  reconciled: {
    at: new Date().toISOString(),
    rule: "one record per declared block, the newest by started_at/at; every record's own attempts kept",
    records_read: records.length,
    records_kept: blocks.length,
    backup: path.basename(backup),
    backup_sha256: sha,
    evidence: "chunks_on_disk and newest_chunk_at are read from out/chunks at reconciliation time",
  },
};
fs.writeFileSync(logFile, JSON.stringify(after, null, 1));
console.log(`records read ${records.length} -> kept ${blocks.length} (one per declared block)`);
console.log(`backup ${path.basename(backup)} sha256 ${sha}`);
console.log(`failed: ${failed.length ? failed.join(", ") : "none"}`);
for (const id of declared) {
  const b = after.blocks.find((x) => x.id === id);
  if (b.status !== "ok" || b.chunks_on_disk < 3) console.log(`  ${id}: status=${b.status} chunks_on_disk=${b.chunks_on_disk}`);
}
