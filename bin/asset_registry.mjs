// Build the asset registry from the declared sources, and print the census.
//   node bin/asset_registry.mjs [--sources config/sources.json] [--out data/asset_registry.json] [--report out/asset_census.json]
import fs from "node:fs";
import path from "node:path";
import { importSource, mergeInto, loadRegistry, saveRegistry, completeness, loadSources, cacheFrom, walk, sha256File, kindOf } from "../engine/asset_registry.js";
import { systemReadSync } from "../engine/system_read.mjs";

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
/* the source list is machine configuration, like config.json: the system code carries no path */
const srcFile = arg("sources", path.join(SYSTEM, "config.json"));
const outFile = arg("out", path.join(SYSTEM, "data", "asset_registry.json"));
const repFile = arg("report", path.join(SYSTEM, "out", "asset_census.json"));

const only = arg("only", null);
let sources = loadSources(srcFile, "sources");
/* --only narrows the work, never the record: a declared-unavailable source is
 * always carried into the registry, so the census can never lose it */
if (only) sources = sources.filter((s) => s.id === only || s.kind === "unavailable");
if (!sources.length) { console.error(`no sources declared in ${srcFile} — nothing to import`); process.exit(2); }
let reg = loadRegistry(outFile);
const cache = cacheFrom(reg);
const t0 = Date.now();
let hashed = 0, skipped = 0;
for (const s of sources) {
  if (s.kind === "unavailable" || !s.path) { reg = mergeInto(reg, importSource(s, cache)); continue; }
  let st;
  try { st = fs.statSync(s.path); } catch (e) {
    reg = mergeInto(reg, importSource(s, cache));
    console.log(`UNIMPORTED ${s.id.padEnd(24)} — ${reg.sources.find((x) => x.id === s.id).reason}`);
    continue;
  }
  /* hashed in batches, and the registry is saved after each batch: a census larger
   * than one run window keeps every file it has already read */
  const stats = { excluded: 0 };
  const cfgAll = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
  const excludes = Array.isArray(cfgAll.source_excludes && cfgAll.source_excludes.names) ? cfgAll.source_excludes.names : [];
  const list = st.isDirectory() ? walk(s.path, [], new Set(), excludes, stats) : [s.path];
  const BATCH = 25;
  /* how much of this source the registry already holds: counted from the registry's
   * own paths, so it never goes backwards between runs */
  const held = (root) => Object.values(reg.entries).filter((e) => (e.paths || []).some((p2) => p2 === root || p2.startsWith(root.endsWith("/") ? root : root + "/"))).length;
  let done = held(s.path), failed = 0;
  for (let i = 0; i < list.length; i += BATCH) {
    if (Date.now() - t0 > 80000) { console.log(`  … stopping inside ${s.id} to save progress; run again to continue`); break; }
    const slice = list.slice(i, i + BATCH).map((f) => {
      let s2; try { s2 = fs.statSync(f); } catch { return null; }
      if (!s2.isFile()) return null;
      const hit = cache.get(f);
      let sha;
      if (hit && hit.bytes === s2.size && hit.mtimeMs === s2.mtimeMs) { sha = hit.sha256; skipped++; }
      else { try { sha = sha256File(f); hashed++; } catch { failed++; return null; } }
      return { path: f, name: path.basename(f), bytes: s2.size, sha256: sha, kind: kindOf(f), mtimeMs: s2.mtimeMs };
    }).filter(Boolean);
    done = held(s.path);
    reg = mergeInto(reg, { id: s.id, path: s.path, status: "IMPORTED", reason: null, files: slice, total: list.length, processed: done, excluded: stats.excluded });
    saveRegistry(outFile, reg);
    if (Date.now() - t0 > 90000) break;   // leave room to finish this run cleanly
  }
  console.log(`${"IMPORTED".padEnd(10)} ${s.id.padEnd(24)} ${String(done).padStart(6)}/${list.length} files${failed ? ` · ${failed} unreadable` : ""}`);
}
saveRegistry(outFile, reg);
const rep = completeness(reg);
fs.mkdirSync(path.dirname(repFile), { recursive: true });
fs.writeFileSync(repFile, JSON.stringify({ at: new Date().toISOString(), seconds: +((Date.now() - t0) / 1000).toFixed(1), ...rep }, null, 1));
console.log(`\ndiscovered ${rep.discovered} · used ${rep.used} · unused ${rep.unused} · duplicate ${rep.duplicate} · unverified ${rep.unverified} · rejected ${rep.rejected}`);
console.log(`sources not imported: ${rep.unimportered_sources.length}`);
console.log(`registry → ${path.relative(SYSTEM, outFile)} · report → ${path.relative(SYSTEM, repFile)}`);
