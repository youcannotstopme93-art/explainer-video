/* Outputs never overwrite an approved input.
 *
 * The gate used to write the resolved episode back over projects/<p>/episode.json
 * whenever it ran (independent review, 2 Jan 2027). episode.json is an input: the
 * owner approves its words, blocks and titles. A run that derives frame offsets or
 * element timings keeps them in out/, beside every other derived artefact.
 */
import fs from "node:fs";
import path from "node:path";

export function persistEpisode(episode, { epDir, outDir, reason = "derived state" }) {
  const text = JSON.stringify(episode, null, 1);
  const input = path.join(epDir, "episode.json");
  const derived = path.join(outDir, "episode.resolved.json");
  if (!fs.existsSync(input)) {
    fs.mkdirSync(epDir, { recursive: true });
    fs.writeFileSync(input, text);
    return { wrote: "input", path: input, changed: true };
  }
  const before = fs.readFileSync(input, "utf8");
  if (before === text) return { wrote: "nothing", path: input, changed: false };
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(derived, text);
  return { wrote: "derived", path: derived, changed: true, reason, input_untouched: input };
}
