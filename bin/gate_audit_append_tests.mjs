#!/usr/bin/env node
/* A verdict with no audit line is not a verdict. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { appendSealed } from "../engine/evidence_seal.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-"));
const entry = { run_id: "r1", film_sha256: "a".repeat(64), decision: "PASS", items: [] };

const file = path.join(dir, "gate_audit.jsonl");
const line = appendSealed(file, entry, entry.film_sha256, dir);
t("a line is written and carries its seal", fs.existsSync(file) && !!JSON.parse(fs.readFileSync(file, "utf8").trim()).__seal);
t("the seal covers the entry it was written for", line.__seal === JSON.parse(fs.readFileSync(file, "utf8").trim()).__seal);

let threw = null;
try { appendSealed(path.join(dir, "no-such-dir", "gate_audit.jsonl"), entry, entry.film_sha256, dir); } catch (e) { threw = e; }
t("an unwritable audit file throws instead of being skipped", threw != null, threw ? threw.code || threw.message : "no error");

/* the sentence the gate prints when that happens */
const src = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "basira_v2.mjs"), "utf8");
t("the gate turns that failure into a stopping error", /audit line could not be written/.test(src) && /throw new Error\(`gate: the audit line/.test(src));
t("the gate no longer logs the failure and carries on", !/console\.error\("\[gate\] audit append failed/.test(src));

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
