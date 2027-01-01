/* coverage_enforcement_tests — a coverage verdict must refuse the run, not just
 * be written into the report. Owner, 2027-01-01: "مجرد تسجيل report.coverage.ok
 * = false مش رفض تنفيذى".
 *
 * This test reads the build's own source and asserts the three places a short
 * block has to stop the run. It is a wiring test, not a render: the functional
 * gate run is a separate, longer check.
 */
import fs from "node:fs";
import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const src = fs.readFileSync(path.join(here, "basira.mjs"), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };

ok("the render path refuses a block its shots cannot fill",
  /if \(only === "all" \|\| only === "render"\) \{\s*\n\s*const cov = assertCovered\(EP, epDir, sel\.map\(\(b\) => b\.id\)\);\s*\n\s*report\.coverage = [^\n]*\n\s*if \(!cov\.ok\) process\.exit\(1\);/.test(src));
ok("the gate path records the verdict", /coverageOk = cov\.ok;/.test(src));
ok("the run fails when coverageOk is false", /if \(!coverageOk\) \{\s*\n\s*log\(`coverage FAIL:/.test(src));
ok("and it sets a non-zero exit code", /coverage FAIL:[\s\S]{0,200}process\.exitCode = 1;/.test(src));
ok("the coverage block is reachable in an all/gate run", /if \(only === "all" \|\| only === "gate"\) \{\s*\n\s*const cov = assertCovered/.test(src));
console.log(`\ncoverage_enforcement_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
