#!/usr/bin/env node
/* make_episode_tests.mjs — the converter never borrows another episode's numbers.
 *   node bin/make_episode_tests.mjs */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const SYS = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`ok   ${n} — ${d}`); } else { fail++; console.log(`BAD  ${n} — ${d}`); } };
const run = (dir) => spawnSync("node", [path.join(SYS, "bin", "make_episode.mjs"), path.join(dir, "desc.json"), path.join(dir, "titles.json"), path.join(dir, "out")], { encoding: "utf8" });
const mk = (settings) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "basira-ep-"));
  fs.writeFileSync(path.join(d, "desc.json"), JSON.stringify({ approved_audio: { path: "a.wav", sha256: "abc", fps: 25 }, blocks: [] }));
  fs.writeFileSync(path.join(d, "titles.json"), "{}");
  if (settings) fs.writeFileSync(path.join(d, "episode_settings.json"), JSON.stringify(settings));
  return d;
};
{
  const r = run(mk(null));
  ok("no settings file is refused", r.status === 2 && /no settings file/.test(r.stderr), r.stderr.trim().split("\n")[0].slice(0, 90));
}
{
  const r = run(mk({ id: "ep", fps: 30 }));
  ok("a settings file missing keys is refused by name", r.status === 2 && /missing:/.test(r.stderr) && /endCard/.test(r.stderr), r.stderr.trim().split("\n")[0].slice(0, 90));
}
{
  const s = { id: "my_episode", fps: 30, width: 1920, height: 1080, endCard: "public/card.mp4", endCardSeconds: 3, motionPerMinute: 8, videoBitrateK: 3500, fileName: "film.mp4" };
  const d = mk(s);
  const r = run(d);
  const epFile = path.join(d, "out", "episode.json");
  const ep = fs.existsSync(epFile) ? JSON.parse(fs.readFileSync(epFile, "utf8")) : null;
  ok("a complete settings file produces the episode", r.status === 0 && ep && ep.id === "my_episode" && ep.fileName === "film.mp4" && ep.endCard === "public/card.mp4",
    ep ? `id ${ep.id} · ${ep.width}x${ep.height} · ${ep.fileName}` : r.stderr.slice(0, 80));
  ok("no Roanoke value survives in the output", ep && !/roanoke|ayutthaya/i.test(JSON.stringify(ep)), "no roanoke/ayutthaya string in episode.json");
}
console.log(`\nMAKE EPISODE TESTS ${fail ? "FAILED" : "PASS"}: ${pass}/${pass + fail} — an episode declares its own numbers or it is refused`);
process.exit(fail ? 1 : 0);
