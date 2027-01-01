#!/usr/bin/env node
/* loud_parse_tests — the reader that reported a silent master must be shown a
 * stream where the trap is present: ffmpeg prints I: -70.0 before it measures
 * anything, and the real figure last. Reading the first match is the defect. */
import { eburIntegrated, eburTruePeak, loudnormJson } from "./loud_parse.mjs";

const cases = [];
const rec = (n, pass, d) => { cases.push({ n, pass, d }); console.log(`${pass ? "PASS" : "FAIL"}  ${n} — ${d}`); };

const stream = `frame:0 pts_time:0.1
lavfi.r128.M=-120.7
lavfi.r128.I=-70.000
frame:1 pts_time:600.0
lavfi.r128.M=-15.1
lavfi.r128.I=-16.000
[Parsed_ebur128_0] Summary:
  Integrated loudness:
    I:         -16.0 LUFS
    Peak:       -2.3 dBFS
`;
rec("integrated takes the measured value, not -70", eburIntegrated(stream) === -16, `read ${eburIntegrated(stream)}`);
rec("true peak reads the summary line", eburTruePeak(stream) === -2.3, `read ${eburTruePeak(stream)}`);

const noSummary = `frame:0 pts_time:0.1
lavfi.r128.I=-70.000
frame:9 pts_time:900.0  TARGET:-23 LUFS    I: -15.9 LUFS    TPK:  -2.8  -2.3 dBFS
`;
rec("frame-only output: last I wins", eburIntegrated(noSummary) === -15.9, `read ${eburIntegrated(noSummary)}`);
rec("frame-only output: TPK fallback", eburTruePeak(noSummary) === -2.3, `read ${eburTruePeak(noSummary)}`);

const lj = loudnormJson(`noise\n{\n "input_i" : "-16.02",\n "input_tp" : "-1.78"\n}\ntail`);
rec("loudnorm json parsed", lj && lj.input_i === "-16.02" && lj.input_tp === "-1.78", JSON.stringify(lj));

console.log(`\n${cases.filter((c) => c.pass).length}/${cases.length} passed`);
process.exit(cases.every((c) => c.pass) ? 0 : 1);
