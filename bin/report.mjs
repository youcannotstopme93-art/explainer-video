// The gate report's own integrity check. Kept in its own module so the build,
// the gate and the regression test all run the same code.
import { summarize } from "./constitution.mjs";

// A gate report whose summary disagrees with its own table is not a report.
// Every run re-derives the counts from the items and refuses to ship a
// mismatch: it is a FAIL of the run, not a note for a reviewer to find.
export function verifyReport(g) {
  const items = g.items || [];
  const tally = (t, r) => items.filter((i) => i.type === t && i.result === r).length;
  const want = {
    mandatory: items.filter((i) => i.type === "mandatory").length,
    mandatory_pass: tally("mandatory", "PASS"),
    mandatory_fail: tally("mandatory", "FAIL"),
    mandatory_unverified: tally("mandatory", "UNVERIFIED"),
    mandatory_exempt: tally("mandatory", "EXEMPT_OWNER_APPROVED"),
    quality: items.filter((i) => i.type === "quality").length,
    human: items.filter((i) => i.type === "human").length,
  };
  const bad = Object.keys(want).filter((k) => (g.counts || {})[k] !== want[k]);
  const decisionNow = summarize(items).decision;
  if (decisionNow !== g.decision) bad.push(`decision: summary ${g.decision} ≠ items ${decisionNow}`);
  const line = `counts ${want.mandatory_pass}P/${want.mandatory_fail}F/${want.mandatory_unverified}U/${want.mandatory_exempt}E of ${want.mandatory} mandatory · quality ${want.quality} · human ${want.human}`;
  return bad.length
    ? { result: "FAIL", detail: `${line} — report disagrees with its items: ${bad.join(", ")}` }
    : { result: "PASS", detail: line };
}

