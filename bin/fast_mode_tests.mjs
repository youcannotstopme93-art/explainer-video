#!/usr/bin/env node
/* A fast run never produces a delivery PASS.
 *
 * Independent audit (2 Jan 2027): a fast run measured half the blocks and could
 * still exit 0 with a PASS that a delivery step would accept.
 */
import { downgradeFast } from "../engine/gate_mode.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

t("a full run's PASS stays a PASS", downgradeFast("PASS", false) === "PASS");
t("a fast run's PASS becomes UNVERIFIED", downgradeFast("PASS", true) === "UNVERIFIED", downgradeFast("PASS", true));
t("a fast run's FAIL stays a FAIL", downgradeFast("FAIL", true) === "FAIL");
t("a fast run's UNVERIFIED stays UNVERIFIED", downgradeFast("UNVERIFIED", true) === "UNVERIFIED");
t("a full run's FAIL stays a FAIL", downgradeFast("FAIL", false) === "FAIL");

process.exit(fails ? 1 : 0);
