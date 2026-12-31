// The delivery lock: what is handed over must be the exact bytes that passed.
//
// A gate that passed a film says nothing about the file sitting in a folder an hour
// later. One byte changed after the check — a re-encode, a trimmed tail, a replaced
// audio track — and the delivery carries a file no gate ever saw. So a passed file
// is locked by its sha256, and the delivery step verifies the lock again, on the
// file itself, before anything leaves.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export function sha256(file) {
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(1 << 20);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return h.digest("hex");
}

export const lockPathFor = (file) => `${file}.lock.json`;

/** lock a file that has passed every gate */
export function lockFile(file, meta = {}) {
  if (!fs.existsSync(file)) throw new Error(`no file to lock: ${file}`);
  const st = fs.statSync(file);
  const lock = { path: path.resolve(file), sha256: sha256(file), bytes: st.size, mtimeMs: st.mtimeMs,
    locked_at: new Date().toISOString(), ...meta };
  fs.writeFileSync(lockPathFor(file), JSON.stringify(lock, null, 1));
  return lock;
}

/** verify the file is still the locked bytes. Any change is a refusal, not a warning. */
export function verifyLock(file, lock = null) {
  const lf = lockPathFor(file);
  if (!lock) {
    if (!fs.existsSync(lf)) return { ok: false, reason: `no delivery lock beside ${path.basename(file)} — the file that passed is not recorded` };
    try { lock = JSON.parse(fs.readFileSync(lf, "utf8")); }
    catch (e) { return { ok: false, reason: `the delivery lock is unreadable: ${e.message}` }; }
  }
  if (!fs.existsSync(file)) return { ok: false, reason: `the locked file is gone: ${file}` };
  const now = sha256(file);
  if (now !== lock.sha256)
    return { ok: false, reason: `the file changed after it passed: locked ${lock.sha256.slice(0, 12)} · on disk ${now.slice(0, 12)} — it must be re-checked from the start, not delivered`, locked: lock.sha256, found: now };
  return { ok: true, detail: `${path.basename(file)} is the locked bytes (${now.slice(0, 12)})`, locked: lock.sha256 };
}
