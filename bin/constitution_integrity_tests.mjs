/* constitution_integrity_tests — an approval binds the rules' words.
 *
 *   node bin/constitution_integrity_tests.mjs
 *
 * A rule's source field may be corrected without a new decision; its text may not.
 * The newest approval records the digest of the text it approved, and the loader
 * refuses a file whose text no longer matches — otherwise "the constitution is
 * pinned" would mean nothing, because the file could be edited under the same sha.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConstitution, ruleTextDigest } from "./constitution_v2.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const consFile = path.join(root, "config/constitution.json");
const apFile = path.join(root, "config/constitution.approvals.json");

const doc = loadConstitution(consFile);
check("the constitution loads", doc.rules.length >= 90, `${doc.rules.length} rules`);
const ap = JSON.parse(fs.readFileSync(apFile, "utf8"));
const last = ap.approvals[ap.approvals.length - 1];
check("the newest approval records the text it approved", /^[0-9a-f]{64}$/.test(String(last.rule_text_digest)));
check("and the file's text matches it", ruleTextDigest(doc.rules) === last.rule_text_digest);
check("and it names the approval it replaced", /^[0-9a-f]{64}$/.test(String(last.previous_sha256)));
check("and records whether the change was source-only", typeof last.source_only === "boolean");
check("and a source-only change says so", ap.approvals.some((a) => a.source_only === true));
check("the earlier approvals are still in the record", ap.approvals.length >= 2 && ap.approvals.some((a) => a.sha256 === last.previous_sha256));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cons-"));
fs.copyFileSync(apFile, path.join(dir, "constitution.approvals.json"));
const write = (mut) => { const c = JSON.parse(JSON.stringify(doc)); mut(c); const f = path.join(dir, "constitution.json"); fs.writeFileSync(f, JSON.stringify(c)); return f; };

let refused = false, why = "";
try { loadConstitution(write((c) => { c.rules[0].text = c.rules[0].text + " كلمة"; })); } catch (e) { refused = true; why = e.message; }
check("a changed rule text is refused", refused, why);
check("and the refusal says the text no longer matches the approval", /no longer matches the approval/.test(why));

let allowed = true;
try { loadConstitution(write((c) => { c.rules[0].source = "قرار صاحب القناة (رسالة 123456789)"; })); } catch (e) { allowed = false; }
check("a corrected source field is allowed without a new decision", allowed);

console.log(`\nconstitution_integrity_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
