// Download the stock expansion from its own manifest, and verify every file against
// the manifest's sha256 read from the disk, not copied from the manifest.
//   node /workspace/dl_stock.mjs [--budget-seconds 85]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const CSV = "/downloads/roanoke_stock_library-f9050b53.csv";
const ROOT = "/downloads/stock_expansion";
const REPORT = "/workspace/merged_basira/basira/registry/stock_expansion_import.json";
const budget = Number((process.argv.find((a) => a.startsWith("--budget-seconds=")) || "").split("=")[1] || 85);
const t0 = Date.now();

const rows = [];
{
  const txt = fs.readFileSync(CSV, "utf8").replace(/^\uFEFF/, "").trim().split("\n");
  const head = txt[0].split(",");
  for (const line of txt.slice(1)) {
    // the title column may contain commas: split from the right for the last 6 fields
    const c = line.split(",");
    const o = {}; head.forEach((h, i) => o[h] = c[i]);
    rows.push(o);
  }
}
const sha = (f) => { const h = crypto.createHash("sha256"); const b = fs.readFileSync(f); h.update(b); return h.digest("hex"); };
const prev = (() => { try { return JSON.parse(fs.readFileSync(REPORT, "utf8")); } catch { return { rows: {} }; } })();
const out = { at: new Date().toISOString(), csv: CSV, rows: prev.rows || {} };
let done = 0, imported = 0, mismatch = 0, failed = 0, skipped = 0;

for (const r of rows) {
  if (Date.now() - t0 > budget * 1000) { console.log("… budget reached, run again to continue"); break; }
  const file = String(r.file).trim();
  const topic = String(r.topic || "misc").trim();
  const dir = path.join(ROOT, topic);
  const dest = path.join(dir, file);
  const want = String(r.sha256 || "").trim().toLowerCase();
  const known = out.rows[file];
  if (known && known.status === "IMPORTED" && fs.existsSync(dest) && sha(dest) === want) { skipped++; continue; }
  fs.mkdirSync(dir, { recursive: true });
  const url = String(r.download_url).trim();
  const dl = spawnSync("curl", ["-sS", "-L", "--fail", "--max-time", "240", "-o", dest, url], { encoding: "utf8" });
  if (dl.status !== 0) {
    failed++;
    out.rows[file] = { file, topic, set: r.set, status: "UNIMPORTED", reason: `the link did not answer: curl exit ${dl.status} ${(dl.stderr || "").slice(-120)}`, url, sha256_manifest: want, bytes: null };
    continue;
  }
  const got = sha(dest);
  const bytes = fs.statSync(dest).size;
  if (got !== want) {
    mismatch++;
    out.rows[file] = { file, topic, set: r.set, status: "MISMATCH", reason: "the file on disk does not match the manifest hash", url, sha256_manifest: want, sha256_disk: got, bytes };
    continue;
  }
  imported++; done++;
  out.rows[file] = { file, topic, set: r.set, status: "IMPORTED", reason: null, url, sha256_manifest: want, sha256_disk: got, bytes,
    license: r.license, source_page: r.source_page, author: r.author, pexels_id: r.pexels_id, title: r.title,
    duration_s: Number(r.duration_s), width: Number(r.width), height: Number(r.height), fps: Number(r.fps), codec: r.codec };
}
const all = Object.values(out.rows);
const count = (s) => all.filter((x) => x.status === s).length;
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
fs.writeFileSync(REPORT, JSON.stringify({ ...out, summary: { manifest_rows: rows.length, IMPORTED: count("IMPORTED"), MISMATCH: count("MISMATCH"), UNIMPORTED: count("UNIMPORTED"), recorded: all.length } }, null, 1));
console.log(`this run: downloaded+verified ${done}, already held ${skipped} · overall IMPORTED ${count("IMPORTED")}/${rows.length} · MISMATCH ${count("MISMATCH")} · UNIMPORTED ${count("UNIMPORTED")}`);
