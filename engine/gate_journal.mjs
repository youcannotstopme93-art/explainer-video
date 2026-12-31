/* gate_journal — a journal belongs to the inputs it was written against.
 *
 * The journal is named after the film's sha alone. A verdict also depends on the
 * episode, the constitution and the settings, so changing any of them and running
 * the gate again replayed the old answers: an episode whose materials, rects and
 * manifest had all changed came back with the same 20 overlapping titles, because
 * those answers were journalled before the change.
 *
 * The key is the film plus a digest of the inputs the verdict depends on.
 */
import crypto from "node:crypto";

export function inputsDigest(parts = {}) {
  const ordered = Object.keys(parts).sort().map((k) => `${k}=${parts[k] ?? ""}`).join("\n");
  return crypto.createHash("sha256").update(ordered).digest("hex").slice(0, 12);
}

export function journalName(filmSha, parts) {
  const film = String(filmSha || "").slice(0, 12);
  return `gate_pass1_${film}_${inputsDigest(parts)}`;
}
