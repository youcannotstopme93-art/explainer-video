#!/usr/bin/env node
/* make_episode_tests.mjs — the converter never borrows another episode's numbers.
 *   node bin/make_episode_tests.mjs */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
const SYS = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`ok   ${n} — ${d}`); } else { fail++; console.log(`BAD  ${n} — ${d}`); } };
const run = (dir) => spawnSync("node", [path.join(SYS, "bin", "make_episode.mjs"), path.join(dir, "desc.json"), path.join(dir, "titles.json"), path.join(dir, "out")], { encoding: "utf8" });
const mk = (settings, { words = true } = {}) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "basira-ep-"));
  /* a real alignment file: the converter records its hash and copies it beside the
   * episode, so the episode is self-contained */
  let decl = null;
  if (words) {
    fs.writeFileSync(path.join(d, "words.json"), JSON.stringify({ words: [{ word: "x", at: 0.5 }] }));
    decl = { file: "words.json", sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(d, "words.json"))).digest("hex") };
  }
  fs.writeFileSync(path.join(d, "desc.json"), JSON.stringify({ approved_audio: { path: "a.wav", sha256: "abc", fps: 25 }, blocks: [], ...(decl ? { words_alignment: decl } : {}) }));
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

{
  const r = run(mk({ id: "ep", fps: 25, width: 1920, height: 1080, endCard: "c.mp4", endCardSeconds: 3, motionPerMinute: 4, videoBitrateK: 16000, fileName: "ep.mp4" }, { words: false }));
  ok("a descriptor with no words alignment is refused", r.status === 2 && /no words alignment/.test(r.stderr), r.stderr.trim().split("\n")[0].slice(0, 90));
}
{
  const d = mk({ id: "ep", fps: 25, width: 1920, height: 1080, endCard: "c.mp4", endCardSeconds: 3, motionPerMinute: 4, videoBitrateK: 16000, fileName: "ep.mp4" });
  const r = run(d);
  const out = path.join(d, "out", "episode.json");
  const ep = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : null;
  ok("a complete descriptor produces an episode with its alignment recorded", r.status === 0 && ep && ep.wordsAlignment && /^[0-9a-f]{64}$/.test(ep.wordsAlignment.sha256), ep ? String(ep.wordsAlignment && ep.wordsAlignment.file) : "no episode");
  ok("the alignment file is copied beside the episode", ep && fs.existsSync(path.join(d, "out", ep.wordsAlignment.file)));
  ok("every plate becomes a material with its hash", ep && Array.isArray(ep.materials) && ep.materials.every((m) => m.id && m.sha256 && m.role === "block plate"), ep ? `${(ep.materials || []).length} material(s)` : "");
}
{
  const d = mk({ id: "ep", fps: 25, width: 1920, height: 1080, endCard: "c.mp4", endCardSeconds: 3, motionPerMinute: 4, videoBitrateK: 16000, fileName: "ep.mp4" });
  const desc = JSON.parse(fs.readFileSync(path.join(d, "desc.json"), "utf8"));
  desc.words_alignment.sha256 = "0".repeat(64);
  fs.writeFileSync(path.join(d, "desc.json"), JSON.stringify(desc));
  const r = run(d);
  ok("an alignment that is not the one the descriptor names is refused", r.status === 2 && /not the one the descriptor names/.test(r.stderr), r.stderr.trim().split("\n")[0].slice(0, 90));
}
{
  /* a descriptor that carries no shots and no elements: the converter derives them
   * from the plate and the narration (independent review, 2 Jan 2027) */
  const d = mk({ id: "ep", fps: 25, width: 1920, height: 1080, endCard: "c.mp4", endCardSeconds: 3, motionPerMinute: 4, videoBitrateK: 16000, fileName: "ep.mp4" });
  const plate = path.join(d, "public", "cut.mp4");
  fs.mkdirSync(path.dirname(plate), { recursive: true });
  spawnSync("ffmpeg", ["-v", "error", "-y",
    "-f", "lavfi", "-i", "color=c=black:s=320x180:r=25:d=2",
    "-f", "lavfi", "-i", "color=c=white:s=320x180:r=25:d=2",
    "-filter_complex", "[0][1]concat=n=2:v=1:a=0[v]", "-map", "[v]", "-pix_fmt", "yuv420p", plate]);
  const desc = JSON.parse(fs.readFileSync(path.join(d, "desc.json"), "utf8"));
  desc.blocks = [{ block: "b01", plate, plate_sha256: "a".repeat(64), plate_seconds: 4, audio_start_s: 0, audio_end_s: 4 }];
  fs.writeFileSync(path.join(d, "desc.json"), JSON.stringify(desc));
  const titles = JSON.parse(fs.readFileSync(path.join(d, "titles.json"), "utf8"));
  titles["b01"] = [{ text: "1590", enter_local: 0.3, exit_local: 2.8 }];
  fs.writeFileSync(path.join(d, "titles.json"), JSON.stringify(titles));
  const r = run(d);
  const ep = (() => { try { return JSON.parse(fs.readFileSync(path.join(d, "out", "episode.json"), "utf8")); } catch { return null; } })();
  const b = ep && ep.blocks && ep.blocks[0];
  ok("the converter derives shots from the plate", b && Array.isArray(b.shots) && b.shots.length === 2, b ? JSON.stringify((b.shots || []).map((x) => [x.start, x.end])) : `exit ${r.status} · ${(r.stdout + r.stderr).slice(0, 160)}`);
  ok("it derives element proposals from the narration", b && Array.isArray(b.elements) && b.elements.some((e) => e.status === "proposal"), b ? JSON.stringify((b.elements || []).map((e) => e.text)) : "");
  ok("the derived shot says where it came from", b && (b.shots || []).every((x) => x.source === "derived:scene"));
}
console.log(`\nMAKE EPISODE TESTS ${fail ? "FAILED" : "PASS"}: ${pass}/${pass + fail} — an episode declares its own numbers, its alignment and its materials, or it is refused`);
process.exit(fail ? 1 : 0);
