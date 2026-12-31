/* encode_audio_tests — the film's audio is encoded at the master's bitrate.
 *
 *   node bin/encode_audio_tests.mjs
 *
 * The defect: the film encode hardcoded 256k, the file measured 261 kbps, and
 * MASTER_AUDIO_320K failed on an otherwise complete film.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { filmAudioBitrateK, filmAudioArgs, MASTER_AUDIO_FLOOR_K } from "../engine/encode_audio.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));
/* --- the mix encoder is asked for the bits the master floor needs ---------- */
{
  const mixSrc = fs.readFileSync(path.join(here, "mix.mjs"), "utf8");
  check("the mix is encoded once at the delivery rate", /const MIX_AUDIO_K = 512;/.test(mixSrc));
  check("with the flags that stop the encoder discarding bits", /-aac_coder", "twoloop"/.test(mixSrc) && /-aac_pns", "0"/.test(mixSrc) && /-aac_ms", "0"/.test(mixSrc) && /-cutoff", "20000"/.test(mixSrc));
}

const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");

check("the default is 320k", filmAudioBitrateK({}) === 320);
check("the floor sits where the gate measures", MASTER_AUDIO_FLOOR_K === 310);
check("an episode may raise it", filmAudioBitrateK({ audioBitrateK: 384 }) === 384);
check("a request below the floor is refused, not honoured", filmAudioBitrateK({ audioBitrateK: 128 }) === 320);
check("a non-numeric request falls back to 320", filmAudioBitrateK({ audioBitrateK: "high" }) === 320);
check("the old 256k default is not what the floor would allow", 256 < MASTER_AUDIO_FLOOR_K);


/* --- the film does not encode the mix a second time ----------------------- */
check("an AAC mix is copied, not re-encoded", JSON.stringify(filmAudioArgs({ codec: "aac", bitrateK: 320 })) === '["-c:a","copy"]');
check("a WAV mix is encoded at the resolved bitrate", JSON.stringify(filmAudioArgs({ codec: "pcm_s16le", bitrateK: 320 })) === '["-c:a","aac","-b:a","320k"]');
check("an unknown codec is encoded at 320, never copied blind", JSON.stringify(filmAudioArgs({})) === '["-c:a","aac","-b:a","320k"]');
check("a below-floor bitrate is raised to 320", JSON.stringify(filmAudioArgs({ codec: "wav", bitrateK: 128 })) === '["-c:a","aac","-b:a","320k"]');
check("the film encode asks the helper instead of naming a codec", /filmAudioArgs\(\{ codec: aCodec/.test(src));

const spec = (src.match(/import \{[^}]*\} from "(\.\.\/engine\/encode_audio\.mjs)"/) || [])[1] || "";
check("basira_v2.mjs imports the bitrate setting", Boolean(spec), spec || "no import");
check("and the import resolves", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and the film encode no longer hardcodes 256k", !/"-b:a", "256k"/.test(src));
check("and it encodes at the resolved bitrate", /filmAudioBitrateK\(EP\)/.test(src));

console.log(`\nencode_audio_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
