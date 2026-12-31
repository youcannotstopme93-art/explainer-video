/* browser_close_tests — the block stage must not be able to stop the render.
 *
 *   node bin/browser_close_tests.mjs
 *
 * The defect this covers: a full render printed `b01: decoded frames released`
 * and then stopped. The block loop had finished; `await browser.close()` never
 * settled, so concat, master and mix never ran and the build log still pointed at
 * the previous film. A close is housekeeping: it gets a bounded wait, the run
 * continues, and the report says what happened.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeQuietly } from "../engine/browser_close.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");

/* --- a close that never settles does not hold the render ------------------ */
{
  const never = { close: () => new Promise(() => {}) };
  const t0 = Date.now();
  const r = await closeQuietly({ browser: never, timeoutMs: 400, log: () => {} });
  const ms = Date.now() - t0;
  check("a close that never settles returns", ms < 1500, `${ms} ms`);
  check("and the result says it timed out", r.timed_out === true);
  check("and the run is told it continued without the browser", r.closed === false);
}

/* --- a close that throws does not fail the render ------------------------- */
{
  const r = await closeQuietly({ browser: { close: () => { throw new Error("target closed"); } }, timeoutMs: 400 });
  check("a throwing close is reported, not raised", r.errored === true && r.timed_out === false);
}

/* --- a normal close is reported as closed --------------------------------- */
{
  let called = 0;
  const r = await closeQuietly({ browser: { close: async () => { called++; } }, timeoutMs: 2000 });
  check("a normal close runs once", called === 1);
  check("and is reported closed", r.closed === true && r.timed_out === false);
  check("and it does not wait for the timeout", r.ms < 1000, `${r.ms} ms`);
}

/* --- the server side: connections dropped before close -------------------- */
{
  let dropped = 0, closed = 0;
  const server = { closeAllConnections: () => { dropped++; }, close: () => { closed++; } };
  const r = await closeQuietly({ browser: null, server, timeoutMs: 400 });
  check("keep-alive connections are dropped before the server closes", dropped === 1);
  check("and the server is closed", closed === 1 && r.server_closed === true);
}
{
  let threw = false;
  const server = { close: () => { throw new Error("not running"); } };
  try { await closeQuietly({ browser: null, server, timeoutMs: 400 }); } catch { threw = true; }
  check("a server that is not running does not fail the render", threw === false);
}

/* --- the renderer actually uses it --------------------------------------- */
const spec = (src.match(/await import\("([^"]*browser_close\.mjs)"\)/) || [])[1] || "";
check("basira_v2.mjs imports the bounded close", Boolean(spec) && /closeQuietly\s*\(/.test(src), spec || "no import");
check("and the import resolves to a file that exists", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and no longer awaits a bare browser.close() in the block stage",
  !/await browser\.close\(\);\s*server\.close\(\);/.test(src));
check("and records the close in the build report", /report\.browser_close\s*=/.test(src));

console.log(`\nbrowser_close_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
