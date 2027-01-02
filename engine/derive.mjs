/* Shots and elements are derived from the source, not typed in by hand.
 *
 * Independent review, 2 Jan 2027: make_episode only passed shots and elements through
 * from the descriptor, so a new project had to invent them. Shots come from the plate
 * itself (a cut is a cut); elements come from the narration — a number or a name the
 * voice says is an element anchored to the word that says it, and it arrives as a
 * PROPOSAL, because the owner approves on-screen wording one batch at a time.
 */
import { spawn } from "node:child_process";

/* shot boundaries from the plate: ffmpeg's scene score, threshold 0.35 */
export function deriveShots(platePath, { seconds = null, threshold = 0.35 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "info", "-i", platePath, "-vf", `select='gt(scene,${threshold})',showinfo`, "-an", "-f", "null", "-"]);
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code !== 0) return reject(new Error(`scene scan failed: ${err.slice(0, 200)}`));
      const cuts = [...err.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]).sort((a, b) => a - b);
      const end = seconds != null ? seconds : (cuts.length ? null : null);
      const bounds = [0, ...cuts.filter((t) => t > 0.05), ...(end != null ? [end] : [])];
      const shots = [];
      for (let i = 0; i < bounds.length - 1; i++) {
        const a = bounds[i], b = bounds[i + 1];
        if (b - a < 0.2) continue;
        shots.push({ index: shots.length, start: +a.toFixed(3), end: +b.toFixed(3), source: "derived:scene" });
      }
      resolve(shots);
    });
  });
}

/* numbers, years and quoted names in a block's narration become element proposals */
const NUMBER = /(\d[\d,.:]*\d|\d)/g;
export function deriveElements({ titles = [], words = [], block = null, limit = 4 } = {}) {
  const said = new Set(words.map((w) => String(w.text || "").trim()));
  const out = [];
  const seen = new Set();
  for (const t of titles) {
    const text = String(t.text || "");
    for (const m of text.matchAll(NUMBER)) {
      const raw = m[0].replace(/[.,:]$/, "");
      if (seen.has(raw)) continue;
      /* the anchor is the word in the narration that says the number, so the element
       * is placed by the voice and not by a guess at the timing */
      const anchor = words.find((w) => String(w.text || "").replace(/[^\d]/g, "") === raw.replace(/[^\d]/g, "") && raw.replace(/[^\d]/g, ""));
      seen.add(raw);
      /* a derived element carries a type the engine can draw and the times its anchor
       * gives it: "number" is not an element type, and an element with no in/out enters
       * at undefined (found by running the second project through the gate) */
      const at = anchor ? anchor.start : t.in;
      out.push({
        block, type: "counter", text: raw,
        in: +Number(at).toFixed(3), out: +(Number(at) + 2).toFixed(3),
        anchor: anchor ? { word: anchor.text, at: anchor.start } : { word: null, at: t.in },
        status: "proposal",
        reason: anchor ? "the narration says this number" : "the title says this number; no spoken word matched it",
        source: "derived:number",
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/* what a block carries once derivation has run */
export function derivedBlockFields({ block, platePath, seconds, titles, words }) {
  const fields = {};
  if (!Array.isArray(block.shots)) fields.shotsPending = { platePath, seconds };
  if (!Array.isArray(block.elements)) fields.elements = deriveElements({ titles, words, block: block.id });
  return fields;
}

/* the same scene scan, synchronously: the converter is a plain script */
import { spawnSync } from "node:child_process";
export function deriveShotsSync(platePath, { seconds = null, threshold = 0.35 } = {}) {
  const r = spawnSync("ffmpeg", ["-v", "info", "-i", platePath, "-vf", `select='gt(scene,${threshold})',showinfo`, "-an", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`scene scan failed: ${String(r.stderr || "").slice(0, 200)}`);
  const cuts = [...String(r.stderr).matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]).sort((a, b) => a - b);
  const bounds = [0, ...cuts.filter((t) => t > 0.05), ...(seconds != null ? [seconds] : [])];
  const shots = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i], b = bounds[i + 1];
    if (b - a < 0.2) continue;
    shots.push({ index: shots.length, start: +a.toFixed(3), end: +b.toFixed(3), source: "derived:scene" });
  }
  return shots;
}
