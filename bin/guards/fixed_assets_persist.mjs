#!/usr/bin/env node
/* fixed_assets_persist — a project guard, NOT a constitutional rule.
 *
 * Why it is not in the constitution: the approved constitution is 94 rules, 67
 * of them mandatory, and the owner has not approved a 95th. This guard enforces
 * the owner's instruction of 1 Jan 2027 ("الاستلام ميعتبرش مكتمل بالبصمة لوحدها")
 * without changing that count.
 *
 * What it enforces, and where it comes from: on 29 Dec 2026 twenty closers were
 * received, hashed and recorded `in_custody: true`, and the files were then gone
 * while the record still said they were held. So: every received asset in the
 * registry must have a file in assets/fixed/ whose bytes hash to the recorded
 * value. A hash proves a file existed; it does not keep one.
 *
 * Run: node bin/guards/fixed_assets_persist.mjs [system-root]
 * Exit 1 and one `MISSING_ASSET: <id> (<filename>)` line per asset that exists
 * only as a hash. Nothing here is a delivery verdict.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fixedAssetsPersisted } from "../fixed_assets.mjs";

export const GUARD = "fixed_assets_persist";
export const NOT_A_CONSTITUTION_RULE = true;

export function runGuard({ sys }) {
  const r = fixedAssetsPersisted({ sys });
  const missing = (r.missing || []).map((m) => `MISSING_ASSET: ${m.id}${m.file ? ` (${m.file})` : ""}`);
  return { ...r, guard: GUARD, missing, lines: missing };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const sys = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".."));
  const r = runGuard({ sys });
  for (const l of r.lines) console.log(l);
  console.log(`guard ${GUARD}: ${r.result} — ${r.detail}`);
  process.exit(r.result === "PASS" ? 0 : 1);
}
