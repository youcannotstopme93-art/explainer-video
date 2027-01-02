#!/usr/bin/env node
/* gate_wiring_tests — a perfect tool nobody calls proves nothing.
 *
 * Each external tool the gate relies on is replaced, one at a time, by a stub
 * that fails, and the gate is run against the same fixture. The gate must not
 * report a clean delivery: the item that depends on that tool must stop being
 * PASS and the gate must exit non-zero. The real tool is restored afterwards.
 *
 *   node bin/gate_wiring_tests.mjs
 *
 * Exit 0 when every injected failure changes the gate's verdict, 1 otherwise.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
/* the fixture is built here, not borrowed from a previous run on someone's machine:
 * an absolute path into /tmp is a test that only passes where it was written
 * (independent review, 2 Jan 2027) */
const FIXTURE = path.join(ROOT, "projects", "_cleanroom");
const FILM = path.join(FIXTURE, "out", "cleanroom.mp4");
const results = [];
const rec = (n, pass, d) => { results.push({ n, pass, d }); console.log(`${pass ? "PASS" : "FAIL"}  ${n} — ${d}`); };

if (!fs.existsSync(FIXTURE) || !fs.existsSync(FILM)) {
  console.error(`the cleanroom fixture or its film is missing (${FIXTURE}) — run node bin/basira.mjs projects/_cleanroom --only=render first`);
  process.exit(2);
}

const tools = [
  { file: "mix_gate.mjs", item: 5 },
  { file: "check_button_only.mjs", item: 6 },
  { file: "frame_ink_boxes.mjs", item: 8 },
];

for (const t of tools) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wire-"));
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  fs.copyFileSync(path.join(ROOT, "bin/delivery_checks.mjs"), path.join(bin, "delivery_checks.mjs"));
  // a stub that fails the way a broken tool fails: non-zero exit, no output
  fs.writeFileSync(path.join(bin, t.file), "process.exit(1);\n");
  const r = spawnSync("node", [path.join(bin, "delivery_checks.mjs"), FIXTURE, `--film=${FILM}`, "--json"], { encoding: "utf8", timeout: 120000 });
  let item = null;
  try { item = JSON.parse(r.stdout).items.find((i) => i.n === t.item); } catch {}
  const notPass = item && item.result !== "PASS";
  rec(`${t.file} failing changes item ${t.item}`, r.status !== 0 && notPass,
    `exit ${r.status} · item ${t.item} ${item ? item.result : "missing"} · ${item ? item.detail.slice(0, 60) : ""}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
