// Shared by the test files: fresh copies of the fixture app and the real CLI.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = join(ROOT, 'skills', 'athenyx', 'scripts', 'athenyx.mjs');
export const FIXTURE = join(ROOT, 'test', 'fixture');
export const FAKE_SECRET = 'sk_live_FIXTUREnotARealKey000000';
const temps = [];
export const cleanUp = () => temps.forEach((dir) => rmSync(dir, { recursive: true, force: true }));
export function tempDir(name = 'athenyx-test-') {
  const dir = mkdtempSync(join(tmpdir(), name));
  temps.push(dir);
  return dir;
}
export const hasGit = spawnSync('git', ['--version']).status === 0;

export function project({ git = true } = {}) {
  const dir = tempDir();
  cpSync(FIXTURE, dir, { recursive: true });
  writeFileSync(join(dir, '.env'), `STRIPE_SECRET_KEY=${FAKE_SECRET}\nDATABASE_URL=postgresql://app:hunter2hunter2@localhost/app\n`);
  if (git && hasGit) {
    gitIn(dir, 'init', '-q');
    gitIn(dir, 'add', '-A');
    gitIn(dir, '-c', 'user.email=t@example.com', '-c', 'user.name=Test', 'commit', '-qm', 'init');
  }
  return dir;
}
export const gitIn = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
export const commitAll = (cwd, msg) => {
  gitIn(cwd, 'add', '-A');
  gitIn(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=Test', 'commit', '-qm', msg);
};

export function cli(cwd, ...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ATHENYX_NO_OPEN: '1' } });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
export const writeFindings = (dir, data) => writeFileSync(join(dir, '.athenyx', 'findings.json'), JSON.stringify(data, null, 2));
export const ledger = (dir) => JSON.parse(readFileSync(join(dir, '.athenyx', 'ledger.json'), 'utf8'));
export const reports = (dir) => (existsSync(join(dir, 'athenyx-reports')) ? readdirSync(join(dir, 'athenyx-reports')).filter((f) => f.endsWith('.html') && f !== 'index.html') : []);

export const opt = (title) => ({ title, description: `${title}.`, pros: ['Good'], cons: ['Cost'], effort: 'SMALL' });
export const SPLIT_QUOTE = 'const each = Number((amount / memberIds.length).toFixed(2));';
export const DELETE_QUOTE = 'await db.expense.delete({ where: { id } });';
export const healthFindings = () => ({
  summary: 'Money is handled as floats and one route skips authorization.',
  answer: null,
  specialists: [
    { persona: 'security', statement: 'Authorization is missing on delete.' },
    { persona: 'data_integrity', statement: 'Floats for money.' },
    { persona: 'reliability', statement: 'Retries are not idempotent.' },
  ],
  findings: [
    { persona: 'security', title: 'Expense delete has no ownership check', evidence: [{ path: 'app/api/expenses/[id]/route.ts', startLine: 29, endLine: 29, quote: DELETE_QUOTE }], observation: 'o', impact: 'i', classification: 'VERIFIED_DEFECT', severity: 'HIGH', confidence: 'HIGH', options: [opt('Check membership'), opt('Scope by user')], recommendation: { optionIndex: 0, rationale: 'r' }, verification: 'v' },
    // Off by two lines on purpose: the Arbiter re-anchors it.
    { persona: 'data_integrity', title: 'Even split loses cents with floating point', evidence: [{ path: 'lib/split.ts', startLine: 7, endLine: 7, quote: SPLIT_QUOTE }], observation: 'o', impact: 'i', classification: 'verified defect', severity: 'medium', confidence: 'high', options: [opt('Integer cents')], recommendation: { optionIndex: 0, rationale: 'r' }, verification: 'v' },
    // Same issue from another lens: merged.
    { persona: 'quality', title: 'Even split loses cents (floating point rounding)', evidence: [{ path: 'lib/split.ts', startLine: 5, endLine: 5, quote: SPLIT_QUOTE }], observation: 'o', impact: 'i', classification: 'POTENTIAL_RISK', severity: 'LOW', confidence: 'MEDIUM', options: [], recommendation: { optionIndex: null, rationale: '' }, verification: '' },
    // Line-number prefix copied from a file reader ("   31\t…"): still accepted.
    { persona: 'reliability', title: 'Payment retry can charge twice', evidence: [{ path: 'lib/payments.ts', startLine: 31, endLine: 31, quote: '    31\t  for (let attempt = 1; attempt <= config.maxPaymentAttempts; attempt++) {' }], observation: 'o', impact: 'i', classification: 'POTENTIAL_RISK', severity: 'HIGH', confidence: 'MEDIUM', options: [opt('Idempotency key')], recommendation: { optionIndex: 0, rationale: 'r' }, verification: 'v' },
    { persona: 'security', title: 'Payments API key in source', evidence: [{ path: 'lib/config.ts', startLine: 8, endLine: 8, quote: 'export const PAYMENTS_API_KEY = "pk_fixture_3f9a8b7c6d5e4f10a1b2";' }], observation: 'o', impact: 'i', classification: 'POTENTIAL_RISK', severity: 'MEDIUM', confidence: 'HIGH', options: [opt('Env var')], recommendation: { optionIndex: 0, rationale: 'r' }, verification: 'v' },
    // Hostile title: must never become markup in the report.
    { persona: 'security', title: 'Danger </script><img src=x onerror=alert(1)>', evidence: [{ path: 'lib/auth.ts', startLine: 11, endLine: 11, quote: 'const session = await db.session.findUnique({' }], observation: '<b>x</b>', impact: 'i', classification: 'DESIGN_CONCERN', severity: 'LOW', confidence: 'LOW', options: [], recommendation: null, verification: '' },
    // Invented file: removed by the Arbiter.
    { persona: 'security', title: 'Hardcoded admin password', evidence: [{ path: 'lib/admin.ts', startLine: 1, endLine: 2, quote: 'const password = "hunter2"' }], observation: 'o', impact: 'i', classification: 'VERIFIED_DEFECT', severity: 'CRITICAL', confidence: 'HIGH', options: [], recommendation: null, verification: '' },
  ],
  limitations: [],
});

export const tests = [];
export const test = (name, fn, { git = false } = {}) => tests.push({ name, fn, git });
