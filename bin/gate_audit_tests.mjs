/* gate_audit_tests — a verdict that leaves no record is not auditable.
 *
 *   node bin/gate_audit_tests.mjs
 *
 * The defect: the audit append read `items` from a scope that did not have it,
 * threw `items is not defined`, swallowed the error and wrote nothing, so
 * GATE_AUDIT_LOG failed on a film that had been graded. The counts are now built
 * from the arguments given, an absent list counts as zero, and the entry is
 * appended as one JSON line.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildGateAuditEntry, appendGateAuditEntry, summariseItems } from "../engine/gate_audit.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));

const items = [
  { id: "A", type: "mandatory", result: "PASS" },
  { id: "B", type: "mandatory", result: "FAIL" },
  { id: "C", type: "mandatory", result: "UNVERIFIED" },
  { id: "D", type: "quality", result: "FAIL" },
];

/* --- counts --------------------------------------------------------------- */
const c = summariseItems(items);
check("mandatory items are counted", c.mandatory === 3, JSON.stringify(c));
check("pass, fail and unverified are counted inside mandatory only", c.pass === 1 && c.fail === 1 && c.unverified === 1, JSON.stringify(c));
check("an absent list counts as zero instead of throwing", JSON.stringify(summariseItems()) === '{"mandatory":0,"pass":0,"fail":0,"unverified":0}');
check("a non-array is treated as an absent list", summariseItems(null).mandatory === 0);

/* --- the entry ------------------------------------------------------------ */
const passEntry = buildGateAuditEntry({ runId: "run-1", film: "/x/episode.mp4", filmSha256: "a".repeat(64),
  constitutionSha256: "b".repeat(64), items, decision: "PASS", command: "node bin/basira_v2.mjs projects/x" });
check("a PASS entry exits 0", passEntry.exit_code === 0);
check("and names who allowed it", /human approval still pending/.test(passEntry.allowed_by));
check("and carries the film's own sha", passEntry.film_sha256 === "a".repeat(64));
check("and the constitution's sha", passEntry.constitution_sha256 === "b".repeat(64));
const failEntry = buildGateAuditEntry({ items, decision: "FAIL" });
check("a FAIL entry exits non-zero", failEntry.exit_code === 1);
check("and is marked refused", failEntry.allowed_by === "refused");
check("a fast run says it is not a delivery verdict", buildGateAuditEntry({ items, decision: "PASS", fast: true }).gate_mode.startsWith("fast"));
check("an entry with no items still builds", buildGateAuditEntry({ decision: "FAIL" }).counts.mandatory === 0);

/* --- the file ------------------------------------------------------------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gate-audit-"));
const file = path.join(dir, "gate_audit.jsonl");
appendGateAuditEntry(file, failEntry);
appendGateAuditEntry(file, passEntry);
const lines = fs.readFileSync(file, "utf8").trim().split("\n");
check("each verdict appends one line", lines.length === 2, `${lines.length} line(s)`);
check("the earlier line is not overwritten", JSON.parse(lines[0]).result === "FAIL");
check("and every line parses", lines.every((l) => { try { JSON.parse(l); return true; } catch { return false; } }));

/* --- the renderer uses it ------------------------------------------------- */
const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");
const spec = (src.match(/import \{[^}]*\} from "(\.\.\/engine\/gate_audit\.mjs)"/) || [])[1] || "";
check("basira_v2.mjs imports the audit module", Boolean(spec), spec || "no import");
check("and the import resolves", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and the old counts line that read an undefined `items` is gone", !/counts: \{ mandatory: items\.filter/.test(src));
check("and the gate writes the audit line through a module that seals it", /appendSealed\s*\(|appendGateAuditEntry\s*\(/.test(src));

console.log(`\ngate_audit_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
