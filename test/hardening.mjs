// One test per way Athenyx has gone wrong, or could: leaks, lost data, bad input, unusual machines.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { locateQuote, toRepoPath } from '../skills/athenyx/scripts/lib/arbiter.mjs';
import { createReader, isTestPath, listFiles, parseIgnore } from '../skills/athenyx/scripts/lib/files.mjs';
import { scanHotspots } from '../skills/athenyx/scripts/lib/hotspots.mjs';
import { buildProjectMap } from '../skills/athenyx/scripts/lib/map.mjs';
import { redactSecrets } from '../skills/athenyx/scripts/lib/redact.mjs';
import { openCommand } from '../skills/athenyx/scripts/lib/render.mjs';
import { VERSION } from '../skills/athenyx/scripts/lib/util.mjs';
import { cli, commitAll, DELETE_QUOTE as DELETE_LINE, FAKE_SECRET, gitIn, healthFindings, ledger, project, reports, ROOT, tempDir, test, writeFindings } from './helpers.mjs';

/** A project with one finished review. */
function reviewed(options) {
  const dir = project(options);
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  cli(dir, 'build', '--accept');
  return dir;
}
const put = (dir, file, text) => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), text);
};
const session = (dir) => JSON.parse(readFileSync(join(dir, '.athenyx', 'session.json'), 'utf8'));

// ---------- secrets ----------

test('changes: a tracked .env and new keys never reach the brief through the diff', () => {
  const dir = project(); // .env is committed on purpose
  put(dir, '.env', `STRIPE_SECRET_KEY=${FAKE_SECRET}CHANGED\n`);
  put(dir, 'lib/config.ts', 'export const PAYMENTS_API_KEY = "pk_live_brandNewValue1234567890";\nexport const maxPaymentAttempts = 3;\n');
  const { code, out } = cli(dir, 'scan', 'changes', '--base', 'HEAD');
  assert.equal(code, 0, out);
  assert.ok(!out.includes('FIXTUREnotARealKey') && !out.includes('hunter2'), '.env must not appear');
  assert.ok(!out.includes('brandNewValue') && out.includes('[REDACTED_SECRET]'), 'the key is redacted but the change is shown');
}, { git: true });

test('secrets the AI writes down are redacted in the report, the ledger and the archive', () => {
  const dir = project();
  cli(dir, 'scan');
  const f = healthFindings();
  f.summary = `The key ${FAKE_SECRET} is committed.`;
  f.findings[0].observation = `It uses ${FAKE_SECRET}.`;
  writeFindings(dir, f);
  cli(dir, 'build', '--accept');
  const written = [join('athenyx-reports', reports(dir)[0]), '.athenyx/ledger.json', ...readdirSync(join(dir, '.athenyx', 'runs')).map((x) => `.athenyx/runs/${x}`)];
  assert.ok(written.length >= 4);
  for (const file of written) assert.ok(!readFileSync(join(dir, file), 'utf8').includes(FAKE_SECRET), file);
});

test('redaction covers common shapes and leaves ordinary code alone', () => {
  const gone = ['DB_PASSWORD=hunter2hunter2', 'postgres://app:s3cr3tpass@db/app', 'password: `correct-horse-1`', `ghp_${'a1'.repeat(20)}`, `npm_${'a1'.repeat(18)}`, 'ENV API_TOKEN=abcd1234efgh', `xoxb-${'1234567890'}-abc`];
  for (const s of gone) assert.ok(redactSecrets(s).text.includes('[REDACTED_SECRET]'), s);
  const kept = ['const token = req.headers.authorization;', 'password: string;', 'if (secret === expected) return;', 'https://example.com/a:b', 'const apiKey = process.env.API_KEY;', 'API_KEY=${API_KEY}'];
  for (const s of kept) assert.equal(redactSecrets(s).text, s);
});

test('reviews stay out of git until the team opts in, and an edited .gitignore is respected', () => {
  const dir = reviewed();
  assert.equal(gitIn(dir, 'status', '--porcelain').stdout.trim(), '');
  put(dir, '.athenyx/.gitignore', '*\n!.gitignore\n!ledger.json\n');
  cli(dir, 'scan');
  assert.match(gitIn(dir, 'status', '--porcelain', '-uall').stdout, /\.athenyx\/ledger\.json/);
}, { git: true });

