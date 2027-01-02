// The system's materials manifest: every indexed asset with where it came from, what
// it is, and what its licence actually says.
//
// The registry knows content and place. The import reports know the licence a source
// stated. This joins them, and anything the join cannot answer is UNVERIFIED — never
// silently "fine".
//   node bin/materials_manifest.mjs [--out data/materials_manifest.json]
import fs from "node:fs";
import path from "node:path";
import { loadRegistry } from "../engine/asset_registry.js";
import { systemReadSync } from "../engine/system_read.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const out = (() => { const i = args.indexOf("--out"); return i >= 0 ? args[i + 1] : path.join(SYSTEM, "data", "materials_manifest.json"); })();
const reg = loadRegistry(path.join(SYSTEM, "data", "asset_registry.json"));

/* licence records, keyed by the sha the import measured from the disk */
const licences = new Map();
const readReport = (rel) => { try { const t = systemReadSync({ systemDir: SYSTEM }, rel); return t ? JSON.parse(t) : null; } catch { return null; } };
for (const rel of ["data/stock_expansion_import.json", "data/archive_import.json"]) {
  const rep = readReport(rel);
  if (!rep) continue;
  for (const r of Object.values(rep.rows || {})) {
    const sha = (r.sha256_disk || "").toLowerCase();
    if (!sha || r.status !== "IMPORTED") continue;
    licences.set(sha, {
      licence: r.license || r.rights_status || null,
      licence_status: r.license || r.rights_status ? "stated by the source" : "UNVERIFIED",
      source_page: r.source_page || null, author: r.author || null, title: r.title || null,
      institution: r.institution || null, credit_line: r.credit_line || null, notes: r.notes || null,
      url: r.url || null, report: rel });
  }
}

const rows = Object.values(reg.entries || {}).map((e) => {
  const l = licences.get(e.sha256) || null;
  const isOwn = (e.sources || []).some((s) => /fixture|episode-project|delivered-film-out/.test(s));
  const status = l ? (l.licence ? "STATED" : "UNVERIFIED") : isOwn ? "OWN_OR_DERIVED" : "UNVERIFIED";
  return {
    sha256: e.sha256, bytes: e.bytes, kind: e.kind, names: e.names, paths: e.paths, sources: e.sources,
    media: e.media, audio: e.audio || null,
    licence: l && l.licence ? l.licence : null,
    licence_status: status,
    provenance: l ? { source_page: l.source_page, author: l.author, title: l.title, institution: l.institution, credit_line: l.credit_line, notes: l.notes, url: l.url, report: l.report } : null,
  };
});
const count = (s) => rows.filter((r) => r.licence_status === s).length;
const manifest = {
  at: new Date().toISOString(),
  note: "One manifest for every indexed asset. STATED = the source's own licence record; OWN_OR_DERIVED = the project's own material or a derivative; UNVERIFIED = no licence record exists, and it must not be treated as cleared.",
  counts: { total: rows.length, STATED: count("STATED"), OWN_OR_DERIVED: count("OWN_OR_DERIVED"), UNVERIFIED: count("UNVERIFIED") },
  materials: rows,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(manifest, null, 1));
console.log(JSON.stringify(manifest.counts));
console.log(`→ ${path.relative(SYSTEM, out)}`);
