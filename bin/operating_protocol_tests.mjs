/* operating_protocol_tests — the protocol is tested, not described.
 *
 *   node bin/operating_protocol_tests.mjs
 *
 * Three things are checked, and each one fails loudly:
 *   1. the rules exist once, in one canonical file, and the three files a session
 *      actually loads are generated from it (no hand-edited copy can pass);
 *   2. a fresh process, started from a different working directory, loads the rules
 *      and says so (bin/protocol_boot.mjs) — and refuses when a pointer is stale;
 *   3. the claim linter rejects each way a claim can be unsupported: a review with
 *      no evidence, a decision with no reference, a transferred fact with no source,
 *      an invented explanation, and a question whose answer is already documented.
 *
 * The linter is only worth its exit code if it fails on the bad record and passes
 * on the good one, so both directions are asserted for every code.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditClaims } from "./protocol_audit.mjs";
import { CANONICAL, POINTERS, checkSync, readCanonical, renderPointer, ruleIds, writePointers } from "./protocol_sync.mjs";
import { bootCheck } from "./protocol_boot.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "protocol-"));

/* 1 — one canonical file, three generated pointers */
const canon = readCanonical(root);
const ids = ruleIds(canon.text);
check("the canonical protocol exists and names its rules", ids.length >= 5, `${CANONICAL}: ${ids.join(",")}`);
check("the five rules the owner fixed are all there", ["OP-1", "OP-2", "OP-3", "OP-4", "OP-5"].every((r) => ids.includes(r)), ids.join(","));
check("no rule id is repeated", new Set(ids).size === ids.length, ids.join(","));
const sync = checkSync(root);
check("AGENTS.md, CLAUDE.md and the cursor rule are generated from it", sync.result === "PASS", sync.detail);
for (const p of POINTERS) {
  const t = fs.readFileSync(path.join(root, p), "utf8");
  check(`${p} carries the source sha256`, t.includes(`PROTOCOL_SHA256: ${canon.sha256}`));
  check(`${p} carries every rule id`, ids.every((r) => t.includes(`## ${r} — `)));
}

/* a hand-edited or stale pointer must fail, and a missing one too */
const t1 = tmp();
fs.mkdirSync(path.join(t1, "docs"), { recursive: true });
fs.writeFileSync(path.join(t1, CANONICAL), canon.text);
writePointers(t1);
check("a freshly generated tree is in sync", checkSync(t1).result === "PASS", checkSync(t1).detail);
fs.appendFileSync(path.join(t1, "AGENTS.md"), "\n- rule added by hand\n");
const edited = checkSync(t1);
check("a hand-edited pointer fails the sync check", edited.result === "FAIL", edited.drift.map((d) => `${d.path}: ${d.reason}`).join(" | "));
check("and the reason names hand editing, not an older source", /edited by hand after generation/.test(JSON.stringify(edited.drift)), JSON.stringify(edited.drift));
fs.rmSync(path.join(t1, "CLAUDE.md"));
const missing = checkSync(t1);
check("a missing pointer fails the sync check", missing.result === "FAIL" && missing.drift.some((d) => d.path === "CLAUDE.md" && d.reason === "missing"), JSON.stringify(missing.drift));

/* 2 — a fresh process, different cwd, loads the rules */
const boot = bootCheck(root);
check("the boot check passes on this tree", boot.result === "PASS", boot.lines.join(" | "));
check("and it says how many rules it loaded", boot.lines.some((l) => new RegExp(`PROTOCOL_LOADED rules=${ids.length}`).test(l)), boot.lines.join(" | "));
const fresh = spawnSync("node", [path.join(root, "bin/protocol_boot.mjs")], { cwd: os.tmpdir(), encoding: "utf8" });
check("a fresh process started from another directory loads the rules", fresh.status === 0 && /PROTOCOL_LOADED rules=/.test(fresh.stdout), `exit ${fresh.status}: ${(fresh.stdout || fresh.stderr).trim().split("\n").slice(-1)[0]}`);