test('files outside the project cannot be read or cited, not even through a link', () => {
  const dir = project();
  const outside = tempDir();
  put(outside, 'notes.ts', 'export const outside = "private";\n');
  let linked = true;
  try {
    symlinkSync(outside, join(dir, 'lib', 'linked'), 'junction');
  } catch {
    linked = false; // some systems need extra rights for links
  }
  const reader = createReader(dir);
  if (linked) assert.equal(reader.read('lib/linked/notes.ts'), null);
  assert.equal(reader.read('../notes.ts'), null);
  assert.equal(reader.read('.env'), null);
  assert.ok(!listFiles(dir).files.some((f) => f.path.includes('linked')));
});

// ---------- what gets reviewed ----------

test("Athenyx never reviews its own copy inside someone's project", () => {
  const dir = project();
  cli(dir, 'install', 'claude', '--project');
  cli(dir, 'install', 'agents', '--project');
  const { out } = cli(dir, 'scan');
  assert.ok(existsSync(join(dir, '.claude/skills/athenyx/SKILL.md')) && existsSync(join(dir, '.agents/skills/athenyx/SKILL.md')));
  assert.ok(!session(dir).plan.some((p) => p.path.includes('skills/athenyx')), out);
});

test('--path, a typed path and .athenyxignore limit the review', () => {
  const dir = project();
  const { out } = cli(dir, 'scan', 'health', '--path', 'app/api');
  assert.ok(session(dir).plan.length > 0 && session(dir).plan.every((p) => p.path.startsWith('app/api/') || p.path === 'package.json'), out);
  cli(dir, 'scan', 'health', 'lib/split.ts');
  assert.deepEqual(session(dir).scope, ['lib/split.ts']);
  assert.match(cli(dir, 'scan', '--path', 'nope').out, /"nope" does not exist/);
  put(dir, '.athenyxignore', '# not ours\n/lib\n!/lib/split.ts\n');
  cli(dir, 'scan');
  const planned = session(dir).plan.map((p) => p.path);
  assert.ok(planned.includes('lib/split.ts') && !planned.includes('lib/payments.ts'));
});

test('a typed path counts when the project is reached under another name', () => {
  // A linked folder, or a Windows short name such as RUNNER~1: git reports one name and the shell uses the other.
  const dir = project();
  const others = [];
  const link = join(tempDir(), 'link');
  try {
    symlinkSync(dir, link, 'junction');
    others.push(link);
  } catch {}
  if (process.platform === 'win32') {
    const short = spawnSync('cmd', ['/d', '/c', `for %I in ("${dir}") do @echo %~sI`], { encoding: 'utf8', windowsVerbatimArguments: true }).stdout.trim();
    if (short && short !== dir) others.push(short);
  }
  for (const cwd of others) {
    cli(cwd, 'scan', 'health', 'lib/split.ts');
    assert.deepEqual(session(dir).scope, ['lib/split.ts'], cwd);
    cli(cwd, 'scan', 'health', '--path', join(cwd, 'app', 'api'));
    assert.deepEqual(session(dir).scope, ['app/api'], cwd);
  }
}, { git: true });

test('.athenyxignore follows gitignore rules', () => {
  const ignored = parseIgnore('legacy/\n*.gen.ts\n/docs\n!docs/api.md\n# comment\n\na/**/z.js');
  for (const p of ['legacy/x.ts', 'src/legacy/x.ts', 'src/a.gen.ts', 'docs/x.md', 'a/b/c/z.js', 'a/z.js']) assert.ok(ignored(p), p);
  for (const p of ['src/x.ts', 'docs/api.md', 'src/docs/x.md', 'legacy.ts']) assert.ok(!ignored(p), p);
});

test('pr reviews only what this branch added', () => {
  const dir = project();
  gitIn(dir, 'branch', '-M', 'main');
  assert.match(cli(dir, 'scan', 'pr').out, /no commits of its own|no reviewable changes/);
  gitIn(dir, 'checkout', '-qb', 'feature');
  put(dir, 'lib/new.ts', 'export const fresh = 1;\n');
  commitAll(dir, 'new');
  const { code, out } = cli(dir, 'scan', 'pr');
  assert.equal(code, 0, out);
  assert.deepEqual(session(dir).changes.map((c) => c.path), ['lib/new.ts']);
}, { git: true });

