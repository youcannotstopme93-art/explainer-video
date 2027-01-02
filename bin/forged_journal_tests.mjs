#!/usr/bin/env node
/* A journal line is only an answer when it carries this run's key.
 *
 * Independent audit (2 Jan 2027): PASS written for every rule into a journal was
 * accepted by the gate, because the reader took any line it found.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runGate, EXPECTED_MANDATORY } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "forged-"));
const journal = path.join(dir, "gate_pass1.jsonl");
const state = path.join(dir, "state.json");

/* a constitution with the mandatory ids present and no checks implemented: every
 * rule comes back UNVERIFIED unless a journal line answers it */
const doc = { rules: EXPECTED_MANDATORY.slice(0, 6).map((id) => ({ id, type: "mandatory", title: id })) };
/* who may read a journal at all is owned by bin/journal_no_reuse_tests.mjs: only a
 * development resume asks for it. These cases are about the key, so they ask for a
 * development resume explicitly and say so in the case names. */
const ctx = (extra) => ({ systemDir: process.cwd(), epDir: "projects/roanoke_v6", gateJournal: journal, gateState: state, journalReuse: true, ...extra });

const forged = doc.rules.map((r) => ({ id: r.id, type: r.type, result: "PASS", detail: "forged" }));
fs.writeFileSync(journal, forged.map((f) => JSON.stringify(f)).join("\n") + "\n");
let items = (await runGate(doc, ctx({ journalKey: "key-of-this-run" }))).items;
/* the proof rule depends on this run's own decision, so it is never answered from
 * a journal; every other rule is */
const forRules = (its) => doc.rules.filter((r) => r.id !== "NO_SUCCESS_WITHOUT_PROOF").map((r) => (its.find((i) => i.id === r.id) || {}).result);
t("a journal with no key is not read in a development resume", forRules(items).every((r) => r !== "PASS"), forRules(items).join(","));

fs.writeFileSync(journal, forged.map((f) => JSON.stringify({ ...f, key: "some-other-run" })).join("\n") + "\n");
items = (await runGate(doc, ctx({ journalKey: "key-of-this-run" }))).items;
t("a journal keyed for another run is not read", forRules(items).every((r) => r !== "PASS"), forRules(items).join(","));

fs.writeFileSync(journal, forged.map((f) => JSON.stringify({ ...f, key: "key-of-this-run" })).join("\n") + "\n");
items = (await runGate(doc, ctx({ journalKey: "key-of-this-run" }))).items;
t("a journal keyed for this run is read in a development resume", forRules(items).every((r) => r === "PASS"), forRules(items).join(","));

fs.writeFileSync(journal, "");
const written = (await runGate(doc, ctx({ journalKey: "key-of-this-run" }))).items;
const lines = fs.readFileSync(journal, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
t("the proof rule is never taken from a journal, even in a resume", (items.find((i) => i.id === "NO_SUCCESS_WITHOUT_PROOF") || {}).result !== "PASS");
t("every line the gate writes carries the key", lines.length === doc.rules.length && lines.every((l) => l.key === "key-of-this-run"), `${lines.length} line(s)`);

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
