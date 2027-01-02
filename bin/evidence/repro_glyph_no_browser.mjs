#!/usr/bin/env node
/* Reproduction: the gate must measure the titles without a browser.
 *
 *   node bin/evidence/repro_glyph_no_browser.mjs
 *
 * Points config.json at a playwright that is not on the machine, runs the gate on
 * projects/second_test, and exits 1 when the gate dies with "Cannot find module
 * 'playwright-core'" — the defect — and 0 when it returns a verdict measured on
 * the film alone. config.json is restored either way.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const cfgPath = path.join(ROOT, "config.json");
const original = fs.readFileSync(cfgPath, "utf8");
try {
  const cfg = JSON.parse(original);
  cfg.playwrightPath = "/nonexistent/playwright";
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 1));
  const r = spawnSync("node", [path.join(ROOT, "bin", "basira.mjs"), "projects/second_test", "--only=gate"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, timeout: 110000 });
  const out = `${r.stdout || ""}${r.stderr || ""}`;
  const died = /Cannot find module 'playwright-core'/.test(out) && !/measured on the film alone|film_only|carry ink on the film/.test(out);
  const filmOnly = /measured on the film alone|carry ink on the film/.test(out);
  console.log(`gate exit ${r.status}`);
  console.log(`died on the missing module: ${died}`);
  console.log(`measured the titles on the film: ${filmOnly}`);
  const line = out.split("\n").filter((l) => /no browser|titles on film|glyph check failed/.test(l)).slice(0, 3).join("\n");
  console.log(line);
  process.exit(died ? 1 : 0);
} finally {
  fs.writeFileSync(cfgPath, original);
}