test("a developer's git settings do not break the diff", () => {
  const dir = project();
  for (const [k, v] of [['diff.external', 'nonexistent-differ'], ['diff.noprefix', 'true'], ['diff.mnemonicPrefix', 'true'], ['color.ui', 'always']]) gitIn(dir, 'config', k, v);
  put(dir, 'lib/split.ts', 'export const splitEvenly = () => [];\n');
  const { code, out } = cli(dir, 'scan', 'changes', '--base', 'HEAD');
  assert.equal(code, 0, out);
  assert.match(out, /\+export const splitEvenly/);
}, { git: true });

test('other languages: stack, tests and risky lines are found', () => {
  const dir = tempDir();
  put(dir, 'requirements.txt', 'flask\n');
  put(dir, 'app.py', 'import pickle\ndef load(req, seen=[]):\n    # eval( in a comment is not a hotspot\n    cur.execute("SELECT * FROM users WHERE id = " + req.args["id"])\n    return pickle.loads(req.data)\n');
  put(dir, 'tests/test_app.py', 'def test_x():\n    assert True\n');
  put(dir, 'src/main/java/A.java', 'class A {}\n');
  put(dir, '.github/workflows/ci.yml', 'on: pull_request_target\njobs:\n  a:\n    steps:\n      - run: echo "${{ github.event.pull_request.title }}"\n');
  const reader = createReader(dir);
  const { files } = listFiles(dir);
  const map = buildProjectMap(files, reader);
  const { hits } = scanHotspots(files, reader, map);
  const rules = new Set(hits.map((h) => h.rule));
  for (const id of ['deserialize', 'sql-glued', 'mutable-default', 'gha-injection', 'gha-pr-target']) assert.ok(rules.has(id), `${id} in ${[...rules]}`);
  assert.ok(!rules.has('eval') && !rules.has('no-tests'));
  // Values passed separately ($1) are the safe way; a variable inside the text is not.
  put(dir, 'src/safe.ts', `await query("update orders set status = 'paid' where id = $1", [id]);\n`);
  put(dir, 'src/glued.php', '<?php $db->query("UPDATE orders SET paid = 1 WHERE id = $id");\n');
  const glued = scanHotspots(listFiles(dir).files, createReader(dir), map).hits.filter((h) => h.rule === 'sql-glued').map((h) => h.path);
  assert.ok(glued.includes('src/glued.php') && !glued.includes('src/safe.ts'), glued.join());
  for (const p of ['src/test/java/com/x/OwnerTests.java', 'pkg/a_test.go', 'spec/user_spec.rb', 'App.Tests/CartTests.cs']) assert.ok(isTestPath(p), p);
  assert.ok(!isTestPath('src/latest.ts'));
});

// ---------- the team ----------

