#!/usr/bin/env node
/* Delivery never takes a verdict from a journal, even a perfectly forged one.
 *
 * Independent review (2 Jan 2027): the key is a digest of readable inputs, not a
 * secret. The reviewer computed it with the public inputsDigest() and wrote PASS
 * for every rule, and the gate took them all. So the delivery path must not read a
 * journal at all: the verdict is produced by measurement in this run.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runGate, EXPECTED_MANDATORY } from "./constitution_v2.mjs";
import { inputsDigest } from "../engine/gate_journal.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "noreuse-"));
const journal = path.join(dir, "gate_pass1.jsonl");
const state = path.join(dir, "state.json");
const doc = { rules: EXPECTED_MANDATORY.slice(0, 6).map((id) => ({ id, type: "mandatory", title: id })) };
const parts = { film: "a".repeat(64), ep: "e", cons: "c", settings: "s", code: "k", mode: "full" };
const key = inputsDigest(parts);   // the key the reviewer computed from public inputs
const forged = doc.rules.map((r) => ({ id: r.id, type: r.type, result: "PASS", detail: "forged with the right key", key }));
fs.writeFileSync(journal, forged.map((f) => JSON.stringify(f)).join("\n") + "\n");

const base = { systemDir: process.cwd(), epDir: "projects/roanoke_v6", gateJournal: journal, gateState: state, journalKey: key, filmSha: parts.film };
const forRules = (its) => doc.rules.filter((r) => r.id !== "NO_SUCCESS_WITHOUT_PROOF").map((r) => (its.find((i) => i.id === r.id) || {}).result);

let items = (await runGate(doc, base)).items;
t("a forged journal with the correct key is not read in a delivery run", forRules(items).every((r) => r !== "PASS"), forRules(items).join(","));

items = (await runGate(doc, { ...base, journalReuse: false })).items;
t("journalReuse: false is also a delivery run", forRules(items).every((r) => r !== "PASS"), forRules(items).join(","));

/* the two runs above appended their own (non-PASS) lines to the same file, so the
 * forged lines are rewritten first: this case is about reading, not about order */
fs.writeFileSync(journal, forged.map((f) => JSON.stringify(f)).join("\n") + "\n");
items = (await runGate(doc, { ...base, journalReuse: true })).items;
t("only an explicit dev resume reads the journal", forRules(items).every((r) => r === "PASS"), forRules(items).join(","));

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
