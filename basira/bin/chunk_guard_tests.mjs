// Three cases for the chunk guard, each one a real ffmpeg reading:
//   a black chunk against a bright plate must throw,
//   a bright chunk against a bright plate must pass,
//   a black chunk against a dark plate must pass (nothing is claimed there).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { assertChunkHasPicture } from "./chunk_guard.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chunkguard-"));
const make = (name, filter) => {
  const f = path.join(dir, name);
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", filter, "-t", "2",
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", f]);
  if (r.status !== 0) { console.error(`fixture ${name} failed`); process.exit(2); }
  return f;
};
const bright = make("bright.mp4", "testsrc2=s=320x180:r=25");
const black = make("black.mp4", "color=c=black:s=320x180:r=25");

const cases = [
  { name: "a black chunk where the plate is bright", chunk: black, plate: bright, want: "throw" },
  { name: "a bright chunk where the plate is bright", chunk: bright, plate: bright, want: "pass" },
  { name: "a black chunk where the plate is dark too", chunk: black, plate: black, want: "pass" },
];
let bad = 0;
for (const c of cases) {
  let got = "pass", why = "";
  try { await assertChunkHasPicture(c.chunk, 0, 2, c.plate); }
  catch (e) { got = "throw"; why = e.message.slice(0, 80); }
  const ok = got === c.want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.name}: want ${c.want}, got ${got}${why ? " — " + why : ""}`);
}
console.log(bad ? `CHUNK GUARD FAILED: ${bad}/${cases.length}` : `CHUNK GUARD PASS: ${cases.length}/${cases.length}`);
process.exitCode = bad ? 1 : 0;
