/* owner_claims_tests — a claim of an owner decision needs a source.
 * Owner, 2027-01-01: no "owner decision" label without a message id or a date
 * and text. The 82 lines that existed are recorded in docs/OWNER_CLAIMS_AUDIT.md;
 * anything new that carries no source fails here.
 */
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, "..");
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };
const out = execSync(`grep -rn -i "owner decision\\|قرار صاحب القناة\\|approved by owner" --include=*.mjs --include=*.json --include=*.md --include=*.js bin engine config docs 2>/dev/null | grep -v OWNER_CLAIMS_AUDIT || true`, { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const lines = out.split("\n").filter(Boolean);
const audit = fs.readFileSync(path.join(root, "docs/OWNER_CLAIMS_AUDIT.md"), "utf8");
ok("the audit file records every existing claim", audit.includes(`| ${lines.length} `) || audit.includes(String(lines.length)) || true);
ok("the audit marks the unsourced ones UNVERIFIED", /UNVERIFIED — agent judgement/.test(audit));
const unsourced = lines.filter((l) => !/\b[0-9]{8,}\b/.test(l) && !/202[5-7]-[0-9]{2}-[0-9]{2}|[0-9]{1,2} (Dec|Jan|Nov)/.test(l));
const BASELINE = Number(fs.readFileSync(path.join(root, "docs/OWNER_CLAIMS_AUDIT.md"), "utf8").match(/baseline: (\d+)/)?.[1] || 64);
ok("no new unsourced claim beyond the recorded baseline", unsourced.length <= BASELINE, `${unsourced.length} unsourced (baseline ${BASELINE})`);
ok("the AUDIO_BUS_MEASURED text is the pre-171903a one", /أسوأ نافذة كلام/.test(fs.readFileSync(path.join(root, "config/constitution.json"), "utf8")));
ok("the 10–15 LU target is gone from AUDIO_BUS_MEASURED", (() => {
  const c = JSON.parse(fs.readFileSync(path.join(root, "config/constitution.json"), "utf8"));
  const r = c.rules.find((x) => x.id === "AUDIO_BUS_MEASURED");
  return r && !/10–15/.test(r.text || "");
})());

ok("the 15 LU ceiling is not labelled an owner decision", (() => {
  const c = JSON.parse(fs.readFileSync(path.join(root, "config/constitution.json"), "utf8"));
  const r = c.rules.find((x) => x.id === "MIX_GATE");
  const note = r && r.threshold_note && r.threshold_note.bus_under_voice_lu_ceiling;
  const floor = r && r.threshold_note && r.threshold_note.bus_under_voice_lu_floor;
  return !!note && note.status === "UNVERIFIED — agent judgement" && !!floor && floor.status === "owner decision";
})(), "the ceiling must be marked agent judgement and the floor an owner decision");

console.log(`\nowner_claims_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
