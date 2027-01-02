#!/usr/bin/env node
/* asset_integrity_tests — the check has to refuse, not only pass.
 * A positive on the real repository, then a tampered plate, a missing file and
 * an asset with no recorded hash, each of which must be caught as itself. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { verifyAssets, tamper } from "../engine/asset_integrity.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log(`RED  ${n}${x ? " :: " + x : ""}`); } };
const sha = (f) => createHash("sha256").update(fs.readFileSync(f)).digest("hex");

/* positive: the real episode, every recorded hash on disk */
const real = verifyAssets(path.join(ROOT, "projects/roanoke_v6"), { root: ROOT });
ok("positive: every recorded asset hash matches the file on disk", real.mismatches.length === 0, JSON.stringify({ m: real.mismatches.map((a) => a.file) }));
/* b24's raster was missing on 2 Jan 2027 and was put where the renderer looks
 * (owner decision); this assertion keeps it from going missing again. */
ok("every recorded asset is on disk — b24's map raster included", real.missing.length === 0 && real.checked.some((a) => /terrain_roanoke\.png$/.test(a.file)), JSON.stringify(real.missing.map((a) => a.file)));
ok("the assets recorded after the fact are verified against the register", real.checked.some((a) => a.recorded_in === "docs/APPROVED_ASSETS.json"), JSON.stringify(real.unrecorded.map((a) => a.file)));
ok("positive: the audio master is among the verified files", real.checked.some((a) => /audio master/.test(a.what)), JSON.stringify(real.checked.map((a) => a.what).slice(0, 3)));

/* fixtures: one plate, one hash, three ways to be wrong */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asset-integrity-"));
const plate = path.join(dir, "plate.bin");
fs.writeFileSync(plate, Buffer.from("a plate, in place of a plate"));
const good = sha(plate);
const mk = (name, file, hash) => {
  const d = path.join(dir, name);
  fs.mkdirSync(path.join(d, "projects", "p"), { recursive: true });
  fs.writeFileSync(path.join(d, "projects", "p", "episode.json"), JSON.stringify({
    id: "p", approvedAudio: null, blocks: [{ id: "b01", plate: file, plateSha256: hash, elements: [] }],
  }));
  return verifyAssets(path.join(d, "projects", "p"), { root: d });
};
const goodCase = mk("good", plate, good);
ok("positive fixture: a matching hash verifies", goodCase.checked.length === 1 && goodCase.mismatches.length === 0, JSON.stringify(goodCase));

const bad = tamper(plate, path.join(dir, "plate-tampered.bin"));
const badCase = mk("bad", bad, good);
ok("negative: one changed byte is a mismatch", badCase.mismatches.length === 1 && badCase.checked.length === 0, JSON.stringify(badCase.mismatches.map((a) => a.file)));

const goneCase = mk("gone", path.join(dir, "not-there.bin"), good);
ok("negative: a recorded file that is not on disk is missing, not verified", goneCase.missing.length === 1 && goneCase.checked.length === 0, JSON.stringify(goneCase));

const noHash = mk("nohash", plate, null);
ok("negative: an asset with no recorded hash is unrecorded, never verified", noHash.unrecorded.length === 1 && noHash.checked.length === 0, JSON.stringify(noHash));

/* the CLI's exit code is the answer a build reads */
const cli = spawnSync(process.execPath, [path.join(HERE, "asset_integrity.mjs"), path.join(ROOT, "projects/roanoke_v6"), "--json"], { encoding: "utf8" });
ok("the CLI exits 0 on the real episode, with every asset verified", cli.status === 0 && /"unrecorded":0/.test(cli.stdout) && /"mismatches":0/.test(cli.stdout), String(cli.stdout || cli.stderr).slice(-300));

/* the register is a claim like any other, and it has to refuse as well as pass */
{
  const d = path.join(dir, "register");
  fs.mkdirSync(path.join(d, "docs"), { recursive: true });
  fs.mkdirSync(path.join(d, "projects", "p"), { recursive: true });
  fs.mkdirSync(path.join(d, "assets", "fixed", "cards"), { recursive: true });
  fs.copyFileSync(plate, path.join(d, "assets", "fixed", "cards", "card.mp4"));
  fs.writeFileSync(path.join(d, "docs", "APPROVED_ASSETS.json"), JSON.stringify({ assets: { "assets/fixed/cards/card.mp4": { sha256: good, bytes: 31 } } }));
  fs.writeFileSync(path.join(d, "projects", "p", "episode.json"), JSON.stringify({ id: "p", blocks: [{ id: "b01", elements: [] }] }));
  const r1 = verifyAssets(path.join(d, "projects", "p"), { root: d });
  ok("a registered asset is verified against the register's hash", r1.checked.some((a) => a.recorded_in === "docs/APPROVED_ASSETS.json") && r1.mismatches.length === 0, JSON.stringify(r1));
  fs.writeFileSync(path.join(d, "assets", "fixed", "cards", "card.mp4"), Buffer.from("a plate, in place of a plate, changed"));
  const r2 = verifyAssets(path.join(d, "projects", "p"), { root: d });
  ok("a registered asset whose bytes changed is a mismatch", r2.mismatches.length === 1 && r2.mismatches[0].recorded_in === "docs/APPROVED_ASSETS.json", JSON.stringify(r2.mismatches));
}

console.log(JSON.stringify({ pass, fail, dir }));
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
