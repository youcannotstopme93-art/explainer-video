#!/usr/bin/env node
/* merged_registry — one registry, not two truths.
 *
 *   node bin/merged_registry.mjs
 *
 * The reviewer's registry (docs/closure/DEFECT_REGISTRY_REVIEWER_b12ae8d.json: C, CR, RF, D, X)
 * and the phase ledger (docs/CLOSURES.json: P0/P1/P2 items) describe the same
 * work from two sides. Kept apart they contradict each other; merged, every row
 * carries both statuses and says which side is missing.
 *
 * Every row: id · title · source · reviewer_status · closure_status · remaining · run_log.
 *   reviewer_status  the reviewer's own verdict, or NOT IN REVIEWER REGISTRY
 *   closure_status   the owner-environment verdict from the ledger, or NOT IN LEDGER
 *   remaining        what the row still owes
 *   run_log          docs/evidence/<id>/{before,after}.log when they exist
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REG = path.join(ROOT, "docs", "closure", "DEFECT_REGISTRY_REVIEWER_b12ae8d.json");
const LEDGER = path.join(ROOT, "docs", "CLOSURES.json");
const OUT = path.join(ROOT, "docs", "closure", "MERGED_REGISTRY.json");
const EVID = path.join(ROOT, "docs", "evidence");

const ledger = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
const items = ledger.items || [];
const byId = new Map(items.map((i) => [i.id, i]));
const logs = (id) => ["before", "after"].map((w) => `docs/evidence/${id}/${w}.log`).filter((p) => fs.existsSync(path.join(ROOT, p)));

const rows = [];
const seen = new Set();
if (fs.existsSync(REG)) {
  const reg = JSON.parse(fs.readFileSync(REG, "utf8"));
  for (const g of reg.groups || []) {
    for (const it of g.items || []) {
      const led = byId.get(it.id);
      seen.add(it.id);
      rows.push({
        id: it.id, title: it.title || "", source: it.source || g.source || "",
        reviewer_status: it.status || "OPEN",
        closure_status: led ? led.status : "NOT IN LEDGER",
        remaining: led ? (led.next_step || (led.status === "CLOSED" ? "" : led.not_proven_why || "")) : "no closure record",
        run_log: logs(it.id),
      });
    }
    if (!(g.items || []).length) {
      rows.push({ id: `${g.id}-*`, title: `${g.name} — no items recorded`, source: g.source || "",
        reviewer_status: "NO SOURCE", closure_status: "NO SOURCE",
        remaining: "the registry itself records no items for this group; no numbers are invented", run_log: [] });
    }
  }
}
for (const it of items) {
  if (seen.has(it.id)) continue;
  rows.push({
    id: it.id, title: it.title || "", source: `docs/CLOSURES.json (phase ${it.phase || "?"})`,
    reviewer_status: "NOT IN REVIEWER REGISTRY", closure_status: it.status,
    remaining: it.next_step || (it.status === "CLOSED" ? "" : it.not_proven_why || ""),
    run_log: logs(it.id),
  });
}

const count = (pred) => rows.filter(pred).length;
const summary = {
  rows: rows.length,
  reviewer_says_closed: count((r) => r.reviewer_status === "CLOSED"),
  closure_says_closed: count((r) => r.closure_status === "CLOSED"),
  both_closed: count((r) => r.reviewer_status === "CLOSED" && r.closure_status === "CLOSED"),
  closed_one_side_only: rows.filter((r) => (r.reviewer_status === "CLOSED") !== (r.closure_status === "CLOSED"))
    .map((r) => ({ id: r.id, reviewer_status: r.reviewer_status, closure_status: r.closure_status })),
  with_run_logs: count((r) => r.run_log.length === 2),
  no_source: count((r) => r.reviewer_status === "NO SOURCE"),
};
fs.writeFileSync(OUT, JSON.stringify({ note: "One registry: the reviewer's verdict and the owner-environment closure, side by side, with what each row still owes and its run logs.", head: null, summary, rows }, null, 1));
console.log(`merged ${rows.length} row(s) · both closed ${summary.both_closed} · one side only ${summary.closed_one_side_only.length} · with logs ${summary.with_run_logs}`);
