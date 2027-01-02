#!/usr/bin/env node
/* Two of the nine items from the independent review of the clean-room project:
 * RULE_PARITY (a check with no rule) and SPEC_SCOPE (a decision with no scope, and
 * decisions made for another episode being failed instead of skipped).
 */
import fs from "node:fs";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = process.cwd();

const parity = await CHECKS.check_rule_parity({ systemDir: root });
t("every check has a rule and every rule a check", parity.result === "PASS", String(parity.detail).slice(0, 120));
t("the orphan check is gone from the gate", !/check_fixed_assets_persisted/.test(fs.readFileSync(path.join(root, "bin", "constitution_v2.mjs"), "utf8")) || !/"fixed_assets_persisted"/.test(fs.readFileSync(path.join(root, "config", "constitution.json"), "utf8")));

const dec = JSON.parse(fs.readFileSync(path.join(root, "docs", "DECISIONS_LOCKED.json"), "utf8")).decisions || [];
const d15 = dec.find((d) => d.id === "D15_TITLE_GOLD_ONLY");
t("D15 carries a scope", Array.isArray(d15.scope) && d15.scope.length > 0, JSON.stringify(d15.scope));
t("D15 carries an approval date and a source", Boolean(d15.approved_at) && Boolean(d15.source), `${d15.approved_at} / ${d15.source}`);
t("no decision is left without a scope", dec.every((d) => Array.isArray(d.scope) && d.scope.length), dec.filter((d) => !Array.isArray(d.scope) || !d.scope.length).map((d) => d.id).join(", "));

/* a project the Roanoke-scoped decisions do not cover is not failed for that */
const clean = await CHECKS.check_spec_scope({ systemDir: root, ep: { id: "cleanroom" }, epDir: path.join(root, "projects", "_cleanroom") });
t("another episode is not failed by decisions scoped elsewhere", clean.result === "PASS", String(clean.detail).slice(0, 140));
const roan = await CHECKS.check_spec_scope({ systemDir: root, ep: { id: "roanoke_v6" }, epDir: path.join(root, "projects", "roanoke_v6") });
t("the episode the decisions were made for still passes", roan.result === "PASS", String(roan.detail).slice(0, 140));

process.exit(fails ? 1 : 0);
