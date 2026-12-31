/* build_report — the block report belongs to the run that wrote it.
 *
 * The run seeded report.blocks from the previous build_log and then pushed this
 * run's entries on top, so every build left its blocks behind: the fixture's log
 * grew to 10 entries for one block, all named b01, some declaring 4 s from an
 * older episode and some 40 s from the current one. BLOCK_TIMING_LOG read them
 * all and reported nine blocks "rendered a different length than declared".
 *
 * Carried blocks are for a run that rendered nothing (a gate-only run). They live
 * in their own variable, are deduplicated by block id keeping the newest entry,
 * and are written back only when this run has no blocks of its own.
 */
export function dedupeBlocks(list = []) {
  const rows = Array.isArray(list) ? list.filter((b) => b && typeof b === "object" && b.id) : [];
  const byId = new Map();
  for (const b of rows) byId.set(b.id, b); // the last entry for an id wins
  return [...byId.values()];
}

export function carriedBlocksFrom(prev) {
  if (!prev || !Array.isArray(prev.blocks) || !prev.blocks.length) return [];
  return dedupeBlocks(prev.blocks);
}
