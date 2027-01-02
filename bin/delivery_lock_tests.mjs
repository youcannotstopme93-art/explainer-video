#!/usr/bin/env node
/* A lock is a claim that these bytes passed the gate, and it is only allowed when
 * a gate report says so about this exact file.
 *
 * Independent audit (2 Jan 2027): delivery_lock.mjs --lock locked any file, a
 * film that was black from end to end included.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lock-"));
const film = path.join(dir, "film.mp4");
fs.writeFileSync(film, "these are the bytes that would ship");
const sha = crypto.createHash("sha256").update(fs.readFileSync(film)).digest("hex");
const run = (...args) => spawnSync("node", ["bin/delivery_lock.mjs", ...args], { encoding: "utf8" });
const locked = () => fs.existsSync(`${film}.lock.json`);

let r = run("--lock", film);
t("a lock with no gate report is refused", r.status !== 0 && !locked(), r.stdout.trim());

fs.writeFileSync(path.join(dir, "fail.json"), JSON.stringify({ decision: "FAIL", film_sha256: sha }));
r = run("--lock", film, "--gate", path.join(dir, "fail.json"));
t("a lock on a film the gate failed is refused", r.status !== 0 && !locked(), r.stdout.trim());

fs.writeFileSync(path.join(dir, "other.json"), JSON.stringify({ decision: "PASS", film_sha256: "0".repeat(64) }));
r = run("--lock", film, "--gate", path.join(dir, "other.json"));
t("a lock with a report about another film is refused", r.status !== 0 && !locked(), r.stdout.trim());

fs.writeFileSync(path.join(dir, "pass.json"), JSON.stringify({ decision: "PASS", film_sha256: sha }));
r = run("--lock", film, "--gate", path.join(dir, "pass.json"));
t("a lock on a passed film is written", r.status === 0 && locked(), r.stdout.trim());

r = run("--verify", film);
t("the lock verifies on untouched bytes", r.status === 0, r.stdout.trim());

fs.writeFileSync(film, "one byte changed after the gate");
r = run("--verify", film);
t("a changed film is refused by its own lock", r.status !== 0, r.stdout.trim());

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
