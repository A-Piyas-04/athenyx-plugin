// `athenyx install <target>` — copies this self-contained skill folder where each AI tool looks for
// skills, and bakes the absolute CLI path into the copied SKILL.md. (The universal alternative is
// `npx skills add <owner>/<repo>`; marketplaces read the repo's own manifests.)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AthenyxError, VERSION } from './util.mjs';

const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MARKER = '.athenyx-install.json';
const PLACEHOLDER = '${CLAUDE_SKILL_DIR}';
const GEMINI_SIGNATURE = 'Athenyx review board';

export const INSTALL_TARGETS = ['claude', 'agents', 'codex', 'cursor', 'copilot', 'windsurf', 'antigravity', 'gemini', 'all'];

/**
 * Where each target looks. `agents` (~/.agents/skills) is read by Codex, Cursor, Gemini CLI and Windsurf/Devin.
 * Copilot has its own folders: they are the only ones documented for every place Copilot runs.
 */
function destinations(target, project, cwd) {
  const home = homedir();
  const user = {
    claude: [{ kind: 'skill', dir: join(home, '.claude', 'skills', 'athenyx'), note: 'Claude Code → /athenyx' }],
    agents: [{ kind: 'skill', dir: join(home, '.agents', 'skills', 'athenyx'), note: 'Codex ($athenyx), Cursor, Gemini CLI, Windsurf/Devin → /athenyx' }],
    copilot: [{ kind: 'skill', dir: join(home, '.copilot', 'skills', 'athenyx'), note: 'GitHub Copilot → /athenyx' }],
    antigravity: [{ kind: 'skill', dir: join(home, '.gemini', 'config', 'skills', 'athenyx'), note: 'Antigravity → /athenyx' }],
    gemini: [{ kind: 'command', file: join(home, '.gemini', 'commands', 'athenyx.toml'), note: 'Gemini CLI → /athenyx' }],
  };
  const proj = {
    // Claude Code fills the placeholder in itself; other tools run commands from the project root.
    claude: [{ kind: 'skill', dir: join(cwd, '.claude', 'skills', 'athenyx'), shown: PLACEHOLDER, note: 'Claude Code (this project) → /athenyx' }],
    agents: [{ kind: 'skill', dir: join(cwd, '.agents', 'skills', 'athenyx'), shown: '.agents/skills/athenyx', note: 'Codex, Cursor, Gemini CLI, Antigravity, Windsurf (this project)' }],
    copilot: [{ kind: 'skill', dir: join(cwd, '.github', 'skills', 'athenyx'), shown: '.github/skills/athenyx', note: 'GitHub Copilot (this project)' }],
    antigravity: [{ kind: 'skill', dir: join(cwd, '.agents', 'skills', 'athenyx'), shown: '.agents/skills/athenyx', note: 'Antigravity (this project)' }],
    gemini: [{ kind: 'command', file: join(cwd, '.gemini', 'commands', 'athenyx.toml'), note: 'Gemini CLI (this project) → /athenyx' }],
  };
  const table = project ? proj : user;
  const alias = { codex: 'agents', cursor: 'agents', windsurf: 'agents', devin: 'agents' }[target] ?? target;
  let picked;
  if (alias === 'all') {
    picked = [...table.claude, ...table.agents, ...table.antigravity];
    // Only for people who use it, or an unused .copilot or .github folder would appear.
    if (existsSync(join(home, '.copilot'))) picked.push(...table.copilot);
    if (existsSync(join(project ? cwd : home, '.gemini'))) picked.push(...table.gemini.map((g) => ({ ...g, needsSkill: true })));
  } else if (alias === 'gemini') picked = [...table.agents, ...table.gemini];
  else picked = table[alias];
  if (!picked) throw new AthenyxError(`Unknown target "${target}". Use one of: ${INSTALL_TARGETS.join(', ')}.`);
  const seen = new Set();
  return picked.filter((d) => {
    const key = d.dir ?? d.file;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const samePath = (a, b) => {
  const key = (p) => {
    const abs = existsSync(p) ? realpathSync(p) : resolve(p);
    return process.platform === 'win32' ? abs.toLowerCase() : abs;
  };
  return key(a) === key(b);
};

/** Plain recursive copy: fs.cpSync has crashed on Windows paths with non-ASCII characters. */
function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    if (e.name === MARKER) continue;
    if (e.isDirectory()) copyDir(join(from, e.name), join(to, e.name));
    else copyFileSync(join(from, e.name), join(to, e.name));
  }
}

const readMarker = (dir) => {
  try {
    return JSON.parse(readFileSync(join(dir, MARKER), 'utf8'));
  } catch {
    return null;
  }
};

/**
 * `shown` is how SKILL.md refers to the installed folder. A user install gets its absolute path. A project
 * install stays portable, so the folder can be committed and works on a teammate's machine.
 */
function copySkill({ dir, shown }, force) {
  if (samePath(SKILL_DIR, dir)) return false;
  if (existsSync(dir) && !readMarker(dir) && !force) {
    throw new AthenyxError(`${dir} already exists and was not installed by Athenyx. Remove it or pass --force.`);
  }
  // Build the new copy next to the old one and swap: a failed copy never leaves the user without a skill.
  const staging = `${dir}.new-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  copyDir(SKILL_DIR, staging);
  const skillFile = join(staging, 'SKILL.md');
  const target = shown ?? dir.replaceAll('\\', '/');
  // Replace the placeholder (fresh checkout) or the source copy's own path (installing from an install).
  const text = readFileSync(skillFile, 'utf8').split(PLACEHOLDER).join(target).split(SKILL_DIR.replaceAll('\\', '/')).join(target);
  writeFileSync(skillFile, text);
  writeFileSync(join(staging, MARKER), `${JSON.stringify({ version: VERSION, installedAt: new Date().toISOString() }, null, 2)}\n`);
  rmSync(dir, { recursive: true, force: true });
  renameSync(staging, dir);
  return true;
}

function writeGeminiCommand(file, skillDir) {
  mkdirSync(dirname(file), { recursive: true });
  const skill = join(skillDir, 'SKILL.md').replaceAll('\\', '/');
  writeFileSync(
    file,
    `description = "Athenyx review board: an evidence-checked review of this codebase, written as an HTML report."\nprompt = """\nRun an Athenyx review. Read and follow the instructions in ${skill} exactly.\nThe user's request (mode first, e.g. health, changes, pr, ask "...", release): {{args}}\n"""\n`,
  );
}

export function install(positionals, flags) {
  const target = (positionals[0] ?? '').toLowerCase();
  if (!target) {
    console.log(`Usage: athenyx install <${INSTALL_TARGETS.join('|')}> [--project] [--path <dir>] [--dry-run] [--force]`);
    return;
  }
  const cwd = process.cwd();
  const custom = typeof flags.path === 'string' ? [{ kind: 'skill', dir: join(resolve(flags.path), 'athenyx'), note: 'custom path' }] : null;
  const plan = custom ?? destinations(target, Boolean(flags.project), cwd);
  const skillDirs = plan.filter((d) => d.kind === 'skill').map((d) => d.dir);
  const dry = Boolean(flags['dry-run']);
  for (const d of plan) {
    if (d.kind === 'skill') {
      const before = readMarker(d.dir)?.version;
      const done = dry || copySkill(d, Boolean(flags.force));
      const verb = dry ? '[dry run] would install' : !done ? 'already running from' : before && before !== VERSION ? `updated ${before} to ${VERSION}:` : `installed ${VERSION}:`;
      console.log(`${verb} skill → ${d.dir}   (${d.note})`);
    } else {
      const skillDir = skillDirs.find((x) => x.includes(`${'.agents'}`)) ?? skillDirs[0] ?? SKILL_DIR;
      if (!dry) writeGeminiCommand(d.file, skillDir);
      console.log(`${dry ? '[dry run] would write' : 'wrote'} command → ${d.file}   (${d.note})`);
    }
  }
  if (!dry) console.log('\nReload your AI tool, open a project, and type /athenyx (in Codex: $athenyx).');
}

/** Removes only what `install` put there. */
export function uninstall(positionals, flags) {
  const target = (positionals[0] ?? '').toLowerCase();
  if (!target) {
    console.log(`Usage: athenyx uninstall <${INSTALL_TARGETS.join('|')}> [--project] [--dry-run]`);
    return;
  }
  const dry = Boolean(flags['dry-run']);
  let removed = 0;
  for (const d of destinations(target, Boolean(flags.project), process.cwd())) {
    const path = d.dir ?? d.file;
    if (!existsSync(path)) continue;
    const ours = d.dir ? readMarker(d.dir) !== null : readFileSync(d.file, 'utf8').includes(GEMINI_SIGNATURE);
    if (!ours) {
      console.log(`left alone: ${path} (not installed by this command)`);
      continue;
    }
    if (!dry) rmSync(path, { recursive: true, force: true });
    removed += 1;
    console.log(`${dry ? '[dry run] would remove' : 'removed'} ${path}`);
  }
  console.log(removed ? 'Your reports (athenyx-reports/) and ledger (.athenyx/) are not touched.' : `Nothing to remove for "${target}"${flags.project ? ' in this project' : ''}.`);
}

/** Every copy `install` made for this user or project: [{ path, version }]. */
export function installedCopies(cwd) {
  const all = [...destinations('all', true, cwd), ...destinations('all', false, cwd)].filter((d) => d.dir);
  return all.map((d) => ({ path: d.dir, version: readMarker(d.dir)?.version })).filter((d) => d.version);
}
