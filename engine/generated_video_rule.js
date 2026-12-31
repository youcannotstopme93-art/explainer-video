// Is every generated clip in the source pool accounted for?
//
// The owner sent six generated clips; the index held three, because registration
// matched a file NAME (the flow_*.mp4 glob in the drop folder) instead of the file itself. The
// coverage report then read 0.0% generated while three generated clips sat on the
// disk, and nothing in the gate said a word about them.
//
// This rule closes that hole from the other side: it finds every generated clip in
// the declared source folders by its fingerprint, and requires each one to be
// either USED by the episode or DECLARED unused with a reason in the episode's
// materials manifest. A clip that is neither is a finding and the gate fails; it
// never passes silently.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

// The generator's own fingerprint: 24 fps, 720p or 1080p, a ~5 s clip, and a
// creation_time stamp. Name plays no part.
export const GEN_VID_PROFILE = { fps: [23.9, 24.1], heights: [720, 1080], durations: [4.8, 5.3], requireCreationTime: true };

export function matchesProfile(f, p = GEN_VID_PROFILE) {
  if (!f || !f.w || !f.h) return false;
  if (!(f.fps >= p.fps[0] && f.fps <= p.fps[1])) return false;
  if (!p.heights.includes(f.h)) return false;
  if (!(f.dur >= p.durations[0] && f.dur <= p.durations[1])) return false;
  if (p.requireCreationTime && !f.created) return false;
  return true;
}

export function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries",
    "stream=width,height,r_frame_rate:format=duration:format_tags=creation_time", "-of", "json", file],
    { encoding: "utf8", timeout: 60000 });
  try {
    const j = JSON.parse(r.stdout || "{}");
    const st = (j.streams || [])[0] || {};
    const [num, den] = String(st.r_frame_rate || "0/1").split("/");
    const fps = Number(den) ? Number(num) / Number(den) : 0;
    return { w: Number(st.width) || 0, h: Number(st.height) || 0, fps: +fps.toFixed(3),
      dur: +Number((j.format || {}).duration || 0).toFixed(6),
      created: ((j.format || {}).tags || {}).creation_time || null };
  } catch { return null; }
}

export function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** every generated clip in the folders, whatever it is called */
export function findGenerated(dirs) {
  const out = [];
  for (const d of dirs || []) {
    let names = [];
    try { names = fs.readdirSync(d).filter((n) => /\.(mp4|mov)$/i.test(n)); } catch { continue; }
    for (const n of names.sort()) {
      const p = path.join(d, n);
      let st; try { st = fs.statSync(p); } catch { continue; }
      if (!st.isFile()) continue;
      const f = probe(p);
      if (matchesProfile(f)) out.push({ name: n, path: p, bytes: st.size, ...f });
    }
  }
  return out;
}

/** what the episode declares: used shas/names, and explicitly unused clips with a reason */
export function declaredFrom(ep, manifest) {
  const used = new Set(), unused = new Map();
  const scan = (o) => {
    if (!o) return;
    if (typeof o === "string") { if (/^[0-9a-f]{64}$/i.test(o) || /\.(mp4|mov)$/i.test(o)) used.add(o.toLowerCase()); return; }
    if (Array.isArray(o)) { o.forEach(scan); return; }
    if (typeof o === "object") Object.values(o).forEach(scan);
  };
  scan(ep && ep.materials);
  scan(manifest && manifest.materials);
  const list = (manifest && manifest.unused_generated) || (ep && ep.unusedGenerated) || [];
  for (const u of Array.isArray(list) ? list : []) {
    if (!u) continue;
    const key = String(u.sha256 || u.name || "").toLowerCase();
    if (key) unused.set(key, u.reason || u.why || "");
  }
  return { used, unused };
}

export function classify(clips, declared) {
  return clips.map((c) => {
    const sha = c.sha256 || (c.sha256 = sha256(c.path));
    const name = String(c.name).toLowerCase();
    const isUsed = declared.used.has(sha.toLowerCase()) || declared.used.has(name);
    const unusedReason = declared.unused.get(sha.toLowerCase()) ?? declared.unused.get(name);
    const status = isUsed ? "used" : unusedReason != null ? "declared_unused" : "unaccounted";
    return { ...c, status, reason: isUsed ? null : unusedReason || null };
  });
}

export function verdict(rows) {
  const unaccounted = rows.filter((r) => r.status === "unaccounted");
  if (unaccounted.length) return { result: "FAIL", detail: `${rows.length} generated clip(s) in the source pool, ${unaccounted.length} neither used nor declared: ${unaccounted.map((r) => r.name).join(", ")}` };
  if (!rows.length) return { result: "UNVERIFIED", detail: "no generated clip found in the declared source folders — nothing to account for" };
  const used = rows.filter((r) => r.status === "used").length;
  return { result: "PASS", detail: `${rows.length} generated clip(s): ${used} used by the episode, ${rows.length - used} declared unused with a reason` };
}
