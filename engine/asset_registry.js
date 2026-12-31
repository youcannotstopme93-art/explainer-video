// The asset registry: one index of every input the system can see.
//
// The problem this exists to end: a file lives in one place and is invisible to
// the rest of the system. Three generated clips sat on the disk while the
// coverage report read 0.0% generated, because the index matched a file NAME and
// the report read a different list. Nothing was missing; nothing was connected.
//
// So the registry indexes by CONTENT (sha256), never by name or place. A file is
// one entry however many times and wherever it appears, every path and name it
// carried is kept with it, and a source that cannot be read is recorded as
// UNIMPORTED with its reason instead of disappearing. Everything else reads this
// one file: the gate, the coverage measurement, and the completeness report that
// has to exist before a build starts.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

export const REGISTRY_VERSION = 1;

const VIDEO = [".mp4", ".mov", ".webm", ".mkv", ".m4v"];
const IMAGE = [".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".svg"];
const AUDIO = [".wav", ".mp3", ".m4a", ".aac", ".flac", ".ogg"];

export function kindOf(file) {
  const e = path.extname(file).toLowerCase();
  if (VIDEO.includes(e)) return "video";
  if (IMAGE.includes(e)) return "image";
  if (AUDIO.includes(e)) return "audio";
  if (e === ".json") return "json";
  if (e === ".md" || e === ".txt") return "text";
  return "unknown";
}

export function sha256File(file) {
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(1 << 20);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return h.digest("hex");
}

/** what the file itself says it is: resolution, fps, duration, creation time */
export function probeMedia(file, kind) {
  if (kind !== "video" && kind !== "audio") return null;
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries",
    "stream=codec_type,width,height,r_frame_rate:format=duration:format_tags=creation_time",
    "-of", "json", file], { encoding: "utf8", timeout: 60000 });
  try {
    const j = JSON.parse(r.stdout || "{}");
    const st = (j.streams || []).find((s) => s.codec_type === "video") || (j.streams || [])[0] || {};
    const [num, den] = String(st.r_frame_rate || "0/1").split("/");
    return { w: Number(st.width) || null, h: Number(st.height) || null,
      fps: Number(den) ? +(Number(num) / Number(den)).toFixed(3) : null,
      duration_s: +Number((j.format || {}).duration || 0).toFixed(3) || null,
      creation_time: ((j.format || {}).tags || {}).creation_time || null };
  } catch { return null; }
}

