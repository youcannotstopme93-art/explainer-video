#!/usr/bin/env node
/* The title height is measured against the plate, not against absolute brightness.
 * A bright plate inflates an absolute-brightness measurement (the parent measured
 * 160 px for a 60 px title beside a 120 px counter), so a report that carries such
 * a measurement must not be read as a title height at all. This test drives the
 * real check with both kinds of measurement: if the filter is removed, the
 * absolute rows come back as a valid height and this test fails. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS, loadConstitution } from "./constitution_v2.mjs";

const SYSTEM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "VISIBLE_GLYPH_HEIGHT");
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d).slice(0, 300)}`); } };
const run = (titles) => CHECKS[rule.check]({
  systemDir: SYSTEM, epDir: process.cwd(), outDir: path.join(process.cwd(), "out"), rule,
  renderReport: { in_film: { titles } },
});
const row = (px, measure) => ({ ink_height_px: px, ink_measure: measure });

const absoluteOnly = await run([row(160, "absolute"), row(160, "absolute"), row(160, "absolute")]);
ok("a report measured by absolute brightness is not a title height", absoluteOnly.result !== "MEASURED", absoluteOnly);

const plate = await run([row(104, "plate_delta"), row(104, "plate_delta"), row(104, "plate_delta")]);
ok("the same film measured against the plate is a title height", plate.result === "MEASURED", plate);
ok("and the plate measurement is the one that is printed", /median visible glyph height 104px/.test(plate.detail), plate.detail);

const mixed = await run([row(104, "plate_delta"), row(160, "absolute"), row(160, "absolute")]);
ok("the inflated absolute rows do not enter the median", /median visible glyph height 104px/.test(mixed.detail) && mixed.result === "MEASURED", mixed);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
