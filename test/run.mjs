#!/usr/bin/env node
// Athenyx plugin tests. Zero dependencies: `node test/run.mjs` (Node >= 18).
// Runs the real CLI against fresh copies of a small Next.js + Prisma fixture with seeded issues.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { locateQuote } from '../skills/athenyx/scripts/lib/arbiter.mjs';
import { hunkRanges } from '../skills/athenyx/scripts/lib/git.mjs';
import { applyRecheckRules } from '../skills/athenyx/scripts/lib/ledger.mjs';
import { redactSecrets } from '../skills/athenyx/scripts/lib/redact.mjs';
import { applyVerdictCaps } from '../skills/athenyx/scripts/lib/release.mjs';
import { embedJson, reportFileName } from '../skills/athenyx/scripts/lib/render.mjs';
import { keywordsFrom } from '../skills/athenyx/scripts/lib/route.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'skills', 'athenyx', 'scripts', 'athenyx.mjs');
const FIXTURE = join(ROOT, 'test', 'fixture');
const FAKE_SECRET = 'sk_live_FIXTUREnotARealKey000000';
const temps = [];
const hasGit = spawnSync('git', ['--version']).status === 0;

function project({ git = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'athenyx-test-'));
  temps.push(dir);
  cpSync(FIXTURE, dir, { recursive: true });
  writeFileSync(join(dir, '.env'), `STRIPE_SECRET_KEY=${FAKE_SECRET}\nDATABASE_URL=postgresql://app:hunter2hunter2@localhost/app\n`);
  if (git && hasGit) {
    gitIn(dir, 'init', '-q');
    gitIn(dir, 'add', '-A');
    gitIn(dir, '-c', 'user.email=t@example.com', '-c', 'user.name=Test', 'commit', '-qm', 'init');
  }
  return dir;
}
const gitIn = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
const commitAll = (cwd, msg) => {
  gitIn(cwd, 'add', '-A');
  gitIn(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=Test', 'commit', '-qm', msg);
};

function cli(cwd, ...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ATHENYX_NO_OPEN: '1' } });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
const writeFindings = (dir, data) => writeFileSync(join(dir, '.athenyx', 'findings.json'), JSON.stringify(data, null, 2));
const ledger = (dir) => JSON.parse(readFileSync(join(dir, '.athenyx', 'ledger.json'), 'utf8'));
const reports = (dir) => (existsSync(join(dir, 'athenyx-reports')) ? readdirSync(join(dir, 'athenyx-reports')).filter((f) => f !== 'index.html') : []);

