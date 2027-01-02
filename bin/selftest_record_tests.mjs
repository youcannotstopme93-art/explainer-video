#!/usr/bin/env node
/* A selftest record is evidence only when it is sealed and bound to this code. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";
import { seal } from "../engine/evidence_seal.mjs";
import { codeDigest } from "../engine/gate_journal.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "selftest-rec-"));
const film = path.join(dir, "film.mp4");
fs.copyFileSync(path.join(ROOT, "projects/_cleanroom/out/cleanroom.mp4"), film);
const filmSha = (await import("node:crypto")).createHash("sha256").update(fs.readFileSync(film)).digest("hex");
const cases = Array.from({ length: 12 }, (_, i) => ({ rule: `R${i}`, name: "x", expect: i < 6 ? "PASS" : "FAIL" }));
const write = (doc) => fs.writeFileSync(path.join(dir, "gate_selftest.json"), JSON.stringify(doc));
const run = () => CHECKS.check_gate_selftest({ systemDir: ROOT, epDir: dir, outDir: dir, film, rule: {} });

/* a record written by hand: the right film, the right counts, no seal */
write({ at: new Date().toISOString(), film_sha256: filmSha, cases, failed: 0, summary: "12/12" });
let r = await run();
t("a hand-written record fails without a seal", r.result === "FAIL" && /carries no seal/.test(r.detail), String(r.detail).slice(0, 90));

/* sealed, but by other code */
const stale = { at: new Date().toISOString(), film_sha256: filmSha, cases, failed: 0, code_digest: "0".repeat(64) };
stale.__seal = seal(stale, filmSha, ROOT);
write(stale);
r = await run();
t("a record from other code fails", r.result === "FAIL" && /other code/.test(r.detail), String(r.detail).slice(0, 90));

/* sealed and bound to this code: the only shape that passes */
const good = { at: new Date().toISOString(), film_sha256: filmSha, cases, failed: 0, code_digest: codeDigest(ROOT) };
good.__seal = seal(good, filmSha, ROOT);
write(good);
r = await run();
t("a sealed record bound to this code and film passes", r.result === "PASS", String(r.detail).slice(0, 90));

/* an edited line breaks the seal */
write({ ...good, cases: cases.slice(0, 11) });
r = await run();
t("an edited record fails its seal", r.result === "FAIL", String(r.detail).slice(0, 90));

/* the python test files count as tests too */
{ const src = fs.readFileSync(path.join(ROOT, "engine/gate_journal.mjs"), "utf8");
  t("the digest skips test files of every extension", /tests\?\\\.\(mjs\|js\|py\)/.test(src)); }

/* the measurement digest covers the files that change the picture, and nothing else */
{ const { measurementDigest, MEASUREMENT_FILES } = await import("../engine/gate_journal.mjs");
  const before = measurementDigest(ROOT);
  t("the measurement digest names the files that draw the picture", MEASUREMENT_FILES.includes("bin/titlecheck.mjs") && MEASUREMENT_FILES.includes("engine/block.html"), MEASUREMENT_FILES.length + " files");
  t("it does not cover the rules or the tests", !MEASUREMENT_FILES.some((f) => /constitution|tests/.test(f)));
  t("it is stable across calls", before === measurementDigest(ROOT));
}

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
