#!/usr/bin/env node
/* closure_record_tests — the owner's closure protocol, enforced by a build check.
 *
 * Owner, 2 Jan 2027: an item is CLOSED only with root cause, fix, positive test,
 * negative test, adversarial test, the exit code before and after, the SHA-256 of
 * the fixed artefact and a review of what else the fix touched. An item with a
 * missing element, an empty value, or exit_before equal to exit_after (the test
 * never caught anything) is not closed, and the build does not pass on it.
 *
 * docs/CLOSURES.json is the ledger. This check reads it and refuses:
 *   · a CLOSED item missing any of the seven elements, or carrying an empty one;
 *   · a CLOSED item whose exit_before equals its exit_after;
 *   · a CLOSED item whose sha256 is not a sha256;
 *   · a duplicate id;
 *   · an unknown status;
 *   · a CLOSED_CODE_ONLY item that does not say why it is not proven.
 * Items that are honestly OPEN pass: an open item is not a lie.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LEDGER = path.join(ROOT, "docs", "CLOSURES.json");
const STATUSES = ["CLOSED", "CLOSED_CODE_ONLY", "OPEN", "REOPENED"];
const CLOSED_FIELDS = ["root_cause", "fix_commit", "positive_test", "negative_test", "adversarial_test", "impact_review"];

export function closureProblems(doc) {
  const out = [];
  const items = (doc && doc.items) || [];
  if (!Array.isArray(items) || !items.length) { out.push({ id: "-", why: "the ledger has no items" }); return out; }
  const seen = new Set();
  for (const it of items) {
    const id = it && it.id;
    if (!id || !String(id).trim()) { out.push({ id: "-", why: "an item has no id" }); continue; }
    if (seen.has(id)) out.push({ id, why: "duplicate id" });
    seen.add(id);
    if (!STATUSES.includes(it.status)) { out.push({ id, why: `unknown status "${it.status}"` }); continue; }
    if (it.status === "REOPENED") {
      /* a closure that was withdrawn must say what it got wrong: a premise that
       * was false is a finding, and a reopened item is never a closed one */
      if (!it.reopen_reason || !String(it.reopen_reason).trim()) out.push({ id, why: "REOPENED with no reason" });
      continue;
    }
    if (it.status === "OPEN") {
      if (!it.next_step || !String(it.next_step).trim()) out.push({ id, why: "an OPEN item must say its next step" });
      continue;
    }
    if (it.status === "CLOSED_CODE_ONLY") {
      if (!it.root_cause || !String(it.root_cause).trim()) out.push({ id, why: "CLOSED_CODE_ONLY with no root cause" });
      if (!it.not_proven_why || !String(it.not_proven_why).trim()) out.push({ id, why: "CLOSED_CODE_ONLY must say why it is not proven" });
      continue;
    }
    /* CLOSED: every element, and a proof that the test could fail */
    for (const f of CLOSED_FIELDS) {
      if (!it[f] || !String(it[f]).trim()) out.push({ id, why: `CLOSED with no ${f}` });
    }
    if (!/^[0-9a-f]{7,40}$/.test(String(it.fix_commit || ""))) out.push({ id, why: `fix_commit is not a commit id: "${it.fix_commit}"` });
    if (!/^[0-9a-f]{64}$/.test(String(it.sha256 || ""))) out.push({ id, why: `sha256 is not a sha256: "${it.sha256}"` });
    /* a digest that is not tied to a commit drifts: it must name the commit it
     * was taken at, and it is checked there, not at HEAD */
    const sc = it.sha_at_commit;
    if (!sc || !/^[0-9a-f]{7,40}$/.test(String(sc.commit || "")) || !sc.file) {
      out.push({ id, why: "no sha_at_commit {commit, file, sha256}" });
    } else {
      const r = spawnSync("git", ["show", `${sc.commit}:${sc.file}`], { cwd: ROOT, maxBuffer: 1 << 28 });
      const want = r.status === 0 ? crypto.createHash("sha256").update(r.stdout).digest("hex") : null;
      if (!want) out.push({ id, why: `${sc.file} is not in commit ${sc.commit}` });
      else if (want !== sc.sha256) out.push({ id, why: `sha_at_commit does not match ${sc.file} at ${sc.commit}` });
    }
    if (!Number.isInteger(it.exit_before) || !Number.isInteger(it.exit_after)) {
      out.push({ id, why: "exit_before and exit_after must both be integers" });
    } else if (it.exit_before === it.exit_after) {
      out.push({ id, why: `exit_before equals exit_after (${it.exit_before}): the test never caught the defect` });
    }
  }
  return out;
}

