#!/usr/bin/env node
/* Every rule that reads outside its project is listed here, and the list is the audit.
 *
 * Independent review, 2 Jan 2027: GENERATED_NATIVE_AUDIO judged a cleanroom film against
 * Roanoke's registry. A new read outside the project must be a deliberate decision, so
 * this test fails when one appears that nobody has reviewed.
 */
import fs from "node:fs";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const src = fs.readFileSync(path.join(ROOT, "bin/constitution_v2.mjs"), "utf8");
const reads = [...src.matchAll(/path\.join\(\s*(?:sys|ctx\.systemDir)[^)]*\)/g)].map((m) => m[0].replace(/\s+/g, " "));
const unique = [...new Set(reads)].sort();
/* the reviewed list: system-level files a rule may read, each with why */
const REVIEWED = [
  /* the system's own code and config: a rule that judges the renderer reads it */
  "path.join(ctx.systemDir || \"\", \"config\", \"constitution.json\")",
  "path.join(ctx.systemDir || \"\", \"config\", \"map_zoom.json\")",
  "path.join(ctx.systemDir || \"\", \"gov\", \"reference_standards.json\")",
  "path.join(ctx.systemDir || \".\", \"config.json\")",
  "path.join(ctx.systemDir || SYSTEM_DIR, \"bin\", \"mix_gate.mjs\")",
  "path.join(ctx.systemDir || SYSTEM_DIR, \"config\", \"constitution.json\")",
  "path.join(ctx.systemDir, \"assets\", \"logo130.png\")",
  "path.join(ctx.systemDir, \"assets\", \"reference\")",
  "path.join(ctx.systemDir, \"assets\", \"sfx\", \"manifest.json\")",
  "path.join(ctx.systemDir, \"assets\", \"svg\")",
  "path.join(ctx.systemDir, \"bin\")",
  "path.join(ctx.systemDir, \"config\", \"constitution.json\")",
  "path.join(ctx.systemDir, \"config\", \"grades.json\")",
  "path.join(ctx.systemDir, \"docs\", \"DECISIONS_LOCKED.json\")",
  /* the owner's approved cue sheet: read only when the episode declares sfxCues: system */
  "path.join(ctx.systemDir, \"docs\", \"SFX_CUES_APPROVED.json\")",
  "path.join(ctx.systemDir, \"engine\")",
  "path.join(ctx.systemDir, \"engine\", \"block.html\")",
  "path.join(ctx.systemDir, \"engine\", \"gold_rule.js\")",
  "path.join(ctx.systemDir, \"engine\", \"map.js\")",
  "path.join(ctx.systemDir, \"engine\", \"templates.js\")",
  "path.join(ctx.systemDir, \"engine\", \"title_font.js\")",
  "path.join(ctx.systemDir, \"engine\", \"title_purpose.js\")",
  "path.join(ctx.systemDir, \"engine\", \"title_timeline.js\")",
  "path.join(ctx.systemDir, \"engine\", \"title_useful.js\")",
  "path.join(ctx.systemDir, r)",
  "path.join(sys, \"data\", \"materials_manifest.json\")",
  "path.join(sys, \"engine\", \"block.html\")",
  "path.join(sys, \"engine\", \"map.js\")",
  "path.join(sys, rel)",
];
const unreviewed = unique.filter((r) => !REVIEWED.includes(r));
t("no rule reads outside its project without being listed here", unreviewed.length === 0, unreviewed.join(" | ").slice(0, 200));

/* the three rules that used the machine registry now answer for the project's own */
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "audit-"));
for (const [name, fn] of [["GENERATED_CLIP_REGISTERED", "check_generated_clip_registered"], ["GENERATED_NATIVE_AUDIO", "check_generated_native_audio"], ["SHOT_MATERIAL_BOUND", "check_shot_material_bound"]]) {
  const r = await CHECKS[fn]({ systemDir: ROOT, epDir: tmp, outDir: tmp, ep: { blocks: [], materials: [] }, rule: {} });
  t(`${name} says this project has no registry instead of reading another one`, r.result === "UNVERIFIED" && /this project has no asset registry/.test(r.detail), `${r.result} — ${String(r.detail).slice(0, 90)}`);
}
fs.rmSync(tmp, { recursive: true, force: true });

process.exit(fails ? 1 : 0);
