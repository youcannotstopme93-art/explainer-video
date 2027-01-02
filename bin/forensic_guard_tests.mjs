#!/usr/bin/env node
/* The forensic rule, proved in both directions. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { snapshot, verify, check, evidenceFiles } from "./forensic_snapshot.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const base = fs.mkdtempSync(path.join(os.tmpdir(), "forensic-"));
const out = path.join(base, "out");
fs.mkdirSync(path.join(out, "logs"), { recursive: true });
fs.writeFileSync(path.join(out, "gate_pass1_x.jsonl"), '{"id":"A","result":"PASS"}\n');
fs.writeFileSync(path.join(out, "logs", "b01.ffmpeg.log"), "log\n");
fs.writeFileSync(path.join(out, "chunk.mp4"), "media is not evidence");   // excluded on purpose

const dest = path.join(base, "snap1");
const r = snapshot(out, dest);
t("a snapshot covers every evidence file and not the media", r.count === 2 && evidenceFiles(out).length === 2, `count ${r.count}`);
t("the copy verifies", verify(dest).length === 0, verify(dest).join("; "));
t("the tree matches its own snapshot", check(out, dest).ok, check(out, dest).why.join("; "));

fs.writeFileSync(path.join(out, "gate_pass1_y.jsonl"), '{"id":"B","result":"PASS"}\n');
const afterAdd = check(out, dest);
t("an evidence file added after the copy is caught", !afterAdd.ok && afterAdd.why.some((w) => w.includes("not in any snapshot")), afterAdd.why.join("; "));

fs.unlinkSync(path.join(out, "gate_pass1_y.jsonl"));
fs.unlinkSync(path.join(out, "gate_pass1_x.jsonl"));
const afterDelete = check(out, dest);
t("deleting evidence after the copy is caught", !afterDelete.ok && afterDelete.why.some((w) => w.includes("deleted since")), afterDelete.why.join("; "));

fs.writeFileSync(path.join(out, "gate_pass1_x.jsonl"), '{"id":"A","result":"PASS"}\n');
fs.writeFileSync(path.join(out, "logs", "b01.ffmpeg.log"), "rewritten\n");
const afterEdit = check(out, dest);
t("rewriting an evidence file after the copy is caught", !afterEdit.ok, afterEdit.why.join("; "));

fs.writeFileSync(path.join(dest, "tree", "gate_pass1_x.jsonl"), "forged\n");
t("a tampered copy fails its own verify", verify(dest).length > 0, verify(dest).join("; "));

fs.rmSync(base, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