const t2 = tmp();
fs.mkdirSync(path.join(t2, "docs"), { recursive: true });
fs.writeFileSync(path.join(t2, CANONICAL), canon.text);
writePointers(t2);
fs.writeFileSync(path.join(t2, "AGENTS.md"), renderPointer("AGENTS.md", canon.text.replace(/## OP-3 — [^\n]*\n/, "## OP-3 (removed) — \n"), canon.sha256));
const stale = spawnSync("node", [path.join(root, "bin/protocol_boot.mjs"), `--root=${t2}`], { cwd: os.tmpdir(), encoding: "utf8" });
check("a stale pointer makes the boot check fail", stale.status === 1 && /PROTOCOL_STALE/.test(stale.stdout), `exit ${stale.status}: ${(stale.stdout || "").trim().split("\n")[0]}`);

/* 3 — the linter, both directions for every code */
const codes = (rec) => auditClaims(rec).violations.map((v) => v.code).sort();
const one = (item) => ({ items: [item] });

const cleanRecord = { items: [
  { id: "c1", kind: "test", claim: "tests ran", command: "node bin/operating_protocol_tests.mjs", exit_code: 0, evidence: "run:node bin/operating_protocol_tests.mjs exit=0" },
  { id: "c2", kind: "decision", claim: "protocol is standing", reference: "message:332212591" },
  { id: "c3", kind: "fact", claim: "the gate reads the constitution", origin: "file", source: "file:README.md:3" },
  { id: "c4", kind: "explanation", claim: "the map was flat because the zoom spec was empty", basis: "file:projects/roanoke_v6/episode.json:1" },
  { id: "c5", kind: "ask", claim: "which master ships", searched: ["docs/DECISIONS.md"], found_in: [] },
  { id: "c6", kind: "gap", what: "the owner's message body", searched: ["docs/DECISIONS.md", "git log"] },
] };
check("a fully supported report passes with zero violations", auditClaims(cleanRecord).violations.length === 0, JSON.stringify(auditClaims(cleanRecord).violations));
check("and every claim in it is counted", auditClaims(cleanRecord).checked === 6, String(auditClaims(cleanRecord).checked));

const cases = [
  ["a review with no evidence", { id: "x", kind: "review", claim: "I reviewed the maps" }, "CLAIM_WITHOUT_EVIDENCE"],
  ["a test claim with no exit code", { id: "x", kind: "test", claim: "tests pass", command: "node x.mjs", evidence: "looked fine" }, "CLAIM_WITHOUT_EVIDENCE"],
  ["a decision with a date and nothing else", { id: "x", kind: "decision", claim: "owner approved", reference: "2026-12-31" }, "DECISION_WITHOUT_REFERENCE"],
  ["a decision with no reference at all", { id: "x", kind: "decision", claim: "owner approved" }, "DECISION_WITHOUT_REFERENCE"],
  ["a fact taken from an agent with no source", { id: "x", kind: "fact", claim: "the visuals agent says it renders", origin: "agent" }, "TRANSFERRED_AS_FACT"],
  ["a fact from an earlier session with a vague source", { id: "x", kind: "fact", claim: "we agreed this", origin: "session", source: "previous session" }, "TRANSFERRED_AS_FACT"],
  ["an explanation with no basis", { id: "x", kind: "explanation", claim: "it failed because of the cache" }, "INVENTED_EXPLANATION"],
  ["a question whose answer is already in the repo", { id: "x", kind: "ask", claim: "what is the SFX level", searched: ["bin/mix.mjs"], found_in: ["docs/DECISIONS.md D-004"] }, "ASK_FOR_DOCUMENTED"],
  ["a question that does not say where it looked", { id: "x", kind: "ask", claim: "what is the mix target" }, "ASK_WITHOUT_SEARCH"],
  ["a recorded gap that does not say where it looked", { id: "x", kind: "gap", what: "the timing" }, "GAP_WITHOUT_SEARCH"],
  ["an unknown claim kind", { id: "x", kind: "vibes", claim: "it is fine" }, "UNKNOWN_KIND"],
];
for (const [name, item, code] of cases) check(`rejects ${name}`, codes(one(item)).includes(code), codes(one(item)).join(",") || "nothing reported");

check("a message id is accepted as a decision reference", codes(one({ id: "x", kind: "decision", claim: "d", reference: "message:332212591" })).length === 0);
check("a commit is accepted as a decision reference", codes(one({ id: "x", kind: "decision", claim: "d", reference: "commit:5f7058c" })).length === 0);
check("a file:line is accepted as a transferred fact's source", codes(one({ id: "x", kind: "fact", claim: "f", origin: "file", source: "file:bin/mix.mjs:12" })).length === 0);
check("an honest gap is accepted, not punished", codes(one({ id: "x", kind: "gap", what: "the message body", searched: ["docs/DECISIONS.md"] })).length === 0, codes(one({ id: "x", kind: "gap", what: "the message body", searched: ["docs/DECISIONS.md"] })).join(","));
check("a record with no items[] is refused", codes({ claims: [] }).includes("MALFORMED_RECORD"));
check("a non-object item is refused", codes({ items: ["I checked it"] }).includes("MALFORMED_ITEM"));

/* the CLI exit codes are the contract */
const dir = tmp();
const goodFile = path.join(dir, "good.json");
const badFile = path.join(dir, "bad.json");
fs.writeFileSync(goodFile, JSON.stringify(cleanRecord));
fs.writeFileSync(badFile, JSON.stringify({ items: [{ id: "b1", kind: "review", claim: "reviewed" }] }));
const run = (args) => spawnSync("node", [path.join(root, "bin/protocol_audit.mjs"), ...args], { cwd: os.tmpdir(), encoding: "utf8" });
check("the linter exits 0 on a supported report", run([goodFile]).status === 0, run([goodFile]).stderr);
const badRun = run([badFile]);
check("the linter exits 1 on an unsupported one", badRun.status === 1, `exit ${badRun.status}`);
check("and names the code", /CLAIM_WITHOUT_EVIDENCE/.test(badRun.stdout), badRun.stdout.trim());
check("the linter exits 2 on a missing file", run([path.join(dir, "nope.json")]).status === 2);
fs.writeFileSync(path.join(dir, "broken.json"), "{not json");
check("the linter exits 2 on unreadable json", run([path.join(dir, "broken.json")]).status === 2);

/* 4 — wired into the operation, not a note nobody reads */
const install = fs.readFileSync(path.join(root, "scripts/install.sh"), "utf8");
check("the environment check runs the protocol boot", /protocol_boot\.mjs/.test(install));
check("bin/check.mjs picks this test up (it runs every bin/*tests*.mjs)", /tests\\\.mjs\$/.test(fs.readFileSync(path.join(root, "bin/check.mjs"), "utf8")));
check("a guard runs the same checks on every check.mjs pass", fs.existsSync(path.join(root, "bin/guards/operating_protocol.mjs")));
const rulesLog = fs.readFileSync(path.join(root, "docs/RULES.md"), "utf8");
check("docs/RULES.md records the protocol with its source", /operating-protocol|OPERATING_PROTOCOL/.test(rulesLog), "no protocol entry in docs/RULES.md");

console.log(`\noperating_protocol_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
