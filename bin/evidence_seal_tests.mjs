#!/usr/bin/env node
/* A cached measurement is read only when its seal proves who measured what.
 *
 * Independent audit (2 Jan 2027): blackGaps: [] written into out/gate_ctx_*.json
 * made NO_BLACK_FRAMES pass an entirely black film, and out/film_evidence/*.json
 * was accepted on a matching film hash alone. This proves the seal, in both
 * directions, including the two attacks that were shown.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { seal, sealed, verifySeal } from "../engine/evidence_seal.mjs";
import { codeDigest } from "../engine/gate_journal.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const root = fs.mkdtempSync(path.join(os.tmpdir(), "seal-"));
for (const d of ["bin", "engine", "config"]) fs.mkdirSync(path.join(root, d));
fs.writeFileSync(path.join(root, "bin", "a.mjs"), "export const a = 1;\n");
fs.writeFileSync(path.join(root, "engine", "b.js"), "export const b = 1;\n");

const film = "a".repeat(64);
const good = sealed({ filmFrames: 27714, blackGaps: [] }, film, root);
t("a sealed measurement verifies on its own film", verifySeal(good, film, root) === true);
t("the same measurement on another film does not verify", verifySeal(good, "b".repeat(64), root) === false);

/* attack 1: the audited one — write blackGaps: [] into a cache by hand */
const forgedCache = { filmFrames: 27714, blackGaps: [], __seal: seal({ filmFrames: 27714, blackGaps: [{ start: 0, end: 40, seconds: 40, sudden: true }] }, film, root) };
t("a cache edited after it was sealed is refused", verifySeal(forgedCache, film, root) === false);

/* attack 2: no seal at all, as a hand-written film_evidence file */
const bare = { film_sha256: film, gapsMeasured: true, blackGaps: [] };
t("a cache with no seal is refused", verifySeal(bare, film, root) === false);

/* the code changes under the seal: the old measurement is not this code's */
fs.writeFileSync(path.join(root, "bin", "a.mjs"), "export const a = 2;\n");
t("a measurement sealed by other code is refused", verifySeal(good, film, root) === false);
fs.writeFileSync(path.join(root, "bin", "a.mjs"), "export const a = 1;\n");
t("restoring the code restores the seal", verifySeal(good, film, root) === true);

t("the seal covers the numbers, not only the film", seal({ blackGaps: [] }, film, root) !== seal({ blackGaps: [{ start: 0, end: 1, seconds: 1 }] }, film, root));
t("key order does not change the seal", seal({ a: 1, b: 2 }, film, root) === seal({ b: 2, a: 1 }, film, root));
t("the seal is a stable function of its inputs", seal({ a: 1 }, film, root) === seal({ a: 1 }, film, root));
t("the code digest is part of the seal", codeDigest(root) !== "" && seal({ a: 1 }, film, root).length === 32);

fs.rmSync(root, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
