# Impact review — P0_FIRST_RUN_PROOF, fix commit 4ad5fb2

Measured on the tree of 4ad5fb2^ and of 4ad5fb2 with the same test file
(`bin/gate_first_run_tests.mjs`, sha256 a2274023eaa9518d… in both trees).

## What changed in the code

`bin/basira_v2.mjs` (diff 4ad5fb2^..4ad5fb2): the gate's audit entry now carries
`passMeasurements` — one id per pass, each a sha256 over that pass's own film
digest, frame count and gap count — and pass 2 pushes its own id after it
re-measures the film. Before the fix the entry had no measurement ids at all.

`bin/constitution_v2.mjs`: `check_gate_rerun` gained the rule that a first run
recording fewer than two measurement ids is refused, and the detail string names
the count.

## Which verdicts the parent accepts and the fix refuses

| situation | 4ad5fb2^ | 4ad5fb2 |
|---|---|---|
| first run on a film with no `out/gate_history.json` | **FAIL** — "no out/gate_history.json — this film has no record of an earlier run" | **PASS** when the run records two separate measurements ("the verdict FAIL was reached by both passes of this run, measured separately (a, b; 0 earlier run(s) on disk)") |
| a run that records no measurement ids | PASS (nothing looks at ids) | **FAIL** — "this run records 0 measurement id(s)" |
| one measurement id | PASS | **FAIL** — "this run records 1 measurement id(s)" |
| the same id twice (a, a — or 1 and "1", or "a" and " a ") | FAIL for `a, a`; **PASS for `1`/`"1"` and for whitespace variants** | **FAIL** in all three |

Measured, not argued: before.log shows 7 FAIL and exit 1 on 4ad5fb2^ (the first
two rows of the table), after.log shows every case PASS and exit 0 on 4ad5fb2.
The 1/"1" and whitespace holes were found on 2 Jan 2027 and closed in c633da1;
they are in the same test file and fail on 638d968.

## What it costs the owner

Before the fix every new film failed the gate on its first run, whatever the
film was: the only way to get a first episode through was to hand-write
`out/gate_history.json`, i.e. to fabricate the record the gate reads. That is
the expensive failure — it pushes the owner toward forged evidence to ship a
film, and it hides a real first run behind a fake earlier one.

After the fix a genuine first run passes on its own two measurements, and the
gate refuses a run that cannot show two. The cost is one extra measurement pass
per gate run (pass 2 already re-measured the film; the fix records it), and the
refusal of any run whose passes share a measurement identity — which is the
point of the rule.

No threshold was moved and no approved text changed.
