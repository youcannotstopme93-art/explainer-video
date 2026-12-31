// Build the asset registry from the declared sources, and print the census.
//   node bin/asset_registry.mjs [--sources config/sources.json] [--out registry/assets.json] [--report out/asset_census.json]
import fs from "node:fs";
import path from "node:path";
import { importSource, mergeInto, loadRegistry, saveRegistry, completeness, loadSources, cacheFrom } from "../engine/asset_registry.js";

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
/* the source list is machine configuration, like config.json: the system code carries no path */
const srcFile = arg("sources", path.join(SYSTEM, "config.json"));
const outFile = arg("out", path.join(SYSTEM, "registry", "assets.json"));
const repFile = arg("report", path.join(SYSTEM, "out", "asset_census.json"));

const sources = loadSources(srcFile, "sources");
if (!sources.length) { console.error(`no sources declared in ${srcFile} — nothing to import`); process.exit(2); }
let reg = loadRegistry(outFile);
const t0 = Date.now();
for (const s of sources) {
  const imp = importSource(s, cacheFrom(reg));
  reg = mergeInto(reg, imp);
  /* saved after every source: a census cut by the run window keeps what it read */
  saveRegistry(outFile, reg);
  console.log(`${imp.status.padEnd(10)} ${imp.id.padEnd(24)} ${String(imp.files.length).padStart(6)} files ${imp.reason ? `— ${imp.reason}` : ""}`);
}
saveRegistry(outFile, reg);
const rep = completeness(reg);
fs.mkdirSync(path.dirname(repFile), { recursive: true });
fs.writeFileSync(repFile, JSON.stringify({ at: new Date().toISOString(), seconds: +((Date.now() - t0) / 1000).toFixed(1), ...rep }, null, 1));
console.log(`\ndiscovered ${rep.discovered} · used ${rep.used} · unused ${rep.unused} · duplicate ${rep.duplicate} · unverified ${rep.unverified} · rejected ${rep.rejected}`);
console.log(`sources not imported: ${rep.unimportered_sources.length}`);
console.log(`registry → ${path.relative(SYSTEM, outFile)} · report → ${path.relative(SYSTEM, repFile)}`);
