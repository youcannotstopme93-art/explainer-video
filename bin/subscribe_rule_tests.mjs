#!/usr/bin/env node
/**
 * subscribe_rule_tests.mjs — the subscribe-button rule, tested through the
 * gate's own check on both sides of its duration condition.
 *
 * The rule (owner, D14_SUBSCRIBE_BUTTON_RULE): 05:00 on every film; 10:00 from
 * 600s up ("10 minutes or more" includes exactly 600s). A film shorter than ten
 * minutes needs 05:00 only, and a missing 10:00 appearance there is not a
 * failure of any kind. The rule is time-based only: no spoken line is a
 * condition. A declared button that the film does not carry is a FAIL, never
 * UNVERIFIED.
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
const OUT_NO_KEY = path.join(TMP, "out_no_key");      // declared, keyed layer absent
fs.mkdirSync(OUT_NO_KEY, { recursive: true });

const NO_LAYER = "no keyed layer was built";
const NO_600 = "nothing is declared at 600s";
const NO_300 = "nothing is declared at 300s";

const CASES = [
  // --- the schedule itself --------------------------------------------------
  { kind: "pure", name: "240s -> no appearance is placed inside the film", fn: () => requiredSubscribeTimes(240), want: [] },
  { kind: "pure", name: "300s -> 05:00", fn: () => requiredSubscribeTimes(300), want: [300] },
  { kind: "pure", name: "599s -> 05:00 only", fn: () => requiredSubscribeTimes(599), want: [300] },
  { kind: "pure", name: "600s -> 05:00 and 10:00 (exactly ten minutes counts)", fn: () => requiredSubscribeTimes(600), want: [300, 600] },
  { kind: "pure", name: "923.8s -> 05:00 and 10:00", fn: () => requiredSubscribeTimes(923.8), want: [300, 600] },
  { kind: "pure", name: "1200s -> 05:00 and 10:00, never three", fn: () => requiredSubscribeTimes(1200), want: [300, 600] },
  { kind: "pure", name: "600s declaring only 05:00 -> 10:00 missing", fn: () => missingSubscribeTimes(600, [300]), want: [600] },
  { kind: "pure", name: "599s declaring only 05:00 -> nothing missing", fn: () => missingSubscribeTimes(599, [300]), want: [] },

  // --- through the gate's own check, each module ---------------------------
  { name: "a 8.3-minute film with 05:00 only — the 10:00 absence is not the cause of any failure", duration: 500, at: [300], want: "FAIL", detail: NO_LAYER, forbid: NO_600 },
  { name: "a 9.98-minute film with 05:00 only", duration: 599, at: [300], want: "FAIL", detail: NO_LAYER, forbid: NO_600 },
  { name: "a film of exactly 10 minutes with 05:00 only — 10:00 is required", duration: 600, at: [300], want: "FAIL", detail: NO_600 },
  { name: "a film of exactly 10 minutes with both appearances", duration: 600, at: [300, 600], want: "FAIL", detail: NO_LAYER, forbid: NO_600 },
  { name: "exactly 10 minutes, 10:00 declared 1s off — inside tolerance", duration: 600, at: [300, 601], want: "FAIL", detail: NO_LAYER, forbid: NO_600 },
  { name: "exactly 10 minutes, 10:00 declared 2s off — outside tolerance", duration: 600, at: [300, 602], want: "FAIL", detail: NO_600 },
  { name: "the 15.4-minute film with 05:00 only", duration: 923.8, at: [300], want: "FAIL", detail: NO_600 },
  { name: "the 15.4-minute film with both appearances — declared and not on the film is a FAIL", duration: 923.8, at: [300, 600], want: "FAIL", detail: NO_LAYER },
  { name: "the 15.4-minute film with 10:00 only", duration: 923.8, at: [600], want: "FAIL", detail: NO_300 },
  { name: "a 4-minute film — the rule places nothing inside it, and it is not passed either", duration: 240, at: [], want: "UNVERIFIED", detail: "shorter than 05:00" },
  { name: "an episode that declares no subscribe asset at all", duration: 923.8, at: null, want: "FAIL", detail: "declares no subscribe asset" },
];

let bad = 0, total = 0;
const say = (ok, label, got) => { total++; if (!ok) bad++; console.log(`${ok ? "ok  " : "BAD "} ${label.padEnd(92)} ${got}`); };

for (const c of CASES) {
  if (c.kind === "pure") {
    const got = JSON.stringify(c.fn());
    say(got === JSON.stringify(c.want), `subscribe_rule  ${c.name}`, got);
    continue;
  }
  for (const [label, mod] of MODULES) {
    const subscribe = c.at === null ? null : { file: "public/btn.mp4", at: c.at };
    const out = await mod.CHECKS["check_subscribe"]({
      rule: { id: "SUBSCRIBE_BUTTON" }, epDir: EP, film: null, duration: c.duration, outDir: OUT_NO_KEY, ep: { subscribe },
    });
    const detail = String(out.detail);
    const ok = out.result === c.want && detail.includes(c.detail) && (!c.forbid || !detail.includes(c.forbid));
    say(ok, `${label.padEnd(18)} ${c.name}`, `${out.result} · ${detail.slice(0, 88)}`);
  }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${total - bad}/${total} cases pass · subscribe rule · ${CASES.length} schedules × ${MODULES.length} gate modules`);
process.exit(bad ? 1 : 0);
