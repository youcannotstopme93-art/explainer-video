/* A hash proves a file existed. It does not keep one.
 *
 * The channel's twenty closers were received, hashed and recorded as
 * `in_custody: true` — and then the files were gone, with the record still
 * saying they were held. The register could not tell the difference between an
 * asset that is kept and an asset that was merely measured.
 *
 * The rule this enforces (owner, 1 Jan 2027, via main): an asset received from
 * the channel owner is copied into the permanent store the day it arrives, and
 * a receipt is not complete on a hash alone. So every received asset in the
 * registry must have a file in assets/fixed/ whose hash is the one recorded —
 * the file, not the fingerprint.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const STORE = "assets/fixed";
export const MANIFEST = "assets/fixed/FIXED_ASSETS.json";
export const REGISTRY = "registry/ASSET_REGISTRY_v2.8.json";

const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

export function fixedAssetsPersisted({ sys }) {
  const regFile = path.join(sys, REGISTRY);
  if (!fs.existsSync(regFile)) return { result: "UNVERIFIED", detail: `${REGISTRY} is not on disk — there is no receipt record to check` };
  let reg;
  try { reg = JSON.parse(fs.readFileSync(regFile, "utf8")); }
  catch (e) { return { result: "UNVERIFIED", detail: `${REGISTRY} is unreadable: ${e.message}` }; }
  /* A superseded asset that was removed on purpose has a recorded successor and is
   * not a custody failure; anything else received must still be a file. */
  const received = (reg.assets || []).filter((a) => a && (a.in_custody === true || a.local_sha256)
    && !(a.removed_from_tree === true && a.superseded_by));
  if (!received.length) return { result: "UNVERIFIED", detail: "the registry lists no received asset" };

  const manFile = path.join(sys, MANIFEST);
  if (!fs.existsSync(manFile)) return { result: "FAIL", detail: `no permanent store: ${MANIFEST} is missing, so every received asset exists only as a hash` };
  let man;
  try { man = JSON.parse(fs.readFileSync(manFile, "utf8")); }
  catch (e) { return { result: "FAIL", detail: `${MANIFEST} is unreadable: ${e.message}` }; }

  const kept = new Map();
  const wrong = [];
  for (const a of man.assets || []) {
    const p = path.join(sys, STORE, a.file || "");
    if (!a.file || !fs.existsSync(p)) { wrong.push(`${a.id || a.file}: listed but not on disk`); continue; }
    const h = sha256(p);
    if (a.sha256 && h !== a.sha256) { wrong.push(`${a.id || a.file}: the file's hash ${h.slice(0, 12)} is not the manifest's ${String(a.sha256).slice(0, 12)}`); continue; }
    kept.set(h, p);
  }
  const orphans = [];
  const missing = [];
  for (const a of received) {
    const h = a.local_sha256 || a.sha256;
    if (!h) { orphans.push(`${a.id}: received with no hash at all`); missing.push({ id: a.id, file: a.filename || null, reason: "received with no hash at all" }); continue; }
    if (!kept.has(h)) { orphans.push(`${a.id} (${String(h).slice(0, 12)})`); missing.push({ id: a.id, file: a.filename || null, sha256: h }); }
  }
  if (wrong.length) return { result: "FAIL", missing: wrong.map((w) => ({ id: String(w).split(":")[0], file: null, reason: w })), detail: `the permanent store disagrees with itself: ${wrong.slice(0, 4).join("; ")}` };
  if (orphans.length) return { result: "FAIL", missing, detail: `${orphans.length} received asset(s) exist only as a hash — no file in ${STORE} carries it: ${orphans.slice(0, 6).join(", ")}` };
  return { result: "PASS", missing: [], detail: `${received.length} received asset(s) have a file in ${STORE} whose hash is the recorded one` };
}
