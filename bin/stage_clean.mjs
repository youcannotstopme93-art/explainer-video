/* Basira engine — who may delete what.
 *
 * Each stage owns the files it produces and nothing else. A mix that removes the
 * encoded film deletes the delivery to clean up after itself; that is a defect,
 * not housekeeping. The only way to remove another stage's output is to say so
 * out loud with --force-clean.
 */
import fs from "node:fs";
import path from "node:path";

export const STAGE_OUTPUTS = {
  // what a mix produces, and therefore what a mix may remove before rebuilding
  mix: ["mix.m4a", "audio_report.json", "audio/sfx_bus.wav", "audio/mix_sum.wav", "audio/mix_premaster.wav"],
  // the encode owns the film and its pass logs; the film name is passed in
  encode: ["x264pass-0.log", "x264pass-0.log.mbtree", "x264pass-2.done"],
};

export function stageOwns(stage, file) {
  return (STAGE_OUTPUTS[stage] || []).includes(file);
}

/**
 * Remove the files this stage owns **and that its input has outrun**. A file
 * newer than the source that feeds it is a checkpoint, not stale output: pass 1
 * of x264 is exactly that, and deleting it would throw away eleven minutes of
 * work on every resumed session. Files belonging to another stage are left alone
 * unless forceClean is set.
 * @param {string|null} sourceTime mtime of the stage's input; null means "no source known"
 * @returns {{removed: string[], kept: string[], forced: string[], kept_fresh: string[]}}
 */
export function cleanStage({ outDir, stage, filmName = "episode.mp4", forceClean = false, sourceTime = null }) {
  const owned = [...(STAGE_OUTPUTS[stage] || [])];
  if (stage === "encode") owned.push(filmName);
  const foreign = ["mix.m4a", "audio_report.json", filmName, "master.mp4"]
    .filter((f, i, a) => !owned.includes(f) && a.indexOf(f) === i);
  const removed = [], kept = [], forced = [], keptFresh = [];
  const drop = (rel) => {
    const p = path.join(outDir, rel);
    if (!fs.existsSync(p)) return false;
    fs.rmSync(p, { force: true, recursive: true });
    return true;
  };
  for (const rel of owned) {
    const p = path.join(outDir, rel);
    if (!fs.existsSync(p)) continue;
    // newer than the input that feeds it means the work is still current
    const fresh = sourceTime != null && fs.statSync(p).mtimeMs >= sourceTime;
    if (fresh && !forceClean) { keptFresh.push(rel); continue; }
    if (drop(rel)) removed.push(rel);
  }
  for (const rel of foreign) {
    if (!fs.existsSync(path.join(outDir, rel))) continue;
    if (forceClean) { if (drop(rel)) forced.push(rel); }
    else kept.push(rel);
  }
  return { removed, kept, forced, kept_fresh: keptFresh };
}
