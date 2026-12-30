#!/usr/bin/env node
// The asset chain: registry → render manifest → the file on disk.
//
// The gate checked neither end: it never read the asset registry, and the render
// manifest recorded no asset hash, so a film could be built from bytes nobody
// approved and nothing noticed — the logo in the delivered film is that case.
// A row is PASS only when the registry's sha256, the manifest's sha256 and the
// file's own sha256 are the same value. An absent record is FAIL, not UNVERIFIED:
// a missing link is a broken chain, not an unknown one.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const sha = (p) => {
  const h = crypto.createHash("sha256"); const fd = fs.openSync(p, "r"); const b = Buffer.allocUnsafe(1 << 20);
  try { let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest("hex");
};
const regPath = opt("registry"), manPath = opt("manifest"), root = opt("root", "."), system = opt("system", ".");
if (!regPath || !manPath) { console.error("--registry and --manifest are required"); process.exit(2); }
const reg = JSON.parse(fs.readFileSync(regPath, "utf8"));
const man = JSON.parse(fs.readFileSync(manPath, "utf8"));
const manAssets = man.assets || (man.film_inputs && man.film_inputs.assets) || null;
if (!manAssets || !manAssets.length) {
  console.error("FAIL the render manifest records no asset hash — the chain has no middle link");
  process.exit(1);
}
const byId = new Map(manAssets.map((a) => [a.registry_id || a.id, a]));
const rows = [];
for (const a of (reg.assets || [])) {
  const id = a.id, rec = byId.get(id);
  const row = { id, registry: a.sha256 || null, manifest: rec ? rec.sha256 : null, disk: null, result: "FAIL", why: "" };
  if (!row.registry) { row.why = "no sha256 in the registry"; rows.push(row); continue; }
  if (!rec) { row.result = "UNUSED"; row.why = "not in this render — the manifest records what entered the film"; rows.push(row); continue; }
  const rel = rec.path || a.local_file || a.filename;
  const p = path.resolve(rec.base === "system" ? system : root, rel);
  if (!fs.existsSync(p)) { row.why = `file not found at ${rel}`; rows.push(row); continue; }
  row.disk = sha(p);
  if (row.registry !== row.manifest) row.why = "registry and manifest disagree";
  else if (row.manifest !== row.disk) row.why = "the file on disk is not the recorded file";
  else { row.result = "PASS"; row.why = "registry = manifest = disk"; }
  rows.push(row);
}
const used = rows.filter((r) => r.result !== "UNUSED");
const bad = used.filter((r) => r.result !== "PASS");
if (args.includes("--json")) console.log(JSON.stringify({ rows, bad: bad.length }, null, 1));
else {
  for (const r of rows) console.log(`${r.result.padEnd(5)} ${String(r.id).padEnd(28)} ${String(r.registry).slice(0,16)} ${String(r.manifest).slice(0,16)} ${String(r.disk).slice(0,16)}  ${r.why}`);
  console.log(`\n${rows.length} registry assets · ${used.length} used in this render · ${used.length - bad.length} PASS · ${bad.length} FAIL · ${rows.length - used.length} UNUSED`);
}
process.exit(bad.length ? 1 : 0);
