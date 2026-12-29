#!/usr/bin/env node
/* The owner-asset path in the sfx library, pinned.
 *
 * The button's own audio and the end card's own audio are the owner's files.
 * They carry no Mixkit licence, and filling in licence fields for them would be
 * a false record — so they get their own provenance ("owner_asset") with a
 * record of their own. This test proves the path is narrower than the library
 * path: a complete record passes, and a record missing the sha, the source
 * asset or the owner's approval is rejected.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { validateLibrary } from "./sfx.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sfx-owner-"));
fs.mkdirSync(path.join(dir, "assets", "sfx"), { recursive: true });
fs.mkdirSync(path.join(dir, "engine"), { recursive: true });
fs.writeFileSync(path.join(dir, "engine", "sfx-map.json"), JSON.stringify({ events: {} }));
const wav = path.join(dir, "assets", "sfx", "own.m4a");
fs.writeFileSync(wav, Buffer.from("not really audio, but it has a hash"));
const sha = crypto.createHash("sha256").update(fs.readFileSync(wav)).digest("hex");

const good = {
  file: "own.m4a", kind: "owner_asset", sha256: sha, bytes: 34, seconds: 3.0, provenance: "owner_asset",
  source_ref: { file: "public/card.mp4", sha256: "a".repeat(64), stream: "0:0" },
  approval_ref: { owner: "owner", date: "2026-12-29", message: "use the card's own audio at its own level" },
  extraction: "stream copy, no gain",
};

const run = (item) => {
  fs.writeFileSync(path.join(dir, "assets", "sfx", "manifest.json"), JSON.stringify({ library: "t", source_libraries: [], items: [item] }));
  return validateLibrary(dir).problems;
};

const cases = [
  { name: "complete owner record", item: good, want: [] },
  { name: "owner record without sha", item: { ...good, sha256: "" }, want: ["own.m4a: sha mismatch", "own.m4a: owner asset without sha256"] },
  { name: "owner record without the source asset", item: { ...good, source_ref: null }, want: ["own.m4a: owner asset without a source asset and its sha"] },
  { name: "owner record without the owner's approval", item: { ...good, approval_ref: null }, want: ["own.m4a: owner asset without the owner's approval reference"] },
  { name: "owner record without the extraction", item: { ...good, extraction: "" }, want: ["own.m4a: owner asset without extraction"] },
];

let bad = 0;
for (const c of cases) {
  const got = run(c.item);
  const ok = c.want.every((w) => got.includes(w)) && (c.want.length === got.length);
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.name.padEnd(46)} want ${JSON.stringify(c.want)} got ${JSON.stringify(got)}`);
}
fs.rmSync(dir, { recursive: true, force: true });
if (bad) { console.error(`\nOWNER ASSET TESTS FAILED: ${bad} of ${cases.length}`); process.exit(1); }
console.log(`\nOWNER ASSET TESTS PASS: ${cases.length}/${cases.length} — a complete owner record passes, and a record missing its sha, its source asset, the owner's approval or the extraction is rejected`);
