#!/usr/bin/env node
/* Re-hash every entry in BUILD_MANIFEST.json and report what changed.
 *
 *   node bin/verify_build_manifest.mjs --out DIR
 *
 * A file whose hash no longer matches the one recorded during the build was
 * changed while the build was running: the film on disk was not produced from
 * the file that is there now. Exit 1 when anything differs or is missing.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = process.argv.slice(2);
const outArg = (args.find((a) => a.startsWith("--out=")) || "").split("=")[1];
const OUT = path.resolve(outArg || "out");
const FILE = path.join(OUT, "BUILD_MANIFEST.json");

if (!fs.existsSync(FILE)) {
  console.error(`FAIL: no ${FILE} — the build recorded nothing, so nothing can be verified`);
  process.exit(1);
}
const doc = JSON.parse(fs.readFileSync(FILE, "utf8"));
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

let checked = 0, bad = 0, missing = 0;
const rows = [];
for (const [group, base] of [["inputs", doc.system_dir], ["episode_inputs", doc.episode_dir]]) {
  for (const [f, rec] of Object.entries(doc[group] || {})) {
    if (rec.missing) { rows.push([f, "MISSING AT BUILD", "—", "—"]); missing++; continue; }
    const p = path.join(base, f);
    if (!fs.existsSync(p)) { rows.push([f, "GONE NOW", rec.sha256.slice(0, 16), "—"]); bad++; continue; }
    const now = sha(p);
    checked++;
    const ok = now === rec.sha256;
    if (!ok) bad++;
    rows.push([f, ok ? "OK" : "CHANGED", rec.sha256.slice(0, 16), now.slice(0, 16)]);
  }
}
for (const [k, rec] of Object.entries(doc.outputs || {})) {
  if (!fs.existsSync(rec.path)) { rows.push([k, "OUTPUT GONE", rec.sha256.slice(0, 16), "—"]); bad++; continue; }
  const now = sha(rec.path);
  checked++;
  const ok = now === rec.sha256;
  if (!ok) bad++;
  rows.push([k, ok ? "OK" : "CHANGED", rec.sha256.slice(0, 16), now.slice(0, 16)]);
}

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(`BUILD MANIFEST CHECK — ${FILE}`);
console.log(`started ${doc.started_at} · ${checked} entries checked\n`);
console.log(`${pad("FILE", 44)} ${pad("STATE", 15)} ${pad("AT BUILD", 17)} NOW`);
for (const r of rows) console.log(`${pad(r[0], 44)} ${pad(r[1], 15)} ${pad(r[2], 17)} ${r[3]}`);
console.log(`\n${bad ? "FAIL" : "PASS"}: ${bad} changed or gone, ${missing} missing at build, ${checked} verified`);
process.exit(bad ? 1 : 0);
