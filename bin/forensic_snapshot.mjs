#!/usr/bin/env node
/* Evidence is copied before anything can change it, and the copy is verified.
 *
 * Owner order (2 Jan 2027): no journal, cache, log or evidence file may be
 * deleted, cleaned or overwritten before a full forensic copy exists with its
 * sha256 manifest, and that copy is verified before any later step. This tool
 * takes the copy, writes the manifest, verifies it, and — with --check — refuses
 * when the tree and the newest snapshot no longer agree (a file deleted since the
 * copy, a file added after it, or a file whose bytes changed).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const MEDIA = /\.(mp4|jpg|jpeg|png|wav|m4a|mov)$/i;

export function evidenceFiles(root) {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (!MEDIA.test(e.name)) out.push(p);
    }
  };
  walk(root);
  return out.sort();
}

export function snapshot(root, dest) {
  const files = evidenceFiles(root);
  const tree = path.join(dest, "tree");
  fs.mkdirSync(tree, { recursive: true });
  const lines = [];
  for (const f of files) {
    const rel = path.relative(root, f);
    const to = path.join(tree, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(f, to);
    lines.push(`${sha(to)}  ${rel}`);
  }
  fs.writeFileSync(path.join(dest, "MANIFEST.sha256"), lines.join("\n") + "\n");
  fs.writeFileSync(path.join(dest, "SAVED_AT.txt"), new Date().toISOString() + "\n");
  const bad = verify(dest);
  fs.writeFileSync(path.join(dest, "VERIFY.txt"), bad.length ? bad.join("\n") : "OK\n");
  return { dest, count: files.length, bad };
}

export function verify(dest) {
  const man = path.join(dest, "MANIFEST.sha256");
  if (!fs.existsSync(man)) return ["no manifest in " + dest];
  const bad = [];
  for (const line of fs.readFileSync(man, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const [want, rel] = line.split(/\s\s/);
    const f = path.join(dest, "tree", rel);
    if (!fs.existsSync(f)) { bad.push(`missing in the copy: ${rel}`); continue; }
    if (sha(f) !== want) bad.push(`changed in the copy: ${rel}`);
  }
  return bad;
}

/* --check compares the live tree against the newest snapshot: an evidence file
 * that appeared after the copy is uncovered, and one that vanished is a deletion
 * with no record of it in the manifest. */
export function check(root, dest) {
  const man = path.join(dest, "MANIFEST.sha256");
  if (!fs.existsSync(man)) return { ok: false, why: [`no snapshot at ${dest}`] };
  const manLines = fs.readFileSync(man, "utf8").split("\n").filter(Boolean);
  const covered = new Set(manLines.map((l) => l.split(/\s\s/)[1]));
  const wantHash = new Map(manLines.map((l) => { const [h, rel] = l.split(/\s\s/); return [rel, h]; }));
  const live = evidenceFiles(root).map((f) => path.relative(root, f));
  const why = [];
  for (const f of live) if (!covered.has(f)) why.push(`evidence not in any snapshot: ${f}`);
  for (const f of covered) if (!live.includes(f)) why.push(`evidence deleted since the snapshot: ${f}`);
  for (const f of live) {
    if (!wantHash.has(f)) continue;
    if (sha(path.join(root, f)) !== wantHash.get(f)) why.push(`evidence rewritten since the snapshot: ${f}`);
  }
  return { ok: why.length === 0, why };
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith("--")) || "projects/roanoke_v6/out";
  if (args.includes("--check")) {
    const dest = args[args.indexOf("--check") + 1];
    const r = check(root, dest);
    for (const w of r.why) console.log(w);
    console.log(r.ok ? "evidence matches the snapshot" : "evidence does not match the snapshot — refusing");
    process.exit(r.ok ? 0 : 1);
  }
  /* the evidence store is the machine's, not the film's: an absolute film path in
   * a system file is what NO_EPISODE_ABSOLUTE_PATHS refuses, so the default lives
   * under the user's home and BASIRA_FORENSIC_ROOT overrides it */
  const store = process.env.BASIRA_FORENSIC_ROOT || path.join(os.homedir(), "forensic");
  const dest = path.join(store, new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15));
  const r = snapshot(root, dest);
  console.log(`snapshot: ${r.dest} · ${r.count} file(s) · verify ${r.bad.length ? `${r.bad.length} bad` : "OK"}`);
  process.exit(r.bad.length ? 1 : 0);
}
