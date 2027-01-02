#!/usr/bin/env node
/* SHOT_LIST_APPROVED: the plan is the channel owner's to approve, and the record has to
 * name him and carry a reference. An agent approving its own plan is not an approval. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const ep = { blocks: [{ id: "b01" }, { id: "b02" }] };
const base = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "shots-")); return d; };
const write = (d, doc) => fs.writeFileSync(path.join(d, "shot_list.json"), JSON.stringify(doc));
const ctx = (d, extra = {}) => ({ systemDir: process.cwd(), epDir: d, outDir: d, ep, rule: {}, ...extra });

{ const d = base();
  const r = await CHECKS.check_shot_list(ctx(d));
  t("no shot list fails", r.result === "FAIL" && /never approved/.test(r.detail), r.detail.slice(0, 80));
}
{ const d = base(); write(d, { approved_at: "2027-01-01T00:00:00Z", approved_by: "claude-agent", approval_ref: "x", shots: [{ block: "b01" }, { block: "b02" }] });
  const r = await CHECKS.check_shot_list(ctx(d));
  t("an agent's own approval fails", r.result === "FAIL" && /agent's own approval/.test(r.detail), r.detail.slice(0, 90));
}
{ const d = base(); write(d, { approved_at: "2027-01-01T00:00:00Z", approved_by: "basira_owner", shots: [{ block: "b01" }, { block: "b02" }] });
  const r = await CHECKS.check_shot_list(ctx(d));
  t("the owner's name with no reference fails", r.result === "FAIL" && /no approval reference/.test(r.detail), r.detail.slice(0, 90));
}
{ const d = base(); write(d, { approved_at: "2027-01-01T00:00:00Z", approved_by: "basira_owner", approval_ref: "msg-77", shots: [{ block: "b01" }] });
  const r = await CHECKS.check_shot_list(ctx(d));
  t("a block with no approved shot fails", r.result === "FAIL" && /no approved shot/.test(r.detail), r.detail.slice(0, 90));
}
{ const d = base(); write(d, { approved_at: "2027-01-01T00:00:00Z", approved_by: "basira_owner", approval_ref: "msg-77", shots: [{ block: "b01" }, { block: "b02" }] });
  const r = await CHECKS.check_shot_list(ctx(d));
  t("the owner's approved list passes", r.result === "PASS", `${r.result} — ${String(r.detail).slice(0, 80)}`);
}
{ const d = path.join(process.cwd(), "projects", "_fixtures", "x");
  const r = await CHECKS.check_shot_list({ systemDir: process.cwd(), epDir: d, outDir: d, ep: { ...ep, fixture: true }, rule: {} });
  t("a marked fixture under projects/_fixtures is exempt by the owner's decision", r.result === "EXEMPT_OWNER_APPROVED", r.result);
}
{ const d = base();
  const r = await CHECKS.check_shot_list({ systemDir: process.cwd(), epDir: d, outDir: d, ep: { ...ep, fixture: true }, rule: {} });
  t("the fixture mark outside projects/_fixtures is refused", r.result === "FAIL" && /outside projects\/_fixtures/.test(r.detail), r.detail.slice(0, 80));
}
process.exit(fails ? 1 : 0);
