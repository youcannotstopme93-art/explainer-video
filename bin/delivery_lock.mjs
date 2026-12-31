// node bin/delivery_lock.mjs --lock <file> [--gate <gate_report.json>] | --verify <file>
import fs from "node:fs";
import path from "node:path";
import { lockFile, verifyLock } from "../engine/delivery_lock.js";

const a = process.argv.slice(2);
const val = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : null; };
const lockArg = val("lock"), verifyArg = val("verify");
if (lockArg) {
  const gate = val("gate");
  const meta = gate && fs.existsSync(gate) ? { gate_report: path.resolve(gate), gate_sha256: JSON.parse(fs.readFileSync(gate, "utf8")).film_sha256 || null } : {};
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
