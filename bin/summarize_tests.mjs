#!/usr/bin/env node
/* The decision function, proved in both directions.
 *
 * Independent audit (2 Jan 2027): "banana" and an empty list counted as PASS, and
 * eight human rules sat at PENDING_REVIEW while the run still exited 0 without the
 * owner ever approving the film.
 */
import { summarize, runGate, EXPECTED_MANDATORY } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const m = (result) => ({ id: "X", type: "mandatory", result });

t("all mandatory PASS is a PASS", summarize([m("PASS")]).decision === "PASS");
t("a FAIL is a FAIL", summarize([m("PASS"), m("FAIL")]).decision === "FAIL");
t("an UNVERIFIED blocks a PASS", summarize([m("PASS"), m("UNVERIFIED")]).decision === "UNVERIFIED");
t("a missing result is a FAIL", summarize([{ id: "X", type: "mandatory" }]).decision === "FAIL");
t("an unknown word is a FAIL, not a PASS", summarize([m("banana")]).decision === "FAIL", summarize([m("banana")]).decision);
t("an empty string is a FAIL", summarize([m("")]).decision === "FAIL");
t("a quality MEASURED does not fail the run", summarize([m("PASS"), { id: "Q", type: "quality", result: "MEASURED" }]).decision === "PASS");
t("a quality FAIL fails the decision", summarize([m("PASS"), { id: "Q", type: "quality", result: "FAIL" }]).decision === "FAIL");
t("a pending human rule blocks the delivery", summarize([m("PASS"), { id: "H", type: "human", result: "PENDING_REVIEW" }]).decision === "UNVERIFIED");
t("an approved human rule does not", summarize([m("PASS"), { id: "H", type: "human", result: "APPROVED" }]).decision === "PASS");
t("the counts name what is pending", summarize([{ id: "H", type: "human", result: "PENDING_REVIEW" }]).counts.human_pending === 1);
t("the counts name the unknown results", summarize([m("banana")]).counts.unknown_result === 1);

/* the gate refuses a constitution that lost a mandatory rule, so the fixture keeps
 * every expected id (with no check: they come back UNVERIFIED) and adds one human
 * rule to observe the approval logic on its own */
const doc = { rules: [...EXPECTED_MANDATORY.map((id) => ({ id, type: "mandatory", title: id })), { id: "HUMAN_FILM_APPROVAL", type: "human", title: "a human rule" }] };
const pick = (r) => r.items.find((i) => i.type === "human");
const sys = process.cwd();
const noApproval = pick(await runGate(doc, { filmSha: "a".repeat(64), systemDir: sys, epDir: "projects/roanoke_v6" }));
t("a human rule with no approval stays pending", noApproval.result === "PENDING_REVIEW", noApproval.detail);
const otherFilm = pick(await runGate(doc, { filmSha: "a".repeat(64), systemDir: sys, epDir: "projects/roanoke_v6", ownerApproval: { film_sha256: "b".repeat(64), approved_at: "2027-01-02" } }));
t("an approval for another film does not count", otherFilm.result === "PENDING_REVIEW", otherFilm.detail);
const thisFilm = pick(await runGate(doc, { filmSha: "a".repeat(64), systemDir: sys, epDir: "projects/roanoke_v6", ownerApproval: { film_sha256: "a".repeat(64), approved_at: "2027-01-02T06:00:00Z" } }));
t("an approval bound to this film is recorded", thisFilm.result === "APPROVED", thisFilm.detail);

process.exit(fails ? 1 : 0);
