#!/usr/bin/env node
/* chunk_black — a chunk that encoded is not a chunk with a picture in it.
 *
 * The v6 render shipped a film where every block was black after its tenth
 * second: the plate was decoded once at its own length and the block needed
 * three times that, so two thirds of every block was empty canvas. The chunk
 * guard compared a chunk with its plate at three instants and passed, because
 * the plate it compared against was the same missing picture.
 *
 * This check asks ffmpeg's blackdetect, on the chunk itself, for the seconds of
 * black it contains. A block with more than half a second of black fails: an
 * intentional black frame is a beat, not a third of a block.
 *
 *   node bin/chunk_black.mjs <chunksDir> [--max-black=0.5] [--json]
 *
 * Exit 1 when any block is over the limit, 0 when the set is clean, 2 on a bad
 * invocation. Every failing block prints the measured seconds and the chunk.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const dir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const MAX_BLACK = parseFloat(opt("max-black", "0.5"));
const JSON_OUT = args.includes("--json");

if (!fs.existsSync(dir)) { console.error(`no chunks dir: ${dir}`); process.exit(2); }

/* blackdetect writes its findings to stderr as lines like
 * [blackdetect @ 0x...] black_start:20 black_end:30 black_duration:10 */
function blackSeconds(file) {
  return new Promise((res) => {
    const pr = spawn("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf",
      `blackdetect=d=${Math.max(0.05, MAX_BLACK / 5)}:pic_th=0.98:pix_th=0.10`, "-an", "-f", "null", "-"]);
    let o = "";
    pr.stderr.on("data", (d) => (o += d));
    pr.stdout.on("data", (d) => (o += d));
    pr.on("error", () => res(null));
    pr.on("close", () => {
      const spans = [...o.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)/g)]
        .map((m) => Math.max(0, parseFloat(m[2]) - parseFloat(m[1])));
      res({ seconds: spans.reduce((n, x) => n + x, 0), spans: spans.length });
    });
  });
}

const files = fs.readdirSync(dir).filter((f) => /^b\d+_\d+\.mp4$/.test(f)).sort();
if (!files.length) { console.error(`no chunks in ${dir}`); process.exit(2); }

const perBlock = new Map();
for (const f of files) {
  const block = f.split("_")[0];
  const got = await blackSeconds(path.join(dir, f));
  if (!got) { console.error(`could not read ${f}`); process.exit(2); }
  const cur = perBlock.get(block) || { black: 0, chunks: 0, worst: null, worstBlack: 0 };
  cur.black += got.seconds;
  cur.chunks += 1;
  if (got.seconds > cur.worstBlack) { cur.worstBlack = got.seconds; cur.worst = f; }
  perBlock.set(block, cur);
}

const rows = [...perBlock.entries()].map(([block, v]) => ({
  block, chunks: v.chunks, black_seconds: +v.black.toFixed(2),
  worst_chunk: v.worst, worst_black_seconds: +v.worstBlack.toFixed(2),
  pass: v.black <= MAX_BLACK,
}));
const failed = rows.filter((r) => !r.pass);

if (JSON_OUT) {
  console.log(JSON.stringify({ dir, max_black: MAX_BLACK, blocks: rows.length, failed: failed.length, rows }, null, 1));
} else {
  for (const r of rows) {
    if (!r.pass) console.log(`FAIL ${r.block}: ${r.black_seconds}s of black over ${r.chunks} chunk(s) — worst ${r.worst_chunk} at ${r.worst_black_seconds}s (limit ${MAX_BLACK}s)`);
  }
  console.log(`${rows.length} block(s), ${files.length} chunk(s), ${failed.length} over ${MAX_BLACK}s of black`);
}
process.exit(failed.length ? 1 : 0);
