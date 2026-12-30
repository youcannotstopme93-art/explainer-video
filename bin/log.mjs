#!/usr/bin/env node
// Append one run-log entry (JSONL). Used by every build step so the record is
// written as work happens, not reconstructed at the end.
import { appendFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const i = a.indexOf('='); return i < 0 ? [a.replace(/^--/, ''), true] : [a.slice(2, i), a.slice(i + 1)];
}));
const sha = p => { try { return createHash('sha256').update(readFileSync(p)).digest('hex'); } catch { return null; } };
const entry = {
  ts: new Date().toISOString(),
  step: args.step ?? 'unspecified',
  command: args.command ?? null,
  inputs: (args.inputs ?? '').split(',').filter(Boolean).map(p => ({ path: p, sha256: sha(p), bytes: existsSync(p) ? statSync(p).size : null })),
  outputs: (args.outputs ?? '').split(',').filter(Boolean).map(p => ({ path: p, sha256: sha(p), bytes: existsSync(p) ? statSync(p).size : null })),
  result: args.result ?? null,
  note: args.note ?? null,
  versions: { node: process.version },
};
appendFileSync('out/runlog.jsonl', JSON.stringify(entry) + '\n');
console.log('logged', entry.step);
