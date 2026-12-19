#!/usr/bin/env node
/*
 * The Playwright suite in CHUNKS — `npm run verify:browser:chunks`.
 *
 * ⚠️ **WHY IT EXISTS (measured 2026-11-18, three times):** a vite dev server serving this suite grows to ~1.5 GB and
 * stalls within ~40–90 test page loads, whether it is a long-lived server or a fresh one, and every test after that is a
 * timeout that says nothing about the engine. So each group of spec files runs as its own `playwright test` call, and
 * each call starts — and stops — its own fresh server (`playwright.config.ts`, port `PSSS_TEST_PORT`, default 5176).
 * Groups are whole spec files, ≤ ~35 tests each. Extra arguments are passed to every call (e.g. `--reporter=line`).
 * Exit code: 0 only if every group passed. A summary of each group is printed at the end.
 */
import { spawnSync } from 'node:child_process';

const GROUPS = [
  ['00-', '01-', '02-', '03-'],
  ['04-', '05-'],
  ['06-'],
  ['07-', '08-', '09-'],
  ['10-', '11-', '12-'],
  ['13-'],
  // ⚠️ `14-` was in NO group until 2026-11-30, so the full suite never ran the Phase 48/52/53 browser tests. A new spec
  // file is a new entry here — this list is the suite's only enumeration of its files.
  ['14-', '15-', '16-', '17-', '18-'],
  ['19-'], ['20-'], ['21-'], ['22-'],
];
/*
 * ⚠️ Phase 56 — and the SECOND time a spec file was missing here (`18-program-cache` after `14-`): the runner now refuses
 * to start while any `tests/NN-*.spec.ts` is in no group, so a new file can no longer be skipped silently.
 */
{
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(new URL('../tests/', import.meta.url)).filter((f) => /^\d\d-.*\.spec\.ts$/.test(f));
  const orphans = files.filter((f) => !GROUPS.some((g) => g.some((p) => f.startsWith(p))));
  if (orphans.length > 0) {
    console.error(`[browser-suite] spec file(s) in no group: ${orphans.join(', ')} — add them to GROUPS`);
    process.exit(1);
  }
}
const extra = process.argv.slice(2);
const results = [];
for (const g of GROUPS) {
  console.log(`\n=== browser suite, chunk ${g.join(' ')} (fresh server) ===\n`);
  const r = spawnSync('npx', ['playwright', 'test', ...g, ...extra], { stdio: 'inherit', shell: true });
  results.push({ group: g.join(' '), code: r.status ?? 1 });
}
console.log('\n=== browser suite summary ===');
for (const r of results) console.log(`  ${r.code === 0 ? 'PASS' : 'FAIL'}  ${r.group}`);
process.exit(results.every((r) => r.code === 0) ? 0 : 1);
