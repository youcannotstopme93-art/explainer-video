/* delivery_lock_tests — what is delivered must be the exact bytes that passed, and
 * the gate must leave a record that can be checked.
 *
 *   node bin/delivery_lock_tests.mjs
 *
 * Owner decision 2026-12-31: one byte changed after a check means the file is
 * refused and re-checked from the start, never delivered; and every gate that lets
 * something through leaves an entry naming the file, its sha, the command, the exit
 * code and who allowed it.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { lockFile, verifyLock } from "../engine/delivery_lock.js";
import { CHECKS } from "../bin/constitution_v2.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-lock-"));
const out = path.join(dir, "out"); fs.mkdirSync(out);
const film = path.join(out, "episode.mp4");
fs.writeFileSync(film, Buffer.alloc(4096, 7));

/* --- the lock ------------------------------------------------------------ */
const l = lockFile(film, { gate_report: "out/gate_report.json" });
check("the lock records the file's own sha", /^[0-9a-f]{64}$/.test(l.sha256));
check("and it is written beside the file", fs.existsSync(`${film}.lock.json`));
let r = verifyLock(film);
check("an untouched file verifies", r.ok === true, r.reason);

/* one byte changed after it passed */
const buf = fs.readFileSync(film); buf[100] ^= 0xff; fs.writeFileSync(film, buf);
r = verifyLock(film);
check("one flipped byte is refused", r.ok === false && /changed after it passed/.test(r.reason), r.reason);
check("the refusal names both hashes", r.locked && r.found && r.locked !== r.found);

/* a missing lock is a refusal, not a pass */
fs.rmSync(`${film}.lock.json`);
r = verifyLock(film);
check("no lock is refused", r.ok === false && /no delivery lock/.test(r.reason), r.reason);

/* --- the gate checks ----------------------------------------------------- */
const ctx = { film, outDir: out, ep: { fileName: "episode.mp4" } };
lockFile(film);
let c = await CHECKS.check_delivery_hash_lock(ctx);
check("the rule passes on the locked file", c.result === "PASS", c.detail);
const buf2 = fs.readFileSync(film); buf2[10] ^= 0x01; fs.writeFileSync(film, buf2);
c = await CHECKS.check_delivery_hash_lock(ctx);
check("the rule fails once the file moves", c.result === "FAIL", c.detail);

/* --- the audit log ------------------------------------------------------- */
c = await CHECKS.check_gate_audit_log(ctx);
check("no audit log is a failure", c.result === "FAIL" && /gate_audit/.test(c.detail), c.detail);

const { sha256 } = await import("../engine/delivery_lock.js");
const audit = path.join(out, "gate_audit.jsonl");
fs.writeFileSync(audit, JSON.stringify({ film, film_sha256: sha256(film), command: "node bin/basira_v2.mjs x", exit_code: 1, result: "FAIL" }) + "\n");
c = await CHECKS.check_gate_audit_log(ctx);
check("an entry missing who allowed it is refused", c.result === "FAIL" && /allowed_by/.test(c.detail), c.detail);

fs.writeFileSync(audit, JSON.stringify({ film, film_sha256: sha256(film), command: "node bin/basira_v2.mjs x", exit_code: 0, result: "PASS", allowed_by: "every mandatory rule PASS" }) + "\n");
c = await CHECKS.check_gate_audit_log(ctx);
check("a complete entry bound to this film passes", c.result === "PASS", c.detail);

fs.writeFileSync(audit, JSON.stringify({ film: "/other.mp4", film_sha256: "f".repeat(64), command: "node bin/basira_v2.mjs y", exit_code: 0, result: "PASS", allowed_by: "x" }) + "\n");
c = await CHECKS.check_gate_audit_log(ctx);
check("an entry for another film is refused", c.result === "FAIL" && /not the film being judged/.test(c.detail), c.detail);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
