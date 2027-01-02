#!/usr/bin/env node
/* Reading outside the project goes through one door, and the door has a list.
 *
 * The count per file is deliberate: a new direct system read in a file that already has
 * some changes the count, and a new file is not on the list at all — both fail here.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { systemReadSync, systemPath, scanDirectSystemReads } from "../engine/system_read.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

/* the reviewed direct reads: file → how many, and why they are not through the door */
const REVIEWED = {
  /* the gate judges the system it runs in: it reads the renderer, the config and the
     owner's decisions. Counts are the audit: a new read changes one. */
  "bin/constitution_v2.mjs": { max: 35, why: "the gate judges the system it runs in" },
  "bin/constitution.mjs": { max: 19, why: "the older constitution module, same job" },
  "bin/basira_v2.mjs": { max: 14, why: "the build reads the system's own engine and assets" },
  "bin/make_reference_fixture.mjs": { max: 5, why: "builds the reference fixture from the system's own assets" },
  "bin/asset_registry.mjs": { max: 4, why: "the registry tool indexes the system's assets" },
  "bin/title_face_on_frame.mjs": { max: 3, why: "proves the title face from the system's font" },
  "bin/materials_manifest.mjs": { max: 3, why: "the licence manifest reads the system's library" },
  "bin/fixed_assets.mjs": { max: 3, why: "the fixed assets the system ships" },
  "bin/preflight.mjs": { max: 2, why: "preflight checks the system's own inputs" },
  "bin/gate_smoke.mjs": { max: 2, why: "the gate smoke test reads the constitution" },
  "bin/font_dom_proof.mjs": { max: 2, why: "proves the font from the system's font file" },
  "bin/audio_bus.mjs": { max: 1, why: "reads the system's mix gate" },
  "bin/check_button_only.mjs": { max: 1, why: "reads the renderer" },
  "bin/elements_proof.mjs": { max: 1, why: "reads the element engine" },
  "bin/generated_audio_probe.mjs": { max: 1, why: "probes generated audio against the system's profile" },
  "bin/mapclip.mjs": { max: 1, why: "reads the map renderer" },
  "bin/measure_build.mjs": { max: 1, why: "measures a build against the system's rules" },
  "bin/mix.mjs": { max: 1, why: "reads the system's mix gate" },
  "bin/preview_stills.mjs": { max: 1, why: "renders stills from the system's engine" },
  "bin/title_fit_check.mjs": { max: 1, why: "measures a title against the system's font" },
  "bin/proof_demo.mjs": { max: 1, why: "a demo that reads the system's engine" },
};

const rel_skip = (r) => r === "engine/system_read.mjs"; // the door itself
const PATTERNS = [/path\.join\(\s*ctx\.systemDir/g, /path\.join\(\s*sys\s*,/g, /path\.join\(\s*SYSTEM\s*,/g, /path\.join\(\s*SYSTEM_DIR\s*,/g];
const count = (src) => PATTERNS.reduce((n, re) => n + (src.match(re) || []).length, 0);

const offenders = [];
for (const dir of ["bin", "engine"]) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!/\.(mjs|js)$/.test(f)) continue;
    if (/_?tests?\.mjs$/.test(f)) continue;
    if (rel_skip(`${dir}/${f}`)) continue;
    const rel = `${dir}/${f}`;
    const n = count(fs.readFileSync(path.join(ROOT, rel), "utf8"));
    if (!n) continue;
    const rule = REVIEWED[rel];
    if (!rule) { offenders.push(`${rel} (${n} reads, not on the list)`); continue; }
    if (n > rule.max) offenders.push(`${rel} (${n} reads, list allows ${rule.max})`);
  }
}
t("no file reads the system outside the reviewed list", offenders.length === 0, offenders.slice(0, 4).join(" | "));

/* the door itself */
const ctx = { systemDir: ROOT };
t("a reviewed path is read", (systemReadSync(ctx, "config/constitution.json") || "").includes("rules"));
t("an unreviewed path is refused", (() => { try { systemReadSync(ctx, "projects/roanoke_v6/episode.json"); return false; } catch (e) { return /not on the reviewed list/.test(e.message); } })());
t("a path that escapes the system is refused", (() => { try { systemReadSync(ctx, "../../etc/passwd"); return false; } catch (e) { return /not on the reviewed list/.test(e.message); } })());
t("a missing reviewed file returns null rather than throwing", systemReadSync(ctx, "gov/reference_standards.json") !== undefined);
t("the path helper stays inside the system", systemPath(ctx, "config/grades.json").startsWith(ROOT));

/* the scanner catches a new read: a file nobody reviewed shows up */
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sysread-"));
  fs.mkdirSync(path.join(tmp, "bin"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "bin", "new_rule.mjs"), "const p = path.join(ctx.systemDir, 'data', 'asset_registry.json');");
  const found = scanDirectSystemReads(tmp);
  t("a new file reading the system is found by the scan", found["bin/new_rule.mjs"] === 1, JSON.stringify(found));
  fs.rmSync(tmp, { recursive: true, force: true });
}

process.exit(fails ? 1 : 0);