test('each specialist works on its own signals, and its log is checked against the code', () => {
  const dir = project();
  const { out } = cli(dir, 'scan', 'health', '--personas', 'security,data,devops');
  assert.match(out, /one specialist at a time/);
  assert.match(out, /\[security\][\s\S]*?Assigned signals: [^\n]*route\.ts:29/);
  const all = healthFindings().findings;
  const [del] = all;
  writeFindings(dir, {
    summary: 's',
    specialists: [
      { persona: 'security', statement: 'Ownership is missing.', findings: [{ ...del, persona: undefined }], checks: [
        { check: 'Does delete check the owner?', result: 'ISSUE', note: 'No.', path: 'app/api/expenses/[id]/route.ts', line: 29 },
        { check: 'Is the session checked?', result: 'OK', note: 'Yes.', path: 'lib/auth.ts', line: 11 },
        { check: 'Is there an admin page?', result: 'ISSUE', note: 'Made up.', path: 'lib/nope.ts', line: 3 },
        { check: 'Is the key safe?', result: 'UNSURE', note: `It is "${FAKE_SECRET}".`, path: '.env', line: 1 },
      ] },
      { persona: 'devops', statement: 'Fine.', findings: [], checks: [] },
    ],
  });
  const built = cli(dir, 'build');
  assert.equal(built.code, 0, built.out);
  const runs = join(dir, '.athenyx', 'runs');
  const data = JSON.parse(readFileSync(join(runs, readdirSync(runs).find((f) => !f.includes('findings'))), 'utf8'));
  const seat = (k) => data.board.seats.find((s) => s.key === k);
  assert.equal(data.findings[0].persona, 'security', 'a finding belongs to the specialist it is written under');
  const [owner, session, invented, secret] = seat('security').checks;
  assert.deepEqual([owner.result, owner.findingId, owner.code], ['ISSUE', 'ATX-001', DELETE_LINE]);
  assert.ok(session.result === 'OK' && session.code.includes('findUnique'));
  assert.deepEqual([invented.result, invented.path, invented.code], ['NOTED', null, null]);
  assert.ok(secret.path === null && !secret.note.includes(FAKE_SECRET));
  assert.ok(seat('security').signals.some((s) => s.findingId === 'ATX-001'));
  assert.ok(seat('data_integrity').seated && seat('data_integrity').checks.length === 0);
  assert.match(seat('ai_ml').reason, /no AI libraries/);
  const around = data.context['app/api/expenses/[id]/route.ts:29-29'];
  assert.ok(around.from === 25 && around.lines[4].trim() === DELETE_LINE && around.lines[4].startsWith(' '));
});

// ---------- the Arbiter ----------

test('a quote too short to prove anything is refused; Windows and Git Bash paths work', () => {
  const lines = ['const a = 1;', '}', 'return x;', '  }', 'done();'];
  assert.equal(locateQuote(lines, 1, 1, 'a'), null);
  assert.deepEqual(locateQuote(lines, 5, 5, 'done();'), { startLine: 5, endLine: 5 });
  const dir = project({ git: false });
  assert.equal(toRepoPath(dir, join(dir, 'lib', 'split.ts')), 'lib/split.ts');
  assert.equal(toRepoPath(dir, './lib/split.ts'), 'lib/split.ts');
  if (process.platform === 'win32') assert.equal(toRepoPath(dir, `/${dir[0].toLowerCase()}/${dir.slice(3).replaceAll('\\', '/')}/lib/split.ts`), 'lib/split.ts');
});

