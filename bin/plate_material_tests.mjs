/* The recorded material and the picture that is rendered must be the same file.
 *
 * Owner's finding (31 Dec 18:38): seven blocks carried a `plate` that was not the
 * material recorded for them, so the replacements the owner ordered never reached
 * the screen while every report said they had. A record that disagrees with the
 * picture is the failure mode this test exists to catch, on the real episode and
 * on a deliberately broken copy.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const sha256 = (p) => {
  const h = crypto.createHash("sha256");
  const b = fs.readFileSync(p);
  h.update(b);
  return h.digest("hex");
};

export function plateMismatches(ep, epDir) {
  const mats = new Map((ep.materials || []).map((m) => [m.id, m]));
  const out = [];
  for (const b of ep.blocks || []) {
    const plate = b.plate;
    if (!plate) continue;
    /* one source per block: the picture comes from a material id, not from a
     * path. A block that names no material cannot prove which picture it shows. */
    const id = b.plateMaterial || `${b.id}_plate`;
    const m = mats.get(id);
    if (!m) { out.push({ block: b.id, why: `the block's record "${id}" is not in the episode's materials` }); continue; }
    if (m.superseded === true) { out.push({ block: b.id, why: `the block names "${id}", which is superseded by ${m.superseded_by || "another record"}` }); continue; }
    const mf = path.isAbsolute(m.path || "") ? m.path : path.resolve(epDir, m.path || "");
    if (!m.path || !fs.existsSync(mf)) { out.push({ block: b.id, why: `the record "${id}" names ${m.path}, which is not on disk` }); continue; }
    if (m.sha256 && sha256(mf) !== m.sha256) { out.push({ block: b.id, why: `${path.basename(mf)} on disk is not the hash the record names` }); continue; }
    const f = path.isAbsolute(plate) ? plate : path.resolve(epDir, plate);
    if (!fs.existsSync(f)) { out.push({ block: b.id, why: `${path.basename(plate)} is not on disk` }); continue; }
    /* a block assembled from shots renders a built plate (out/plates/bNN.mp4):
     * that file is a build artifact, and its own hash is what must be recorded.
     * Every other block renders the material itself, so the two names must agree. */
    const built = /(^|[\\/])out[\\/]plates[\\/]/.test(String(plate));
    if (built) {
      if (b.plateSha256 && sha256(f) !== b.plateSha256)
        { out.push({ block: b.id, why: `the built plate ${path.basename(plate)} on disk is not the hash the block records (${String(b.plateSha256).slice(0, 12)})` }); continue; }
    } else {
      const a = path.basename(plate), c = path.basename(m.path || "");
      if (a !== c) { out.push({ block: b.id, why: `block renders ${a} but the record says ${c}` }); continue; }
      if (b.plateSha256 && m.sha256 && b.plateSha256 !== m.sha256)
        { out.push({ block: b.id, why: `block hash ${String(b.plateSha256).slice(0, 12)} but the record says ${String(m.sha256).slice(0, 12)}` }); continue; }
    }
  }
  return out;
}

/* A block built from shots renders those shots, in order. The plate record alone
 * says nothing about them, so a shot could carry any file at all and every plate
 * check would still pass. Each shot must be a material the episode records, with
 * the hash the record names. */
export function shotMismatches(ep, epDir) {
  const byPath = new Map((ep.materials || []).map((m) => [path.basename(m.path || ""), m]));
  const out = [];
  for (const b of ep.blocks || []) {
    const shots = Array.isArray(b.shots) ? b.shots.filter(Boolean) : [];
    for (const s of shots) {
      const base = path.basename(s.path || "");
      const m = byPath.get(base);
      if (!m) { out.push({ block: b.id, why: `shot ${base} is not a material the episode records` }); continue; }
      const f = path.isAbsolute(s.path) ? s.path : path.resolve(epDir, s.path);
      if (!fs.existsSync(f)) { out.push({ block: b.id, why: `shot ${base} is not on disk` }); continue; }
      if (s.sha256 && sha256(f) !== s.sha256) { out.push({ block: b.id, why: `shot ${base} on disk is not the hash the block records` }); continue; }
      if (m.sha256 && s.sha256 && m.sha256 !== s.sha256) { out.push({ block: b.id, why: `shot ${base}: the block records ${String(s.sha256).slice(0, 12)} but the material record says ${String(m.sha256).slice(0, 12)}` }); continue; }
    }
  }
  return out;
}

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const epDir = process.argv[2] || "projects/roanoke_v6";
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const real = plateMismatches(ep, epDir);
check("the episode's plates are the materials it records", real.length === 0, real.slice(0, 3).map((x) => `${x.block}: ${x.why}`).join("; "));
const realShots = shotMismatches(ep, epDir);
check("every shot a block renders is a material it records", realShots.length === 0, realShots.slice(0, 3).map((x) => `${x.block}: ${x.why}`).join("; "));

// a deliberately broken copy must fail, or the test proves nothing
const broken = JSON.parse(JSON.stringify(ep));
const b0 = (broken.blocks || []).find((b) => b.plate);
if (b0) {
  b0.plate = b0.plate.replace(/\.[a-z0-9]+$/i, "__swapped.mp4");
  const m = (broken.materials || []).find((x) => x.id === `${b0.id}_plate`);
  if (m) m.path = m.path; // the record stays as it was: only the picture moves
  check("a block whose plate differs from its material is caught", plateMismatches(broken, epDir).length > 0);
}
const idBroken = JSON.parse(JSON.stringify(ep));
const b2 = (idBroken.blocks || []).find((b) => b.plateMaterial);
if (b2) { b2.plateMaterial = "no_such_material"; check("a block that names a material which does not exist is caught", plateMismatches(idBroken, epDir).length > 0); }
const supBroken = JSON.parse(JSON.stringify(ep));
const b3 = (supBroken.blocks || []).find((b) => b.plateMaterial);
if (b3) { const m = (supBroken.materials || []).find((x) => x.id === b3.plateMaterial); if (m) { m.superseded = true; check("a block that names a superseded record is caught", plateMismatches(supBroken, epDir).length > 0); } }
const shotBroken = JSON.parse(JSON.stringify(ep));
const bs = (shotBroken.blocks || []).find((b) => Array.isArray(b.shots) && b.shots.length);
if (bs) { bs.shots[0].path = bs.shots[0].path.replace(/\.[a-z0-9]+$/i, "__unrecorded.mp4"); check("a shot that is not a recorded material is caught", shotMismatches(shotBroken, epDir).length > 0); }
const shotShaBroken = JSON.parse(JSON.stringify(ep));
const bs2 = (shotShaBroken.blocks || []).find((b) => Array.isArray(b.shots) && b.shots.length && b.shots[0].sha256);
if (bs2) { bs2.shots[0].sha256 = "0".repeat(64); check("a shot whose hash disagrees with the material record is caught", shotMismatches(shotShaBroken, epDir).length > 0); }
const shaBroken = JSON.parse(JSON.stringify(ep));
const b1 = (shaBroken.blocks || []).find((b) => b.plateSha256);
if (b1) { b1.plateSha256 = "0".repeat(64); check("a plate hash that disagrees with the record is caught", plateMismatches(shaBroken, epDir).length > 0); }
process.exit(fails ? 1 : 0);
