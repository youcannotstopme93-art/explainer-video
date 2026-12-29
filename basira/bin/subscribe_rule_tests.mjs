#!/usr/bin/env node
/**
 * subscribe_rule_tests.mjs — the subscribe-button rule, tested on both sides of
 * its duration condition, through the gate's own check and not a copy of it.
 *
 * The rule: 05:00 on every film, 10:00 from 600s up ("10 minutes or more"
 * includes exactly 600s). A film shorter than ten minutes needs 05:00 only, and
 * a missing 600s appearance there is not a failure of any kind.
 *
 * Every case runs against BOTH gate modules (constitution.mjs and
 * constitution_v2.mjs), because the button checker reads one and the gate reads
 * the other, and a rule that lives in two places drifts.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import * as V1 from "./constitution.mjs";
import * as V2 from "./constitution_v2.mjs";
import { requiredSubscribeTimes, missingSubscribeTimes } from "./subscribe_rule.mjs";

const MODULES = [["constitution.mjs", V1], ["constitution_v2.mjs", V2]];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "subrule-"));
const EP = path.join(TMP, "ep");
fs.mkdirSync(path.join(EP, "public"), { recursive: true });
fs.writeFileSync(path.join(EP, "public", "btn.mp4"), "approved button bytes");
const OUT_NO_KEY = path.join(TMP, "out_no_key");
fs.mkdirSync(OUT_NO_KEY, { recursive: true });

const KEYED = "keyed subscribe layer was not built";
const CASES = [
  // --- the pure schedule ---------------------------------------------------
  { kind: "pure", name: "240s -> no appearance is placed inside the film", fn: () => requiredSubscribeTimes(240), want: [] },
  { kind: "pure", name: "300s -> 05:00", fn: () => requiredSubscribeTimes(300), want: [300] },
  { kind: "pure", name: "599s -> 05:00 only", fn: () => requiredSubscribeTimes(599), want: [300] },
  { kind: "pure", name: "600s -> 05:00 and 10:00 (exactly ten minutes counts)", fn: () => requiredSubscribeTimes(600), want: [300, 600] },
  { kind: "pure", name: "923.8s -> 05:00 and 10:00", fn: () => requiredSubscribeTimes(923.8), want: [300, 600] },
  { kind: "pure", name: "1200s -> 05:00 and 10:00, never three", fn: () => requiredSubscribeTimes(1200), want: [300, 600] },
  { kind: "pure", name: "600s declaring only 05:00 -> 10:00 missing", fn: () => missingSubscribeTimes(600, [300]), want: [600] },
  { kind: "pure", name: "599s declaring only 05:00 -> nothing missing", fn: () => missingSubscribeTimes(599, [300]), want: [] },

  // --- the check itself, through each gate module --------------------------
  { name: "a 8.3-minute film with 05:00 only — absence of 10:00 is not a failure", duration: 500, at: [300], want: "UNVERIFIED", detail: KEYED },
  { name: "a 8.3-minute film with both times declared", duration: 500, at: [300, 600], want: "UNVERIFIED", detail: KEYED },
  { name: "a 9.98-minute film with 05:00 only", duration: 599, at: [300], want: "UNVERIFIED", detail: KEYED },
  { name: "a film of exactly 10 minutes with 05:00 only — the 10:00 appearance is required", duration: 600, at: [300], want: "FAIL", detail: "nothing is declared at 600s" },
  { name: "a film of exactly 10 minutes with both appearances", duration: 600, at: [300, 600], want: "UNVERIFIED", detail: KEYED },
  { name: "a film of exactly 10 minutes with 10:00 declared 1s off — inside tolerance", duration: 600, at: [300, 601], want: "UNVERIFIED", detail: KEYED },
  { name: "a film of exactly 10 minutes with 10:00 declared 2s off — outside tolerance", duration: 600, at: [300, 602], want: "FAIL", detail: "nothing is declared at 600s" },
  { name: "the 15.4-minute film with 05:00 only", duration: 923.8, at: [300], want: "FAIL", detail: "nothing is declared at 600s" },
  { name: "the 15.4-minute film with both appearances", duration: 923.8, at: [300, 600], want: "UNVERIFIED", detail: KEYED },
  { name: "the 15.4-minute film with 10:00 only", duration: 923.8, at: [600], want: "FAIL", detail: "nothing is declared at 300s" },
  { name: "a 4-minute film — the rule places nothing inside it, and it is not passed either", duration: 240, at: [], want: "UNVERIFIED", detail: "shorter than 05:00" },
];

let bad = 0, total = 0;
const say = (ok, label, got) => { total++; if (!ok) bad++; console.log(`${ok ? "ok  " : "BAD "} ${label.padEnd(96)} ${got}`); };

for (const c of CASES) {
  if (c.kind === "pure") {
    const got = JSON.stringify(c.fn());
    say(got === JSON.stringify(c.want), `subscribe_rule  ${c.name}`, got);
    continue;
  }
  for (const [label, mod] of MODULES) {
    const ctx = {
      rule: { id: "SUBSCRIBE_BUTTON" }, epDir: EP, film: null, duration: c.duration, outDir: OUT_NO_KEY,
      ep: { subscribe: { file: "public/btn.mp4", at: c.at } },
    };
    const out = await mod.CHECKS["check_subscribe"](ctx);
    const ok = out.result === c.want && String(out.detail).includes(c.detail);
    say(ok, `${label.padEnd(18)} ${c.name}`, `${out.result} · ${out.detail.slice(0, 90)}`);
  }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${total - bad}/${total} cases pass · subscribe rule · ${CASES.length} schedules × ${MODULES.length} gate modules`);
process.exit(bad ? 1 : 0);
