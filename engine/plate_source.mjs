/* plate_source — one source for a block's picture.
 *
 * Owner's finding (2027-01-01): a block carried `plate` (a path) and the episode
 * carried `bNN_plate` (a record), two independent fields. The record was updated
 * and the picture was not, so replacements never reached the screen while every
 * report said they had.
 *
 * Now a block declares `plateMaterial` — a material id — and the engine resolves
 * the path from the episode's materials. A block that names no material, names
 * one that does not exist, has more than one material id of its own, or whose
 * declared path disagrees with the resolved one is a refusal with a named code.
 */
import crypto from "node:crypto";

function fail(code, message, extra = {}) {
  const e = new Error(message);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

const sha256File = (fsImpl, p) => crypto.createHash("sha256").update(fsImpl.readFileSync(p)).digest("hex");

/** Every material id that claims to be a block's plate. */
export function plateIdsFor(ep, blockId) {
  const ids = [];
  for (const m of ep.materials || []) {
    if (!m || !m.id) continue;
    if (m.id === `${blockId}_plate` || m.id === `${blockId}_plate_generated`) ids.push(m.id);
  }
  return ids;
}

/** Resolve a block's picture from the record. Returns {id, path, absPath, sha256}. */
export function resolvePlate(block, ep, epDir, opts = {}) {
  const { fsImpl, pathImpl } = opts;
  const ids = plateIdsFor(ep, block.id);
  if (ids.length > 1) throw fail("PLATE_MULTIPLE_RECORDS",
    `block ${block.id} has ${ids.length} material ids that claim its plate (${ids.join(", ")}) — one block, one record`,
    { block: block.id, ids });
  const declared = block.plateMaterial;
  if (!declared) throw fail("PLATE_NOT_DECLARED",
    `block ${block.id} declares no plateMaterial — the picture must come from a record, not a path`, { block: block.id });
  const m = (ep.materials || []).find((x) => x.id === declared);
  if (!m) throw fail("PLATE_MATERIAL_UNKNOWN",
    `block ${block.id} declares plateMaterial "${declared}", which is not in the episode's materials`, { block: block.id, id: declared });
  if (m.superseded === true) throw fail("PLATE_MATERIAL_SUPERSEDED",
    `block ${block.id} declares "${declared}", which is superseded by ${m.superseded_by || "another record"}`, { block: block.id, id: declared });
  const absPath = pathImpl.resolve(epDir, m.path);
  if (!fsImpl.existsSync(absPath)) throw fail("PLATE_MATERIAL_MISSING",
    `block ${block.id}: the record "${declared}" names ${m.path}, which is not on disk`, { block: block.id, id: declared, path: m.path });
  const actual = sha256File(fsImpl, absPath);
  if (!m.sha256) throw fail("PLATE_SHA_UNVERIFIABLE",
    `block ${block.id}: the record "${declared}" carries no sha256`, { block: block.id, id: declared });
  if (actual !== m.sha256) throw fail("PLATE_SHA_MISMATCH",
    `block ${block.id}: the file at ${m.path} is not the recorded bytes — measured ${actual}, record says ${m.sha256}`,
    { block: block.id, id: declared, measured: actual, registered: m.sha256 });
  // a block assembled from shots carries the built plate (out/plates/bNN.mp4),
  // not the raw material: its picture is proven by its shots, not by this name
  const builtFromShots = Array.isArray(block.shots) && block.shots.length > 0;
  if (!builtFromShots && block.plate && pathImpl.basename(block.plate) !== pathImpl.basename(m.path)) {
    throw fail("PLATE_PATH_DISAGREES",
      `block ${block.id} still carries plate "${pathImpl.basename(block.plate)}" while its record "${declared}" names "${pathImpl.basename(m.path)}" — a derived field that disagrees is a second source`,
      { block: block.id, id: declared, plate: block.plate, record: m.path });
  }
  return { id: declared, path: m.path, absPath, sha256: actual };
}

/** Audit every block: declared material, resolved path, disk sha, verdict. */
export function auditPlates(ep, epDir, opts = {}) {
  const rows = [];
  for (const b of ep.blocks || []) {
    try {
      const r = resolvePlate(b, ep, epDir, opts);
      rows.push({ block: b.id, id: r.id, path: r.path, sha256: r.sha256, ok: true });
    } catch (e) {
      rows.push({ block: b.id, id: b.plateMaterial || null, path: b.plate || null, ok: false, code: e.code, why: e.message });
    }
  }
  const bad = rows.filter((r) => !r.ok);
  return { ok: bad.length === 0, total: rows.length, okCount: rows.length - bad.length, rows, bad };
}

export function assertPlates(ep, epDir, opts = {}) {
  const a = auditPlates(ep, epDir, opts);
  if (!a.ok) {
    const e = fail("PLATE_AUDIT_FAILED",
      `${a.bad.length} of ${a.total} blocks cannot prove their picture: ` + a.bad.map((b) => `${b.block} (${b.code})`).join(", "),
      { audit: a });
    throw e;
  }
  return a;
}
