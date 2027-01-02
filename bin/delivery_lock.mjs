// node bin/delivery_lock.mjs --lock <file> [--gate <gate_report.json>] | --verify <file>
import fs from "node:fs";
import path from "node:path";
import { lockFile, verifyLock, sha256 } from "../engine/delivery_lock.js";

const a = process.argv.slice(2);
const val = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : null; };
const lockArg = val("lock"), verifyArg = val("verify");
if (lockArg) {
  /* A lock says "these exact bytes passed every gate". Without a gate report that
   * says PASS on this exact file, the lock would say something nobody proved: the
   * independent audit (2 Jan 2027) locked a film that was black from end to end.
   * No report, a report for another film, or a report that did not pass — refused. */
  const gate = val("gate");
  const refuse = (why) => { console.log(`REFUSED ${path.basename(lockArg)} — ${why}`); process.exit(1); };
  if (!fs.existsSync(lockArg)) refuse("no such file");
  if (!gate) refuse("no --gate report: a lock is only for a film that passed the gate");
  if (!fs.existsSync(gate)) refuse(`the gate report ${gate} is not on disk`);
  let rep;
  try { rep = JSON.parse(fs.readFileSync(gate, "utf8")); } catch { refuse("the gate report is not readable JSON"); }
  const filmSha = sha256(lockArg);
  if (String(rep.decision || "").toUpperCase() !== "PASS") refuse(`the gate did not pass this film (decision ${rep.decision || "none"})`);
  if (!rep.film_sha256) refuse("the gate report names no film hash");
  if (rep.film_sha256 !== filmSha) refuse(`the gate report is about film ${String(rep.film_sha256).slice(0, 12)}, this file is ${filmSha.slice(0, 12)}`);
  const meta = { gate_report: path.resolve(gate), gate_sha256: rep.film_sha256, gate_decision: rep.decision };
  const l = lockFile(lockArg, meta);
  console.log(`LOCKED ${path.basename(lockArg)} ${l.sha256} ${l.bytes} bytes → ${path.basename(lockArg)}.lock.json`);
  process.exit(0);
}
if (verifyArg) {
  const r = verifyLock(verifyArg);
  console.log(`${r.ok ? "OK" : "REFUSED"} ${r.ok ? r.detail : r.reason}`);
  process.exit(r.ok ? 0 : 1);
}
console.error("usage: --lock <file> [--gate <report>] | --verify <file>");
process.exit(2);