const isMain = process.argv[1] && process.argv[1].endsWith("closure_record_tests.mjs");
if (isMain) {
  let pass = 0, fail = 0;
  const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };

  const doc = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
  const shipped = closureProblems(doc);
  ok("every item in the ledger is closed with all seven elements or says why it is not", shipped.length === 0,
    shipped.map((p) => `${p.id}: ${p.why}`).join(" · "));
  ok("the ledger carries items", (doc.items || []).length > 0, String((doc.items || []).length));

  const good = {
    items: [{
      id: "X", status: "CLOSED", root_cause: "r", fix_commit: "8537aab",
      positive_test: "p", negative_test: "n", adversarial_test: "a",
      exit_before: 1, exit_after: 0, sha256: "a".repeat(64), impact_review: "i",
      sha_at_commit: { commit: spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim(), file: "bin/produce.mjs",
        sha256: crypto.createHash("sha256").update(spawnSync("git", ["show", "HEAD:bin/produce.mjs"], { cwd: ROOT, maxBuffer: 1 << 28 }).stdout).digest("hex") },
    }],
  };
  ok("a complete record passes", closureProblems(good).length === 0, JSON.stringify(closureProblems(good)));

  /* negative: the exact defect the owner named — a proof that proves nothing */
  const sameExit = JSON.parse(JSON.stringify(good));
  sameExit.items[0].exit_after = 1;
  ok("a record whose exit_before equals exit_after is refused", closureProblems(sameExit).length === 1,
    JSON.stringify(closureProblems(sameExit)));

  /* negative: a missing element */
  const missing = JSON.parse(JSON.stringify(good));
  delete missing.items[0].adversarial_test;
  ok("a CLOSED record with no adversarial test is refused", closureProblems(missing).length === 1,
    JSON.stringify(closureProblems(missing)));

  /* adversarial: an empty string where a proof should be */
  const empty = JSON.parse(JSON.stringify(good));
  empty.items[0].negative_test = "   ";
  ok("an empty value is refused", closureProblems(empty).length === 1, JSON.stringify(closureProblems(empty)));

  /* adversarial: a forged digest, a forged commit, a duplicate id, a fake status */
  const noPin = JSON.parse(JSON.stringify(good));
  delete noPin.items[0].sha_at_commit;
  ok("a record with no sha_at_commit is refused", closureProblems(noPin).length === 1, JSON.stringify(closureProblems(noPin)));
  const wrongPin = JSON.parse(JSON.stringify(good));
  wrongPin.items[0].sha_at_commit.sha256 = "b".repeat(64);
  ok("a sha_at_commit that does not match its commit is refused", closureProblems(wrongPin).length === 1, JSON.stringify(closureProblems(wrongPin)));
  const forged = JSON.parse(JSON.stringify(good));
  forged.items[0].sha256 = "not-a-digest";
  ok("a forged sha256 is refused", closureProblems(forged).length === 1, JSON.stringify(closureProblems(forged)));
  const forgedCommit = JSON.parse(JSON.stringify(good));
  forgedCommit.items[0].fix_commit = "soon";
  ok("a fix_commit that is not a commit id is refused", closureProblems(forgedCommit).length === 1);
  const dup = JSON.parse(JSON.stringify(good));
  dup.items.push(JSON.parse(JSON.stringify(good.items[0])));
  ok("a duplicate id is refused", closureProblems(dup).length === 1);
  const fake = JSON.parse(JSON.stringify(good));
  fake.items[0].status = "PROBABLY FINE";
  ok("an unknown status is refused", closureProblems(fake).length === 1);
  ok("a reopened item with a reason passes", closureProblems({ items: [{ id: "R", status: "REOPENED", reopen_reason: "the premise was false" }] }).length === 0);
  ok("a reopened item with no reason is refused", closureProblems({ items: [{ id: "R", status: "REOPENED" }] }).length === 1);

  /* a code-only closure that does not say why it is not proven is not a closure */
  const vague = { items: [{ id: "Y", status: "CLOSED_CODE_ONLY", root_cause: "r" }] };
  ok("CLOSED_CODE_ONLY without a reason is refused", closureProblems(vague).length === 1);
  ok("an OPEN item with a next step passes",
    closureProblems({ items: [{ id: "Z", status: "OPEN", next_step: "measure it" }] }).length === 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