test('findings.json that is broken, missing or has a BOM gets a clear answer', () => {
  const dir = project();
  assert.match(cli(dir, 'build').out, /No scan to build/);
  cli(dir, 'scan');
  assert.match(cli(dir, 'build').out, /Write the board's output/);
  put(dir, '.athenyx/findings.json', '{ "summary": "x", }');
  assert.match(cli(dir, 'build').out, /not valid JSON/);
  put(dir, '.athenyx/findings.json', `\uFEFF${JSON.stringify(healthFindings())}`);
  assert.equal(cli(dir, 'build', '--accept').code, 0);
});

// ---------- the ledger ----------

test('a damaged ledger stops with an explanation and is never overwritten', () => {
  const dir = reviewed();
  const file = join(dir, '.athenyx', 'ledger.json');
  for (const [text, message] of [['<<<<<<< HEAD\n{}\n=======\n', /conflict markers/], ['{"version":1}', /not an Athenyx ledger/]]) {
    writeFileSync(file, text);
    for (const args of [['scan'], ['list'], ['status', 'ATX-001', 'open']]) {
      const { code, out } = cli(dir, ...args);
      assert.equal(code, 1);
      assert.match(out, message);
      assert.ok(!/ at .*athenyx\.mjs/.test(out), 'no stack trace');
    }
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('hand-merged ledgers never hand out the same id twice', () => {
  const dir = reviewed();
  const l = ledger(dir);
  l.nextFinding = 1;
  put(dir, '.athenyx/ledger.json', JSON.stringify(l));
  cli(dir, 'scan');
  const again = healthFindings();
  again.findings = [{ ...again.findings[4], title: 'Session lookup ignores expiry', evidence: [{ path: 'lib/auth.ts', startLine: 11, endLine: 11, quote: 'const session = await db.session.findUnique({' }], persona: 'reliability' }];
  writeFindings(dir, again);
  cli(dir, 'build', '--accept');
  const ids = ledger(dir).findings.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('a recorded choice still points at the same option after a later review', () => {
  const dir = reviewed();
  cli(dir, 'decide', 'ATX-001', '2', 'fewer places to forget');
  cli(dir, 'scan');
  const f = healthFindings();
  f.findings = [{ ...f.findings[0], existingId: 'ATX-001', options: [{ ...f.findings[0].options[0], title: 'Something new' }] }];
  writeFindings(dir, f);
  cli(dir, 'build', '--accept');
  const found = ledger(dir).findings.find((x) => x.id === 'ATX-001');
  assert.equal(found.options[found.chosenOptionIndex].title, 'Scope by user');
});

// ---------- the command line ----------

test('mistyped options are refused instead of ignored', () => {
  const dir = project();
  assert.match(cli(dir, 'scan', '--depth', 'depe').out, /--depth must be quick, standard or deep/);
  assert.match(cli(dir, 'scan', '--dept', 'deep').out, /Unknown option --dept/);
  assert.match(cli(dir, 'scan', '--personas', 'securty').out, /Unknown persona/);
  assert.equal(cli(dir, 'scan', '--persona', 'security').code, 0);
  assert.deepEqual(session(dir).seated.map((s) => s.key), ['security']);
  assert.equal(cli(dir, 'nonsense').code, 1);
});

test('free text can come from a file, so nothing passes through the shell', () => {
  const dir = project();
  const text = 'Why does "splitEvenly" lose `cents`?\nIt costs $100 && counting';
  put(dir, '.athenyx/request.txt', text);
  cli(dir, 'scan', 'ask', '--text-file', '.athenyx/request.txt');
  assert.equal(session(dir).text, text);
  assert.match(cli(dir, 'scan', 'ask', '--text-file', 'missing.txt').out, /does not exist/);
});

test('show, list --json and export give open findings to people and tools', () => {
  const dir = reviewed();
  cli(dir, 'status', 'ATX-005', 'dismissed', 'not real');
  assert.match(cli(dir, 'show', 'ATX-001').out, /Option 1 \(recommended\): Check membership/);
  assert.match(cli(dir, 'show', 'ATX-099').out, /No finding ATX-099/);
  assert.equal(JSON.parse(cli(dir, 'list', '--json').out).findings.length, 5);
  const sarif = JSON.parse(cli(dir, 'export', 'sarif', '--out', '-').out);
  assert.equal(sarif.version, '2.1.0');
  const [run] = sarif.runs;
  assert.equal(run.results.length, 4, 'dismissed findings are left out');
  for (const r of run.results) {
    assert.ok(run.tool.driver.rules.some((x) => x.id === r.ruleId));
    assert.ok(r.locations[0].physicalLocation.region.startLine >= 1);
  }
  const md = cli(dir, 'export', 'md', '--out', '-').out;
  assert.match(md, /Expense delete has no ownership check/);
  assert.ok(!md.includes('<img src=x'), 'titles cannot inject HTML');
  cli(dir, 'export', 'json');
  assert.ok(existsSync(join(dir, 'athenyx-reports', 'athenyx-findings.json')));
  assert.match(cli(dir, 'export', 'pdf').out, /md|sarif/);
});

// ---------- install ----------

test('a project install is portable, survives re-installing from itself, and uninstalls cleanly', () => {
  const dir = project();
  cli(dir, 'install', 'claude', '--project');
  cli(dir, 'install', 'agents', '--project');
  const claude = join(dir, '.claude', 'skills', 'athenyx');
  const agents = join(dir, '.agents', 'skills', 'athenyx');
  for (const d of [claude, agents]) assert.ok(!readFileSync(join(d, 'SKILL.md'), 'utf8').includes(dir.replaceAll('\\', '/')), 'no path from this machine');
  assert.match(readFileSync(join(agents, 'SKILL.md'), 'utf8'), /node "\.agents\/skills\/athenyx\/scripts\/athenyx\.mjs"/);
  // Installing from the installed copy onto itself used to delete it.
  const own = spawnSync(process.execPath, [join(claude, 'scripts', 'athenyx.mjs'), 'install', 'claude', '--project'], { cwd: dir, encoding: 'utf8' });
  assert.equal(own.status, 0, own.stderr);
  assert.ok(existsSync(join(claude, 'scripts', 'athenyx.mjs')));
  assert.match(cli(dir, 'doctor').out, new RegExp(`installed skill ${VERSION.replaceAll('.', '\\.')}`));
  cli(dir, 'uninstall', 'claude', '--project');
  assert.ok(!existsSync(claude) && existsSync(agents));
});

test('each tool gets its own folder: Copilot in .github, Cursor, Codex and Windsurf in .agents', () => {
  const dir = project();
  cli(dir, 'install', 'copilot', '--project');
  const skill = readFileSync(join(dir, '.github/skills/athenyx/SKILL.md'), 'utf8');
  assert.match(skill, /\.github\/skills\/athenyx\/scripts\/athenyx\.mjs/);
  assert.doesNotMatch(skill, /CLAUDE_SKILL_DIR/);
  for (const tool of ['cursor', 'codex', 'windsurf']) {
    assert.match(cli(dir, 'install', tool, '--project', '--dry-run').out, /\.agents[\\/]skills[\\/]athenyx/, tool);
  }
  cli(dir, 'scan');
  assert.ok(!session(dir).plan.some((p) => p.path.includes('skills/athenyx')), 'its own copy is not reviewed');
  cli(dir, 'uninstall', 'copilot', '--project');
  assert.ok(!existsSync(join(dir, '.github/skills/athenyx')));
});

test("install and uninstall leave someone else's folder alone", () => {
  const dir = project();
  put(dir, '.claude/skills/athenyx/SKILL.md', 'mine');
  assert.match(cli(dir, 'install', 'claude', '--project').out, /was not installed by Athenyx/);
  assert.match(cli(dir, 'uninstall', 'claude', '--project').out, /left alone/);
  assert.equal(readFileSync(join(dir, '.claude/skills/athenyx/SKILL.md'), 'utf8'), 'mine');
});

test('odd folder names work, and opening a report never runs part of its path', () => {
  const parent = tempDir();
  const dir = join(parent, "R&D 100% (naïve) 'x'");
  renameSync(project(), dir);
  cli(dir, 'scan');
  writeFindings(dir, healthFindings());
  const { code, out } = cli(dir, 'build', '--accept');
  assert.equal(code, 0, out);
  const [cmd, args, extra] = openCommand('win32', 'C:\\R&D x\\r.html');
  assert.equal(cmd, 'cmd.exe');
  assert.ok(args.at(-1).includes('"C:\\R&D x\\r.html"') && extra.windowsVerbatimArguments);
  assert.deepEqual(openCommand('darwin', '/a b/r.html').slice(0, 2), ['open', ['/a b/r.html']]);
});

// ---------- the package ----------

test('every manifest carries the same version, and the skill folder is complete', () => {
  const read = (f) => readFileSync(join(ROOT, f), 'utf8');
  for (const f of ['package.json', 'plugin.json', '.claude-plugin/plugin.json']) assert.equal(JSON.parse(read(f)).version, VERSION, f);
  assert.match(read('skills/athenyx/SKILL.md'), new RegExp(`version: "${VERSION}"`));
  assert.ok(read('CHANGELOG.md').includes(`## ${VERSION} `), 'the changelog has an entry for this version');
  for (const f of ['report.html', 'index.html', 'theme.css', 'lexend.woff2', 'LEXEND-OFL.txt']) assert.ok(existsSync(join(ROOT, 'skills/athenyx/assets', f)), f);
  for (const [, link] of read('README.md').matchAll(/\]\((?!https?:|#)([^)\s]+)\)/g)) assert.ok(existsSync(join(ROOT, link)), `README links to ${link}`);
});

test('a report is self-contained: every placeholder filled, nothing loaded from the network', () => {
  const dir = reviewed();
  for (const f of [...reports(dir), 'index.html']) {
    const html = readFileSync(join(dir, 'athenyx-reports', f), 'utf8');
    assert.ok(!html.includes('__ATHENYX_'), f);
    assert.ok(!/<(script|link|img|iframe)[^>]+(src|href)=["']?https?:/i.test(html) && !/url\(\s*["']?https?:/i.test(html), f);
    assert.match(html, /default-src 'none'/);
  }
});
