/* browser_close — a render must never hang because the browser will not close.
 *
 * The block loop ends with `browser.close()`. When that promise never settles the
 * whole run stops after the last block: no concat, no master, no mix, and the
 * build_log still names the film from a previous run. A close is housekeeping, so
 * it gets a bounded wait and the render carries on without it.
 */
export async function closeQuietly({ browser, server, timeoutMs = 15000, log = () => {} } = {}) {
  const out = { closed: false, timed_out: false, errored: false, server_closed: false, killed: false, ms: 0 };
  const t0 = Date.now();
  if (server) {
    // a live keep-alive socket keeps server.close() from ever finishing; drop the
    // connections first, then close, and never wait on either
    try { if (typeof server.closeAllConnections === "function") server.closeAllConnections(); } catch {}
    try { server.close(); out.server_closed = true; } catch {}
  }
  if (!browser) { out.ms = Date.now() - t0; return out; }
  let timer = null;
  const guard = new Promise((resolve) => {
    timer = setTimeout(() => resolve("timeout"), Math.max(1, Number(timeoutMs) || 15000));
  });
  const closing = Promise.resolve().then(() => browser.close()).then(() => "closed", () => "errored");
  const winner = await Promise.race([closing, guard]);
  if (timer) clearTimeout(timer);
  out.ms = Date.now() - t0;
  if (winner === "closed") { out.closed = true; return out; }
  if (winner === "errored") { out.errored = true; return out; }
  out.timed_out = true;
  try {
    const proc = typeof browser.process === "function" ? browser.process() : null;
    if (proc && typeof proc.kill === "function") { proc.kill("SIGKILL"); out.killed = true; }
  } catch {}
  log(`browser.close() did not settle within ${timeoutMs} ms — the render continues without it`);
  return out;
}