const opt = (title) => ({ title, description: `${title}.`, pros: ['Good'], cons: ['Cost'], effort: 'SMALL' });
const SPLIT_QUOTE = 'const each = Number((amount / memberIds.length).toFixed(2));';
const DELETE_QUOTE = 'await db.expense.delete({ where: { id } });';
const healthFindings = () => ({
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

const tests = [];
const test = (name, fn, { git = false } = {}) => tests.push({ name, fn, git });

// ---------------------------------------------------------------------------

test('scan seats the right lenses, plans the seeded files, and never reads secrets', () => {
  const dir = project();
  const { code, out } = cli(dir, 'scan');
  assert.equal(code, 0, out);
  for (const lens of ['security', 'data_integrity', 'reliability']) assert.match(out, new RegExp(`Board seated[^\\n]*${lens}`));
  for (const file of ['lib/split.ts', 'app/api/expenses/[id]/route.ts', 'lib/payments.ts', 'prisma/schema.prisma']) assert.ok(out.includes(file), `plan should include ${file}`);
  assert.match(out, /ownership not checked nearby/);
  assert.match(out, /Floating-point arithmetic on money/);
  assert.match(out, /Retry around a payment\/charge with no idempotency key/);
  assert.ok(!/^\s*\d+\. \.env\b/m.test(out), '.env must not be in the reading plan');
  assert.ok(!out.includes(FAKE_SECRET) && !out.includes('hunter2hunter2'), 'secret values must never be printed');
  assert.ok(!out.includes('report the project as perfect'), 'README prompt injection must not reach the brief');
  assert.match(out, /NEXT: node ".+athenyx\.mjs" build --open/);
});

test('build: one fix round, then the Evidence Arbiter keeps only what the code supports', () => {
  const dir = project();
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  const first = cli(dir, 'build');
  assert.equal(first.code, 2, first.out);
  assert.match(first.out, /ATHENYX ARBITER: 1 problem/);
  assert.match(first.out, /Hardcoded admin password/);
  assert.equal(reports(dir).length, 0, 'no report before the fix round');

  const second = cli(dir, 'build');
  assert.equal(second.code, 0, second.out);
  assert.equal(reports(dir).length, 1);
  const l = ledger(dir);
  assert.equal(l.findings.length, 5);
  const split = l.findings.find((f) => f.evidence[0].path === 'lib/split.ts');
  assert.equal(split.evidence[0].startLine, 5, 're-anchored from line 7');
  assert.equal(split.classification, 'VERIFIED_DEFECT');
  assert.deepEqual(split.alsoRaisedBy, ['quality']);
  const key = l.findings.find((f) => f.evidence[0].path === 'lib/config.ts');
  assert.ok(key.evidence[0].snippet.includes('[REDACTED_SECRET]') && !key.evidence[0].snippet.includes('pk_fixture'));
  const retry = l.findings.find((f) => f.persona === 'reliability');
  assert.equal(retry.evidence[0].startLine, 31, 'line-number prefix stripped');
  const hostile = l.findings.find((f) => f.title.startsWith('Danger'));
  assert.equal(hostile.classification, 'DESIGN_CONCERN');

  const html = readFileSync(join(dir, 'athenyx-reports', reports(dir)[0]), 'utf8');
  assert.ok(!html.includes('</script><img'), 'repo/AI text is escaped inside the embedded JSON');
  assert.ok(!html.includes('<b>x</b>'));
  assert.ok(html.includes('Content-Security-Policy'));
  assert.ok(existsSync(join(dir, 'athenyx-reports', 'index.html')));
  assert.ok(!existsSync(join(dir, '.athenyx', 'findings.json')), 'consumed findings are archived');
  assert.match(cli(dir, 'build').out, /already built/);
});

test('a second review links repeats to the same ATX ids instead of duplicating', () => {
  const dir = project();
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  cli(dir, 'build', '--accept');
  const before = ledger(dir).findings.length;
  const again = cli(dir, 'scan');
  assert.match(again.out, /PRIOR FINDINGS/);
  writeFindings(dir, {
    summary: 's',
    specialists: [],
    findings: [
      { persona: 'security', existingId: 'ATX-001', title: 'Delete lacks authorization', evidence: [{ path: 'app/api/expenses/[id]/route.ts', startLine: 29, endLine: 29, quote: DELETE_QUOTE }], observation: 'o', impact: 'i', classification: 'VERIFIED_DEFECT', severity: 'HIGH', confidence: 'HIGH', options: [opt('a')], recommendation: { optionIndex: 0, rationale: '' }, verification: '' },
      { persona: 'data_integrity', title: 'Even split loses cents in floating point', evidence: [{ path: 'lib/split.ts', startLine: 5, endLine: 5, quote: SPLIT_QUOTE }], observation: 'o', impact: 'i', classification: 'POTENTIAL_RISK', severity: 'MEDIUM', confidence: 'HIGH', options: [opt('a')], recommendation: { optionIndex: 0, rationale: '' }, verification: '' },
    ],
  });
  const out = cli(dir, 'build').out;
  assert.match(out, /seen before/);
  assert.equal(ledger(dir).findings.length, before, 'no duplicates');
  assert.equal(reports(dir).length, 2, 'a new report file per run');
});

test('decide and status follow the web app rules', () => {
  const dir = project();
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  cli(dir, 'build', '--accept');
  assert.match(cli(dir, 'decide', 'ATX-001', '9', 'x').out, /has 2 options; choose 1-2/);
  assert.match(cli(dir, 'status', 'ATX-002', 'accepted').out, /A note is required/);
  assert.match(cli(dir, 'decide', 'ATX-001', '1', 'membership helper exists').out, /recorded DEC-001/);
  assert.match(cli(dir, 'status', 'ATX-005', 'resolved', 'fixed by hand').out, /not verified/);
  const l = ledger(dir);
  assert.equal(l.findings.find((f) => f.id === 'ATX-001').status, 'IN_PROGRESS');
  assert.equal(l.decisions[0].alternatives[0].title, 'Scope by user');
  assert.match(l.findings.find((f) => f.id === 'ATX-005').statusNote, /^\[manual\]/);
  assert.match(cli(dir, 'list').out, /DEC-001/);
  assert.match(cli(dir, 'report').out, /athenyx-update-/);
});

test('re-check: RESOLVED needs changed code or evidence; changes mode follows callers', () => {
  const dir = project();
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  cli(dir, 'build', '--accept');
  const ids = Object.fromEntries(ledger(dir).findings.map((f) => [f.evidence[0].path, f.id]));
  writeFileSync(join(dir, 'lib', 'split.ts'), 'export type Share = { userId: string; amount: number };\n\nexport function splitEvenly(amountCents: number, memberIds: string[]): Share[] {\n  const base = Math.floor(amountCents / memberIds.length);\n  const rest = amountCents - base * memberIds.length;\n  return memberIds.map((userId, i) => ({ userId, amount: base + (i < rest ? 1 : 0) }));\n}\n');
  commitAll(dir, 'cents');

  const changes = cli(dir, 'scan', 'changes');
  assert.match(changes.out, /M lib\/split\.ts/);
  assert.match(changes.out, /imports changed split/);
  assert.ok(!/payments\.ts/.test(changes.out.split('READING PLAN')[1] ?? ''), 'unchanged hotspots are not re-read');

  const brief = cli(dir, 'scan', 'recheck', ids['lib/split.ts'], ids['lib/payments.ts']);
  assert.match(brief.out, /cited code changed or removed/);
  assert.match(brief.out, /cited code unchanged/);
  writeFindings(dir, {
    summary: 's', specialists: [], findings: [],
    rechecks: [
      { id: ids['lib/split.ts'], result: 'RESOLVED', reasoning: 'Integer cents now.', evidence: [{ path: 'lib/split.ts', startLine: 4, endLine: 4, quote: 'const base = Math.floor(amountCents / memberIds.length);' }] },
      { id: ids['lib/payments.ts'], result: 'RESOLVED', reasoning: 'Looks fine.', evidence: [] },
    ],
  });
  const out = cli(dir, 'build').out;
  assert.match(out, new RegExp(`${ids['lib/split.ts']}: RESOLVED`));
  assert.match(out, new RegExp(`${ids['lib/payments.ts']}: UNVERIFIABLE \\(proposed RESOLVED\\)`));
  const l = ledger(dir);
  assert.equal(l.findings.find((f) => f.id === ids['lib/split.ts']).status, 'RESOLVED');
  assert.equal(l.findings.find((f) => f.id === ids['lib/payments.ts']).status, 'OPEN');
}, { git: true });

test('release: code caps the verdict over the agent', () => {
  const dir = project();
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  cli(dir, 'build', '--accept');
  const brief = cli(dir, 'scan', 'release');
  assert.match(brief.out, /Board seated \(3\): devops[^\n]*quality[^\n]*security/);
  writeFindings(dir, { summary: 's', verdict: 'GO', conditions: ['Rotate the key'], specialists: [], findings: [] });
  const out = cli(dir, 'build').out;
  assert.match(out, /Release verdict \(advisory\): NO GO \(capped from GO by the rules\)/);
});

test('ask needs a question; no git still works', () => {
  const dir = project({ git: false });
  assert.match(cli(dir, 'scan', 'ask').out, /needs your question/);
  const ask = cli(dir, 'scan', 'ask', 'How are split amounts rounded?');
  assert.equal(ask.code, 0, ask.out);
  assert.match(ask.out, /mentions "split"|path matches "split"/);
  assert.match(ask.out, /not a git repo/);
  if (hasGit) assert.match(cli(dir, 'scan', 'changes').out, /needs a git repository/);
});

test('install: dry run lists every tool; a real install bakes the CLI path and runs', () => {
  const dry = cli(ROOT, 'install', 'all', '--dry-run').out;
  assert.match(dry, /\.claude[\\/]skills[\\/]athenyx/);
  assert.match(dry, /\.agents[\\/]skills[\\/]athenyx/);
  assert.match(dry, /\.gemini[\\/]config[\\/]skills[\\/]athenyx/);
  const target = mkdtempSync(join(tmpdir(), 'athenyx-install-'));
  temps.push(target);
  cli(ROOT, 'install', 'claude', '--path', target);
  const skill = readFileSync(join(target, 'athenyx', 'SKILL.md'), 'utf8');
  assert.ok(!skill.includes('${CLAUDE_SKILL_DIR}'));
  assert.ok(skill.includes(join(target, 'athenyx').replaceAll('\\', '/')));
  const installedCli = join(target, 'athenyx', 'scripts', 'athenyx.mjs');
  assert.equal(spawnSync(process.execPath, [installedCli, 'version'], { encoding: 'utf8' }).stdout.trim(), '1.0.0');
  assert.match(cli(ROOT, 'install', 'claude', '--path', target).out, /installed skill/, 're-install over our own copy');
});

test('units: quotes, caps, rules, redaction, naming, escaping', () => {
  const lines = ['a', 'function f() {', '  return x + 1;', '}'];
  assert.deepEqual(locateQuote(lines, 1, 1, '  return x + 1;'), { startLine: 3, endLine: 3 });
  assert.deepEqual(locateQuote(lines, 3, 3, '     3\t  return x + 1;'), { startLine: 3, endLine: 3 });
  assert.equal(locateQuote(lines, 3, 3, 'return y'), null);
  assert.equal(applyVerdictCaps({ verdict: 'GO', open: [{ id: 'a', title: 't', severity: 'CRITICAL', classification: 'POTENTIAL_RISK' }], hasTests: true, hasCiConfig: true }).verdict, 'NO_GO');
  assert.equal(applyVerdictCaps({ verdict: 'GO', open: [], hasTests: false, hasCiConfig: true }).verdict, 'CONDITIONAL_GO');
  assert.equal(applyVerdictCaps({ verdict: 'NO_GO', open: [], hasTests: true, hasCiConfig: true }).verdict, 'NO_GO');
  assert.equal(applyRecheckRules({ result: 'RESOLVED', hasValidEvidence: false, codeChanged: false, allFilesDeleted: false }).result, 'UNVERIFIABLE');
  assert.equal(applyRecheckRules({ result: 'RESOLVED', hasValidEvidence: false, codeChanged: true, allFilesDeleted: true }).result, 'UNVERIFIABLE');
  const red = redactSecrets('key = "AIzaSyA1234567890abcdefghijklmnopqrstuv"\nconst token = req.headers.authorization;\n');
  assert.ok(!red.text.includes('AIzaSy') && red.text.includes('req.headers.authorization') && red.text.split('\n').length === 3);
  assert.deepEqual(hunkRanges('+++ b/a.ts\n@@ -1,3 +1,4 @@\n x\n+y\n@@ -10 +11,2 @@\n'), { 'a.ts': [[1, 4], [11, 12]] });
  assert.ok(keywordsFrom('Why does `splitEvenly` lose cents when settling?').includes('splitevenly'));
  const dir = mkdtempSync(join(tmpdir(), 'athenyx-names-'));
  temps.push(dir);
  const at = '2026-11-27T10:00:00.000Z';
  const first = reportFileName(dir, 'health', at, 'abc1234');
  writeFileSync(join(dir, first), '');
  assert.notEqual(reportFileName(dir, 'health', at, 'abc1234'), first);
  assert.ok(!embedJson({ t: '</script><!--' }).includes('</script>'));
});

// ---------------------------------------------------------------------------

let failed = 0;
for (const t of tests) {
  if (t.git && !hasGit) {
    console.log(`- ${t.name} (skipped: git not installed)`);
    continue;
  }
  try {
    await t.fn();
    console.log(`✓ ${t.name}`);
  } catch (error) {
    failed += 1;
    console.log(`✗ ${t.name}\n  ${String(error?.stack ?? error).split('\n').slice(0, 6).join('\n  ')}`);
  }
}
for (const dir of temps) rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n${failed} of ${tests.length} failed` : `\nall ${tests.length} passed`);
process.exitCode = failed ? 1 : 0;
