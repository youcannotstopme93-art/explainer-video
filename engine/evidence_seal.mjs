import fs from "node:fs";
/* A measurement on disk is a claim, and a claim anyone can edit is not evidence.
 *
 * Independent audit (2 Jan 2027): writing blackGaps: [] into out/gate_ctx_*.json
 * made NO_BLACK_FRAMES pass an entirely black film, and the gate also accepted
 * out/film_evidence/*.json on a matching film hash alone. The numbers were never
 * wrong; nothing proved they were produced by the tool on this film.
 *
 * The seal binds the measurement to the film it was measured on and to the code
 * that measured it. An entry whose seal does not verify is not read: the gate
 * measures again, and a re-measurement is the only thing that can pass.
 */
import crypto from "node:crypto";
import { codeDigest } from "./gate_journal.mjs";

const stable = (v) => {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => k !== "__seal").map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  return JSON.stringify(v === undefined ? null : v);
};

export function seal(data, filmSha, root) {
  return crypto.createHash("sha256").update(`${String(filmSha)}\n${codeDigest(root)}\n${stable(data)}`).digest("hex").slice(0, 32);
}

export function sealed(data, filmSha, root) {
  return { ...data, __seal: seal(data, filmSha, root) };
}

/* true only when the entry carries a seal and it matches this film and this code */
export function verifySeal(obj, filmSha, root) {
  if (!obj || typeof obj !== "object" || !obj.__seal) return false;
  return obj.__seal === seal(obj, filmSha, root);
}

/* Writing a sealed line, and failing loudly when it cannot be written: a gate whose
 * audit line is missing has no record of its verdict (independent review, 2 Jan 2027). */
export function appendSealed(file, entry, filmSha, root) {
  const line = { ...entry, __seal: seal(entry, filmSha, root) };
  fs.appendFileSync(file, JSON.stringify(line) + "\n");
  return line;
}
