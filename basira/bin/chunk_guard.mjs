// A chunk that encoded is not a chunk with a picture in it.
//
// One chunk of b12 encoded ten seconds of black at 61 kb/s while every other
// chunk in the build sat between 4,300 and 7,800 kb/s. The length check passed
// it and the film went out with ten seconds of nothing, so the chunk is read
// back against its own plate before it is allowed to become part of a block.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ymaxAt = (file, at) => new Promise((res) => {
  const pr = spawn("ffmpeg", ["-v", "error", "-ss", String(at), "-i", file, "-frames:v", "1",
    "-vf", "drawbox=x=56:y=44:w=130:h=130:color=black:t=fill,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-",
    "-an", "-f", "null", "-"]);
  let o = "";
  pr.stderr.on("data", (d) => (o += d)); pr.stdout.on("data", (d) => (o += d));
  pr.on("close", () => { const m = /YMAX=([\d.]+)/.exec(o); res(m ? parseFloat(m[1]) : null); });
  pr.on("error", () => res(null));
});

export async function assertChunkHasPicture(chunk, t0, t1, plate) {
  if (!plate || !fs.existsSync(plate)) return { checked: false, reason: "no plate" };
  // the chunk starts at zero and the plate does not: the same instants are
  // read at the chunk's own offsets and at the block's absolute times.
  const span = t1 - t0;
  const rel = [span * 0.1, span / 2, span * 0.9];
  const at = rel.map((x) => t0 + x);
  const got = [];
  for (const x of rel) got.push(await ymaxAt(chunk, x));
  const want = [];
  for (const x of rel) want.push(await ymaxAt(plate, t0 + x));
  const gotMax = Math.max(...got.filter((v) => v != null), -1);
  const wantMax = Math.max(...want.filter((v) => v != null), -1);
  // the plate is the reference: a bright plate demands a bright chunk. A dark
  // plate is a dark scene, and nothing is claimed about it.
  if (wantMax >= 60 && gotMax < Math.max(32, wantMax * 0.25))
    throw new Error(`chunk has no picture where the plate does: chunk YMAX ${gotMax}, plate YMAX ${wantMax} at ${at.map((x) => x.toFixed(1)).join("/")}s`);
  return { checked: true, gotMax, wantMax };
}

export function blockPlateOf(chunkPath, blocks, epDir) {
  const id = path.basename(chunkPath).split("_")[0];
  const b = (blocks || []).find((x) => x.id === id);
  if (!b || !b.plate) return null;
  const p = path.resolve(epDir, b.plate);
  return fs.existsSync(p) ? p : null;
}
