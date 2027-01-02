/* Reading outside the project is a decision, so it goes through one door.
 *
 * Independent review, 2 Jan 2027: rules were reading another project's registry, and the
 * only guard was a text pattern that matched one file. Every read of a system path now
 * passes through systemReadSync, which refuses anything not on this reviewed list, so a
 * new read is a deliberate entry here rather than a quiet `path.join(ctx.systemDir, ...)`.
 */
import fs from "node:fs";
import path from "node:path";

/* every system path a rule or a tool may read, and why */
export const REVIEWED_SYSTEM_READS = {
  "config/constitution.json": "the rules themselves",
  "config/grades.json": "the registered grade identities",
  "config/map_zoom.json": "the map zoom ceilings",
  "config.json": "where the browser lives",
  "gov/reference_standards.json": "the named reference per element type",
  "docs/DECISIONS_LOCKED.json": "the owner's locked decisions",
  "docs/OLD_EPISODE_SPECS.json": "the old episode specs a selftest fixture compares against",
  "docs/SFX_CUES_APPROVED.json": "the owner's approved cue sheet, only when an episode declares sfxCues: system",
  "data/materials_manifest.json": "the licence record of every asset the system holds",
  "assets/sfx/manifest.json": "the sound library's own manifest",
  "assets/logo130.png": "the channel logo",
  "engine/block.html": "the renderer the rule judges",
  "engine/map.js": "the map renderer",
  "engine/templates.js": "the element templates",
  "engine/gold_rule.js": "the gold rule's own definition",
  "engine/title_font.js": "the one title face",
  "engine/title_purpose.js": "the title purpose table",
  "engine/title_timeline.js": "the title timeline model",
  "engine/title_useful.js": "the title usefulness table",
};

const reads = [];

export function systemPath(ctx, rel) {
  return path.resolve(ctx.systemDir || ".", rel);
}

/* read a system file, or refuse */
export function systemReadSync(ctx, rel, { encoding = "utf8" } = {}) {
  const key = String(rel).replace(/^\.?\//, "");
  const reviewed = Object.keys(REVIEWED_SYSTEM_READS).some((r) => key === r || key.startsWith(r.replace(/\/$/, "") + "/"));
  if (!reviewed) throw new Error(`systemRead refused: ${key} is not on the reviewed list — a read outside the project has to be a decision, not a path.join`);
  const p = systemPath(ctx, key);
  if (!fs.existsSync(p)) return null;
  reads.push({ path: key, at: new Date().toISOString() });
  return fs.readFileSync(p, encoding);
}

export function systemExists(ctx, rel) {
  return fs.existsSync(systemPath(ctx, rel));
}

/* the reads this process actually made */
export function systemReadsMade() { return [...reads]; }

/* every direct read of a system path, by file, for the audit to judge */
const DIRECT = [/path\.join\(\s*ctx\.systemDir/g, /path\.join\(\s*sys\s*,/g, /path\.join\(\s*SYSTEM\s*,/g, /path\.join\(\s*SYSTEM_DIR\s*,/g];
export function scanDirectSystemReads(root, { skip = [] } = {}) {
  const out = {};
  for (const dir of ["bin", "engine"]) {
    const d = path.join(root, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      if (!/\.(mjs|js)$/.test(f) || /_?tests?\.mjs$/.test(f)) continue;
      const rel = `${dir}/${f}`;
      if (skip.includes(rel)) continue;
      const src = fs.readFileSync(path.join(d, f), "utf8");
      const n = DIRECT.reduce((a, re) => a + (src.match(re) || []).length, 0);
      if (n) out[rel] = n;
    }
  }
  return out;
}