/** every file under a directory, at any depth, without following a loop */
export function walk(dir, out = [], seen = new Set(), excludes = null, stats = null) {
  if (stats == null) stats = { excluded: 0 };
  const skip = (name) => excludes && excludes.includes(name);
  let real;
  try { real = fs.realpathSync(dir); } catch { return out; }
  if (seen.has(real)) return out;
  seen.add(real);
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of names) {
    const p = path.join(dir, e.name);
    if (skip(e.name)) { stats.excluded += 1; continue; }
    if (e.isDirectory()) walk(p, out, seen, excludes, stats);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/**
 * Import one declared source. A source is IMPORTED when its files were read, and
 * UNIMPORTED with a reason when it could not be reached — never absent, and never
 * silently turned into an unknown material.
 */
export function importSource(src, cache = null) {
  const id = src.id || src.path;
  if (src.kind === "unavailable")
    return { id, path: src.path || null, status: "UNIMPORTED", reason: src.why || "declared unavailable, no reason given", files: [] };
  if (!src.path) return { id, path: null, status: "UNIMPORTED", reason: "source declares no path", files: [] };
  let st;
  try { st = fs.statSync(src.path); } catch (e) {
    return { id, path: src.path, status: "UNIMPORTED", reason: `not reachable: ${e.code || e.message}`, files: [] };
  }
  const list = st.isDirectory() ? walk(src.path) : [src.path];
  const files = [];
  for (const f of list) {
    let s;
    try { s = fs.statSync(f); } catch { continue; }
    if (!s.isFile()) continue;
    /* a file already hashed at the same size and mtime is not hashed again: the
     * census of a large disk has to be finishable across runs */
    const hit = cache && cache.get(f);
    let sha;
    if (hit && hit.bytes === s.size && hit.mtimeMs === s.mtimeMs) sha = hit.sha256;
    else { try { sha = sha256File(f); } catch (e) { files.push({ path: f, error: e.message }); continue; } }
    files.push({ path: f, name: path.basename(f), bytes: s.size, sha256: sha, kind: kindOf(f), mtimeMs: s.mtimeMs });
  }
  return { id, path: src.path, status: "IMPORTED", reason: null, files };
}

/**
 * Merge an import into a registry. One entry per content: a second path is kept
 * with the entry and counted as a duplicate, never as a second asset.
 */
export function mergeInto(registry, imported) {
  const reg = registry && registry.entries ? registry : { version: REGISTRY_VERSION, entries: {}, sources: [] };
  /* a source imported in batches keeps a running count, not the last batch's */
  const prev = (reg.sources || []).find((s) => s.id === imported.id);
  reg.sources = (reg.sources || []).filter((s) => s.id !== imported.id);
  /* a source imported in batches reports the size of the source and how far it got,
   * not a sum that grows every time a batch is re-read */
  const processed = imported.processed != null ? imported.processed
    : (prev && prev.status === "IMPORTED" && imported.status === "IMPORTED" ? (prev.processed || 0) : 0) + imported.files.length;
  reg.sources.push({ id: imported.id, path: imported.path, status: imported.status, reason: imported.reason,
    files: imported.total != null ? imported.total : (prev ? prev.files : imported.files.length), processed });
  for (const f of imported.files) {
    if (!f.sha256) continue;
    const e = reg.entries[f.sha256] || (reg.entries[f.sha256] = {
      sha256: f.sha256, bytes: f.bytes, kind: f.kind, names: [], paths: [], sources: [], media: null });
    if (!e.names.includes(f.name)) e.names.push(f.name);
    if (!e.paths.includes(f.path)) e.paths.push(f.path);
    if (!e.sources.includes(imported.id)) e.sources.push(imported.id);
    if (f.mtimeMs) { e.path_meta = e.path_meta || {}; e.path_meta[f.path] = { bytes: f.bytes, mtimeMs: f.mtimeMs }; }
    if (!e.media && (e.kind === "video" || e.kind === "audio")) e.media = probeMedia(f.path, e.kind);
  }
  return reg;
}

export function saveRegistry(file, reg) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...reg, updated_at: new Date().toISOString() }, null, 1));
  return file;
}

export function loadRegistry(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return { version: REGISTRY_VERSION, entries: {}, sources: [] }; }
}

/**
 * The completeness report that has to exist before a build: every state counted
 * with its reason, so no input can vanish and no shot can enter a film without a
 * known asset.
 * @param {object} reg the registry
 * @param {{usedShas?:Set<string>, rejected?:Map<string,string>, unverified?:Set<string>}} usage
 */
export function completeness(reg, usage = {}) {
  const used = usage.usedShas || new Set();
  const rejected = usage.rejected || new Map();
  const unverified = usage.unverified || new Set();
  const entries = Object.values(reg.entries || {});
  const rows = entries.map((e) => {
    const state = rejected.has(e.sha256) ? "rejected"
      : used.has(e.sha256) ? "used"
      : unverified.has(e.sha256) ? "unverified"
      : "unused";
    return { sha256: e.sha256, name: e.names[0], paths: e.paths.length, kind: e.kind, state,
      reason: state === "rejected" ? rejected.get(e.sha256) : null };
  });
  const count = (s) => rows.filter((r) => r.state === s).length;
  const duplicates = rows.filter((r) => r.paths > 1);
  const unavailable = (reg.sources || []).filter((s) => s.status !== "IMPORTED");
  return {
    discovered: rows.length,
    indexed: rows.length,
    used: count("used"),
    unused: count("unused"),
    duplicate: duplicates.length,
    unverified: count("unverified"),
    rejected: count("rejected"),
    duplicates_detail: duplicates.map((r) => ({ name: r.name, paths: r.paths })),
    unimportered_sources: unavailable.map((s) => ({ id: s.id, path: s.path, reason: s.reason })),
    rows,
  };
}

/** path → {sha256, bytes, mtimeMs} for every entry already in the registry */
export function cacheFrom(reg) {
  const m = new Map();
  for (const e of Object.values((reg && reg.entries) || {}))
    for (const [p, meta] of Object.entries(e.path_meta || {}))
      m.set(p, { sha256: e.sha256, bytes: meta.bytes, mtimeMs: meta.mtimeMs });
  return m;
}

/** a source list with the sources this machine actually has */
export function loadSources(file, key = "sources") {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    const list = key && j[key] !== undefined ? j[key] : j.sources;
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
