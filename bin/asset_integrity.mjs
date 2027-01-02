#!/usr/bin/env node
/* asset_integrity — measure every approved file against what the episode records.
 *
 *   node bin/asset_integrity.mjs [projects/roanoke_v6] [--json]
 *
 * Exit 0 only when every recorded hash matches. A file with no recorded hash is
 * printed as UNRECORDED: unverified, not verified. Nothing here writes an asset.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyAssets } from "../engine/asset_integrity.js";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || "projects/roanoke_v6");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = verifyAssets(epDir, { root });

for (const a of r.mismatches) console.log(`RED   MISMATCH  ${a.what} — ${a.file}\n      recorded ${a.sha}\n      on disk  ${a.got}`);
for (const a of r.missing) console.log(`RED   MISSING   ${a.what} — ${a.file} (recorded in ${a.where})`);
for (const a of r.unrecorded) console.log(`WARN  UNRECORDED ${a.what} — ${a.file} (named by ${a.where}, no hash recorded to check it against)`);
console.log(JSON.stringify({ episode: path.basename(epDir), assets: r.total, verified: r.checked.length, mismatches: r.mismatches.length, missing: r.missing.length, unrecorded: r.unrecorded.length }));
process.exit(r.mismatches.length || r.missing.length ? 1 : 0);
