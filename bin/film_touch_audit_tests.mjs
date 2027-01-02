#!/usr/bin/env node
/* A mandatory rule that touches neither the film nor the media is judging a document.
 *
 * Independent review, 2 Jan 2027: 33 mandatory rules read only episode.json. Each one is
 * either wired to a measurement of the film or its media, or listed here as episode-only
 * with the decision that makes it mandatory anyway.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const src = fs.readFileSync(path.join(ROOT, "bin/constitution_v2.mjs"), "utf8");
const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "config/constitution.json"), "utf8"));

/* the body of each check function */
const bodies = new Map();
const re = /async (check_[a-z0-9_]+)\(ctx\)\s*\{/g;
let m;
while ((m = re.exec(src))) {
  const start = m.index;
  let depth = 0, i = src.indexOf("{", start);
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") { depth--; if (!depth) { bodies.set(m[1], src.slice(start, j)); break; } }
  }
}
const TOUCH = [/ctx\.film/, /ctx\.video/, /ctx\.frames/, /ctx\.blackGaps/, /ctx\.loudness/, /ctx\.renderReport/,
  /ffprobe/, /ffmpeg/, /ctx\.audio/, /ctx\.words/, /ctx\.titles/, /ctx\.sentences/, /ctx\.approvedAudioDuration/,
  /ctx\.narrator/, /ctx\.outDir/, /ctx\.duration/, /ctx\.epDir/, /readFileSync|existsSync|statSync/, /measureInkAt/];

/* rules that judge the episode document and are mandatory for that reason */
/* the register of rules that read neither the film nor a media file, with the reason
 * each is mandatory anyway (docs/EPISODE_ONLY_RULES.json) */
const REGISTER = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/EPISODE_ONLY_RULES.json"), "utf8")).rules;
const EPISODE_ONLY = new Set(Object.keys(REGISTER));

const mandatory = doc.rules.filter((r) => r.type === "mandatory");
const docOnly = [];
for (const r of mandatory) {
  const body = bodies.get(r.check);
  if (!body) continue;
  if (TOUCH.some((x) => x.test(body))) continue;
  docOnly.push(r.id);
}
const unlisted = docOnly.filter((id) => !EPISODE_ONLY.has(id));
t("every mandatory rule touches the film, the media, or is a declared episode rule",
  unlisted.length === 0, `${unlisted.length}: ${unlisted.slice(0, 12).join(", ")}`);
t("the audit found the rules it judges", mandatory.length > 60, `${mandatory.length} mandatory rules, ${docOnly.length} episode-only`);
t("every registered rule is still a mandatory rule", [...EPISODE_ONLY].every((id) => mandatory.some((r) => r.id === id)), "");
{ const pixels = Object.entries(REGISTER).filter(([, v]) => v.basis === "pixels").map(([k]) => k);
  console.log(`  open: ${pixels.length} registered rule(s) still need a pixel measurement — ${pixels.join(", ")}`); }

process.exit(fails ? 1 : 0);
