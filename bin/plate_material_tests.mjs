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
    const m = mats.get(`${b.id}_plate`);
    if (!m) { out.push({ block: b.id, why: "no material recorded for this block's plate" }); continue; }
    const a = path.basename(plate), c = path.basename(m.path || "");
    if (a !== c) { out.push({ block: b.id, why: `block renders ${a} but the record says ${c}` }); continue; }
    if (b.plateSha256 && m.sha256 && b.plateSha256 !== m.sha256)
      { out.push({ block: b.id, why: `block hash ${String(b.plateSha256).slice(0, 12)} but the record says ${String(m.sha256).slice(0, 12)}` }); continue; }
    const f = path.isAbsolute(plate) ? plate : path.resolve(epDir, plate);
    if (!fs.existsSync(f)) { out.push({ block: b.id, why: `${a} is not on disk` }); continue; }
    if (m.sha256 && sha256(f) !== m.sha256) out.push({ block: b.id, why: `${a} on disk is not the hash the record names` });
  }
  return out;
}

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const epDir = process.argv[2] || "projects/roanoke_v6";
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const real = plateMismatches(ep, epDir);
check("the episode's plates are the materials it records", real.length === 0, real.slice(0, 3).map((x) => `${x.block}: ${x.why}`).join("; "));

// a deliberately broken copy must fail, or the test proves nothing
const broken = JSON.parse(JSON.stringify(ep));
const b0 = (broken.blocks || []).find((b) => b.plate);
if (b0) {
  b0.plate = b0.plate.replace(/\.[a-z0-9]+$/i, "__swapped.mp4");
  const m = (broken.materials || []).find((x) => x.id === `${b0.id}_plate`);
  if (m) m.path = m.path; // the record stays as it was: only the picture moves
  check("a block whose plate differs from its material is caught", plateMismatches(broken, epDir).length > 0);
}
const shaBroken = JSON.parse(JSON.stringify(ep));
const b1 = (shaBroken.blocks || []).find((b) => b.plateSha256);
if (b1) { b1.plateSha256 = "0".repeat(64); check("a plate hash that disagrees with the record is caught", plateMismatches(shaBroken, epDir).length > 0); }
process.exit(fails ? 1 : 0);
