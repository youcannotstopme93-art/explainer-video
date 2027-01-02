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
/* the one asset the episode names and the project does not hold, pinned so it
 * cannot disappear quietly: b24's map raster is not under the project directory,
 * so the renderer falls back to the vector coastline. When the file is put where
 * the renderer looks, this assertion flips and says so. */
ok("the missing raster is b24's map and nothing else", real.missing.length === 1 && /terrain_roanoke\.png$/.test(real.missing[0].file), JSON.stringify(real.missing.map((a) => a.file)));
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
ok("the CLI fails while a recorded asset is missing, and names it", cli.status === 1 && /MISSING/.test(cli.stdout) && /terrain_roanoke/.test(cli.stdout), String(cli.stdout || cli.stderr).slice(-300));

console.log(JSON.stringify({ pass, fail, dir }));
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
