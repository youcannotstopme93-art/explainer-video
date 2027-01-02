/* A rendered chunk is a derived artefact, and its name has to say what it was made of.
 *
 * Independent review, 2 Jan 2027: the cleanroom's second title was changed and
 * --only=render skipped the block, because a chunk counted as done when the file was
 * there and its length was right. The film kept the old title, and the whole episode
 * rests on this: any title change has to invalidate the chunk it touches, and a change
 * in another block must not.
 */
import crypto from "node:crypto";

const h = (v) => crypto.createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

/* everything a block's picture depends on, and nothing else */
export function blockInputKey({ block, chunkSeconds, settingsFingerprint, codeDigest, plateSha }) {
  const own = {
    id: block.id,
    seconds: block.seconds,
    audioStart: block.audioStart ?? null,
    titles: (block.titles || []).map((t) => ({ text: t.text, gold: t.gold ?? null, in: t.in, out: t.out, style: t.style ?? null })),
    elements: block.elements ?? null,
    shots: block.shots ?? null,
    plate: plateSha ?? null,
    chunkSeconds,
    settingsFingerprint,
    codeDigest,
  };
  return h(own);
}

export function keyFile(chunksDir, blockId) { return `${chunksDir}/${blockId}.key`; }

/* read the key a block's chunks were rendered under */
export function readKey(file, fs) {
  try { return fs.readFileSync(file, "utf8").trim() || null; } catch { return null; }
}

/* rebuild when there is no key, when the key changed, or when the chunk files do not
 * match the key they claim. A missing key is the pre-key state and rebuilds once. */
export function chunkPlan({ currentKey, storedKey, chunkCount }) {
  if (!storedKey) return { rebuild: true, why: "no key on disk for this block's chunks" };
  if (storedKey !== currentKey) return { rebuild: true, why: `block inputs changed (${storedKey.slice(0, 8)} → ${currentKey.slice(0, 8)})` };
  if (!chunkCount) return { rebuild: true, why: "the key is current but there are no chunks" };
  return { rebuild: false, why: "key matches" };
}
