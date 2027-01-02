/* asset_integrity — is every approved file still the file that was approved?
 *
 * A hash proves a file existed; it does not keep one. This module reads what the
 * episode records about its own assets — the approved audio master, each block's
 * plate, each illustration's file — and measures the bytes on disk against it.
 * Anything recorded and not matching is a mismatch; anything recorded and absent
 * is missing; anything on screen with no recorded hash is reported as unrecorded,
 * never as verified.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/* every asset the episode makes a claim about, with the claim */
export function declaredAssets(ep) {
  const out = [];
  if (ep.approvedAudio) out.push({ what: "the approved audio master", file: ep.approvedAudio, sha: ep.approvedAudioSha256 || null, where: "episode.approvedAudio" });
  for (const b of ep.blocks || []) {
    if (b.plate) out.push({ what: `${b.id} plate`, file: b.plate, sha: b.plateSha256 || null, where: `${b.id}.plate` });
    for (const el of b.elements || []) {
      const d = el.data || {};
      if (d.file) out.push({ what: `${el.id || el.type} picture`, file: d.file, sha: d.sha256 || null, where: `${b.id}.${el.id}.data.file` });
      const im = d.imagery || {};
      if (im.file) out.push({ what: `${el.id || el.type} map raster`, file: im.file, sha: im.sha256 || null, where: `${b.id}.${el.id}.data.imagery.file` });
    }
  }
  return out;
}

/* the assets a locked decision names by path, so their bytes are checked too */
export function fixedAssets(root) {
  const out = [];
  const font = "assets/fonts/noto-kufi-arabic.ttf";
  if (fs.existsSync(path.join(root, font))) out.push({ what: "the title face", file: font, sha: null, where: "engine/title_font.js" });
  const cards = path.join(root, "assets/fixed/cards");
  if (fs.existsSync(cards)) for (const f of fs.readdirSync(cards).filter((x) => x.endsWith(".mp4")).sort())
    out.push({ what: "a fixed card", file: path.relative(root, path.join(cards, f)), sha: null, where: "assets/fixed/cards" });
  return out;
}

/* the assets that were approved before anyone wrote a hash down, recorded on
 * the owner's decision of 2 Jan 2027. It records today's bytes and says so. */
export function approvalRegister(root) {
  const f = path.join(root, "docs/APPROVED_ASSETS.json");
  if (!fs.existsSync(f)) return {};
  try { return JSON.parse(fs.readFileSync(f, "utf8")).assets || {}; } catch { return {}; }
}

export function verifyAssets(episodeDir, { root = null } = {}) {
  const ep = JSON.parse(fs.readFileSync(path.join(episodeDir, "episode.json"), "utf8"));
  const base = root || path.resolve(episodeDir, "..", "..");
  /* the episode's own paths are relative to the episode directory; the locked
   * assets a decision names are relative to the repository root */
  const list = declaredAssets(ep).map((a) => ({ ...a, base: episodeDir }))
    .concat(fixedAssets(base).map((a) => ({ ...a, base })));
  const REG = approvalRegister(base);
  const checked = [], mismatches = [], missing = [], unrecorded = [];
  for (const a of list) {
    const f = path.isAbsolute(a.file) ? a.file : path.join(a.base, a.file);
    const rel = path.relative(base, f);
    const reg = REG[rel] || null;
    const claim = a.sha || (reg && reg.sha256) || null;
    if (!fs.existsSync(f)) { missing.push(a); continue; }
    if (!claim) { unrecorded.push(a); continue; }
    const got = sha256(f);
    const row = { ...a, got, recorded_in: a.sha ? a.where : "docs/APPROVED_ASSETS.json" };
    delete row.base;
    if (got !== claim) { row.sha = claim; mismatches.push(row); } else checked.push(row);
  }
  return { total: list.length, checked, mismatches, missing, unrecorded };
}

/* a positive case is not a proof on its own: this is the same check on a file
 * that has been changed by one byte, and it has to say so */
export function tamper(file, out) {
  const b = fs.readFileSync(file);
  b[Math.floor(b.length / 2)] ^= 0xff;
  fs.writeFileSync(out, b);
  return out;
}
