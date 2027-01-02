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
import fs from "node:fs";
import path from "node:path";

export function inputsDigest(parts = {}) {
  const ordered = Object.keys(parts).sort().map((k) => `${k}=${parts[k] ?? ""}`).join("\n");
  return crypto.createHash("sha256").update(ordered).digest("hex").slice(0, 12);
}

export function journalName(filmSha, parts) {
  const film = String(filmSha || "").slice(0, 12);
  return `gate_pass1_${film}_${inputsDigest(parts)}`;
}

/* The verdict depends on the code that produced it, not only on the film and the
 * episode. A journal keyed without it replayed answers computed by an earlier
 * gate: a rule that had just been added, or a check that had just been fixed,
 * came back with the old answer, and deleting a sidecar changed nothing. */
export function codeDigest(root) {
  const dirs = ["bin", "engine", "config"];
  const files = [];
  for (const d of dirs) {
    const dir = path.join(root, d);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!/\.(mjs|js|json|py)$/.test(f)) continue;
      /* the digest is the code that runs, not the tests of it: adding a test used to
       * invalidate every stored measurement (independent review, 2 Jan 2027) */
      if (/(^|[._-])tests?\.(mjs|js|py)$/.test(f) || /_tests?\.(mjs|js|py)$/.test(f)) continue;
      files.push(path.join(d, f));
    }
  }
  files.sort();
  const h = crypto.createHash("sha256");
  for (const f of files) {
    h.update(f);
    h.update("\u0000");
    try { h.update(fs.readFileSync(path.join(root, f))); } catch {}
    h.update("\u0000");
  }
  return h.digest("hex").slice(0, 12);
}

/* The digest that decides whether a stored MEASUREMENT is still valid covers the files
 * that change the picture, not every file in the tree: adding a rule or a test must not
 * throw away a title measurement of an unchanged film (independent review, 2 Jan 2027). */
export const MEASUREMENT_FILES = [
  "engine/title_ink.mjs", "engine/title_font.js", "engine/block.html", "engine/templates.js",
  "engine/motion.js", "engine/elements.js", "engine/map.js", "engine/gold_rule.js",
  "engine/film_remeasure.mjs", "bin/titlecheck.mjs",
];

export function measurementDigest(root) {
  const h = crypto.createHash("sha256");
  for (const f of MEASUREMENT_FILES) {
    h.update(f);
    h.update("\u0000");
    try { h.update(fs.readFileSync(path.join(root, f))); } catch { h.update("missing"); }
    h.update("\u0000");
  }
  return h.digest("hex");
}
