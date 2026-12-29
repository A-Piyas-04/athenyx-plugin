#!/usr/bin/env node
// Athenyx tests. Zero dependencies: `node test/run.mjs [part of a test name]` (Node >= 18).
// They run the real CLI against fresh copies of a small Next.js + Prisma fixture with seeded problems.
// The tests are independent, so a few processes share them out: most of the time is spent starting Node.
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { cleanUp, hasGit, tests } from './helpers.mjs';
import './core.mjs';
import './hardening.mjs';

const only = process.argv[2] ?? '';
const chosen = tests.filter((t) => t.name.toLowerCase().includes(only.toLowerCase()));
const shard = process.env.ATHENYX_TEST_SHARD;

if (shard === undefined) {
  const workers = Math.max(1, Math.min(4, Math.ceil(cpus().length / 2), chosen.length));
  const codes = await Promise.all(
    Array.from({ length: workers }, (_, i) => new Promise((done) => {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), only], { env: { ...process.env, ATHENYX_TEST_SHARD: `${i}/${workers}` }, stdio: 'inherit' });
      child.on('close', done);
    })),
  );
  const ok = chosen.length > 0 && codes.every((c) => c === 0);
  console.log(ok ? `\nall ${chosen.length} passed` : chosen.length ? '\nsome tests failed' : `no test matches "${only}"`);
  process.exitCode = ok ? 0 : 1;
} else {
  const [index, count] = shard.split('/').map(Number);
  for (const t of chosen.filter((_, i) => i % count === index)) {
    if (t.git && !hasGit) {
      console.log(`- ${t.name} (skipped: git not installed)`);
      continue;
    }
    try {
      await t.fn();
      console.log(`✓ ${t.name}`);
    } catch (error) {
      process.exitCode = 1;
      console.log(`✗ ${t.name}\n  ${String(error?.stack ?? error).split('\n').slice(0, 8).join('\n  ')}`);
    }
  }
  cleanUp();
}
