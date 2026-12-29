// Regression test for the gate report: a summary that disagrees with the items
// is a FAIL, not something a reviewer has to notice.
//   node bin/selftest.mjs <projectDir>   (defaults to projects/roanoke_sample)
import fs from "node:fs";
import path from "node:path";
import { verifyReport } from "./report.mjs";

const dir = process.argv[2] || "projects/roanoke_sample";
const file = path.join(dir, "out", "build_log.json");
if (!fs.existsSync(file)) { console.error(`no ${file} — run the build or the gate first`); process.exit(2); }
const real = JSON.parse(fs.readFileSync(file, "utf8")).gate;
const clone = () => JSON.parse(JSON.stringify(real));

const cases = [];
const add = (name, mutate, want) => { const g = clone(); mutate(g); cases.push({ name, want, got: verifyReport(g) }); };

add("the real report", () => {}, "PASS");
add("one count off by one", (g) => { g.counts.mandatory_pass += 1; }, "FAIL");
add("a count missing entirely", (g) => { delete g.counts.mandatory_unverified; }, "FAIL");
add("summary hides a FAIL", (g) => { g.counts.mandatory_fail = 0; g.counts.mandatory_pass += 1; }, "FAIL");
add("decision says PASS, items say FAIL", (g) => { g.decision = "PASS"; }, "FAIL");
add("an item removed from the table", (g) => { g.items = g.items.filter((i) => i.id !== g.items[0].id); }, "FAIL");

let bad = 0;
for (const c of cases) {
  const ok = c.got.result === c.want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.name}: want ${c.want}, got ${c.got.result} — ${c.got.detail.slice(0, 90)}`);
}
console.log(bad ? `SELFTEST FAILED: ${bad}/${cases.length}` : `SELFTEST PASS: ${cases.length}/${cases.length}`);
process.exitCode = bad ? 1 : 0;
