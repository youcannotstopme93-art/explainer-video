// Regression test for the gate report: a summary that disagrees with the items
// is a FAIL, not something a reviewer has to notice.
//   node bin/selftest.mjs <projectDir>   (defaults to projects/_fixtures/roanoke_sample)
import fs from "node:fs";
import path from "node:path";
import { verifyReport } from "./report.mjs";

// The sample project ships without a film, so its gate log only exists after
// someone runs the build there. When it has no log, the real episode's log is
// the same shape and tests the same thing; only when neither exists is this a
// failure — and then it fails as a check, not as a usage error.
const candidates = [process.argv[2], "projects/_fixtures/roanoke_sample", "/tmp/roanoke_final"].filter(Boolean);
const dir = candidates.find((d) => fs.existsSync(path.join(d, "out", "build_log.json")));
if (!dir) {
  console.log(`BAD  no build_log.json in any of: ${candidates.join(", ")} — run the gate on an episode first`);
  console.log("SELFTEST FAILED: 0/0 — nothing was tested");
  process.exit(1);
}
const file = path.join(dir, "out", "build_log.json");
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
