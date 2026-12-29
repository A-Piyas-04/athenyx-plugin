// Which files Athenyx may read, and reading them.
// Rules ported from the web app (src/lib/repo/filters.ts, files.ts).
import { execFileSync } from 'node:child_process';
import { closeSync, lstatSync, openSync, readSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, basename, join, parse, resolve, sep } from 'node:path';
import { AthenyxError, normPath } from './util.mjs';

export const MAX_FILE_BYTES = 200 * 1024;
const BINARY_SNIFF_BYTES = 8 * 1024;
/** Above this many readable files the hotspot scan covers code first and tests last, then stops. */
export const MAX_SCANNED_FILES = 5000;
/** Without git there is no .gitignore to trim the walk, so it needs a ceiling. */
const MAX_WALKED_FILES = 50000;
export const IGNORE_FILE = '.athenyxignore';

export const IGNORED_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.turbo', '.vercel', 'coverage',
  'vendor', '.cache', '__pycache__', '.venv', 'venv', 'target', 'obj', '.svelte-kit', '.output',
  '.parcel-cache', '.gradle', '.idea', '.vscode', '.athenyx', 'athenyx-reports', '.terraform', 'Pods',
]);
const LOCKFILES = new Set(['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock', 'composer.lock', 'Cargo.lock', 'poetry.lock', 'Gemfile.lock', 'go.sum']);
const IGNORED_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.avif', '.tiff', '.tif', '.psd', '.heic', '.svg',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.mp4', '.wav', '.ogg', '.oga', '.webm', '.mov', '.avi', '.mkv', '.flac', '.m4a',
  '.zip', '.tar', '.gz', '.tgz', '.bz2', '.xz', '.7z', '.rar', '.jar', '.pdf', '.map', '.snap',
  '.exe', '.dll', '.so', '.dylib', '.class', '.pyc', '.wasm', '.db', '.sqlite', '.sqlite3',
]);
const SECRET_EXT = new Set(['.pem', '.key', '.p12', '.pfx', '.keystore', '.jks']);
const SECRET_NAMES = new Set(['.env', 'credentials.json', '.npmrc', '.netrc', '.pypirc', 'secrets.json', 'secrets.yaml', 'secrets.yml']);
const ENV_TEMPLATES = new Set(['.env.example', '.env.sample', '.env.template']);

export function isSecretPath(p) {
  const base = basename(normPath(p)).toLowerCase();
  if (ENV_TEMPLATES.has(base)) return false;
  if (SECRET_NAMES.has(base) || base.startsWith('.env.')) return true;
  if (SECRET_EXT.has(extname(base))) return true;
  if (base.startsWith('id_rsa') || base.startsWith('id_ed25519')) return true;
  if (base.startsWith('service-account') && base.endsWith('.json')) return true;
  return false;
}

/** Athenyx's own copy inside a project (.claude/skills/athenyx, .agents/skills/athenyx, …) is not the project's code. */
const OWN_INSTALL = /^((?:.*\/)?\.[^/]+\/(?:.+\/)?skills\/athenyx)\//;
/** Compiled .NET output. A plain bin/ holds real scripts in Node, Ruby and shell projects, so only these are skipped. */
const DOTNET_BIN = /^((?:.*\/)?bin\/(?:Debug|Release))\//;

export function ignoredDirOf(p) {
  const special = OWN_INSTALL.exec(normPath(p)) ?? DOTNET_BIN.exec(normPath(p));
  if (special) return special[1];
  const parts = normPath(p).split('/');
  for (let i = 0; i < parts.length - 1; i += 1) if (IGNORED_DIRS.has(parts[i])) return parts.slice(0, i + 1).join('/');
  return null;
}

/** "ignored" | "secret" | null — path-only classification. */
export function classifyPath(p) {
  if (ignoredDirOf(p)) return 'ignored';
  if (isSecretPath(p)) return 'secret';
  const base = basename(normPath(p)).toLowerCase();
  if (LOCKFILES.has(basename(normPath(p))) || base.endsWith('.min.js') || base.endsWith('.min.css')) return 'ignored';
  if (IGNORED_EXT.has(extname(base))) return 'ignored';
  return null;
}

export function isTestPath(p) {
  const n = normPath(p);
  if (/\.(test|spec)\.[^./]+$/.test(basename(n))) return true;
  if (/(^|\/)(test_[^/]+|conftest)\.py$/.test(n) || /_(test|spec)\.(go|py|rb|exs|dart)$/.test(n)) return true;
  if (/[a-z0-9_](Tests?|IT|Spec)\.(java|kt|cs|php|swift|scala|groovy)$/.test(n) || /(^|\/)[^/]*\.\w*Tests?\//.test(n)) return true;
  return /(^|\/)(__tests__|tests?|e2e|spec)\//.test(n);
}

function looksBinary(abs) {
  let fd;
  try {
    fd = openSync(abs, 'r');
    const buf = Buffer.alloc(BINARY_SNIFF_BYTES);
    const n = readSync(fd, buf, 0, BINARY_SNIFF_BYTES, 0);
    for (let i = 0; i < n; i += 1) if (buf[i] === 0) return true;
    return false;
  } catch {
    return true;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function gitListFiles(root) {
  try {
    const out = execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: root,
      encoding: 'buffer',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.toString('utf8').split('\0').filter(Boolean).map(normPath);
  } catch {
    return null;
  }
}

function walk(root) {
  const out = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop();
    let entries;
    try {
      entries = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (!IGNORED_DIRS.has(e.name)) stack.push(p);
      } else if (e.isFile()) out.push(p);
    }
    if (out.length > MAX_WALKED_FILES) throw new AthenyxError(`More than ${MAX_WALKED_FILES} files under ${root}. Run Athenyx from your project folder, or pass --root <dir>.`);
  }
  return out;
}

/** Reviewing a home folder or a whole drive is never what someone meant, and walking it takes minutes. */
export function assertProjectFolder(root) {
  const abs = resolve(root);
  if (abs === resolve(homedir()) || abs === parse(abs).root) throw new AthenyxError(`${abs} is not a project folder. Go to your project first (cd my-project), or pass --root <dir>.`);
}

/**
 * .athenyxignore: gitignore-style lines ("legacy/", "*.gen.ts", "/docs", "!docs/api.md").
 * The last matching line wins, as in git. Returns a predicate.
 */
export function parseIgnore(text) {
  const rules = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const keep = line.startsWith('!');
    if (keep) line = line.slice(1);
    const dirOnly = line.endsWith('/');
    line = line.replace(/\/+$/, '');
    const anchored = line.includes('/');
    line = line.replace(/^\//, '');
    if (!line) continue;
    const body = line
      .split(/(\*\*\/|\*\*|\*|\?)/)
      .map((t) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[t] ?? t.replace(/[.+^${}()|[\]\\]/g, '\\$&'))
      .join('');
    rules.push({ keep, re: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${body}${dirOnly ? '/.*' : '(?:/.*)?'}$`) });
  }
  return (p) => rules.reduce((ignored, r) => (r.re.test(p) ? !r.keep : ignored), false);
}

function ignorePredicate(root) {
  try {
    return parseIgnore(readFileSync(join(root, IGNORE_FILE), 'utf8'));
  } catch {
    return () => false;
  }
}

/** Generated code says so in its first lines; findings there belong to the generator. */
const GENERATED = /@generated\b|<auto-generated|\bauto-?generated (?:file|by|code)|Code generated by .* DO NOT EDIT|DO NOT EDIT.*generated/i;
export const isGenerated = (lines) => GENERATED.test(lines.slice(0, 6).join('\n'));

/**
 * Lists readable files (git-tracked + untracked-not-ignored when in a git repo,
 * otherwise a filtered walk) and the excluded ones with a reason.
 */
export function listFiles(root) {
  assertProjectFolder(root);
  const candidates = gitListFiles(root) ?? walk(root);
  const userIgnores = ignorePredicate(root);
  const files = [];
  const excluded = [];
  const ignoredDirs = new Set();
  // Git on Windows follows folder links (junctions), so check where each folder really is.
  const realRoot = realpathSync(root);
  const inside = new Map([['', true]]);
  const isInside = (dir) => {
    if (!inside.has(dir)) {
      try {
        inside.set(dir, realpathSync(join(root, dir)).startsWith(realRoot + sep));
      } catch {
        inside.set(dir, false);
      }
    }
    return inside.get(dir);
  };
  for (const p of candidates) {
    const byPath = classifyPath(p);
    if (byPath === 'ignored') {
      const dir = ignoredDirOf(p);
      if (dir) ignoredDirs.add(dir);
      else excluded.push({ path: p, reason: 'ignored' });
      continue;
    }
    if (byPath === 'secret') {
      excluded.push({ path: p, reason: 'secret' });
      continue;
    }
    if (userIgnores(p)) {
      excluded.push({ path: p, reason: 'ignored' });
      continue;
    }
    const abs = join(root, p);
    let size;
    try {
      const st = lstatSync(abs); // a link could point anywhere on the machine; its target is listed on its own if it is in the project
      if (!st.isFile() || !isInside(p.split('/').slice(0, -1).join('/'))) continue;
      size = st.size;
    } catch {
      continue; // deleted in the working tree
    }
    if (size > MAX_FILE_BYTES) excluded.push({ path: p, reason: 'too_large' });
    else if (looksBinary(abs)) excluded.push({ path: p, reason: 'binary' });
    else files.push({ path: p, size });
  }
  for (const dir of ignoredDirs) if (dir !== '.athenyx' && dir !== 'athenyx-reports') excluded.push({ path: `${dir}/`, reason: 'ignored' });
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, excluded };
}

/** Reads repository files with a cache; refuses paths outside the root or excluded by the rules. */
export function createReader(root) {
  const base = resolve(root);
  const realBase = realpathSync(base);
  const cache = new Map();
  const lineCache = new Map();
  return {
    /** Returns the text or null (missing, binary, secret, ignored, too large, outside the root). */
    read(p) {
      const rel = normPath(p);
      if (cache.has(rel)) return cache.get(rel);
      let text = null;
      if (rel && !rel.split('/').includes('..') && classifyPath(rel) === null) {
        const abs = resolve(base, rel);
        if (abs === base || abs.startsWith(base + sep)) {
          try {
            const real = realpathSync(abs);
            const st = statSync(real);
            if (real.startsWith(realBase + sep) && st.isFile() && st.size <= MAX_FILE_BYTES && !looksBinary(abs)) text = readFileSync(abs, 'utf8');
          } catch {
            text = null;
          }
        }
      }
      cache.set(rel, text);
      return text;
    },
    lines(p) {
      const rel = normPath(p);
      if (lineCache.has(rel)) return lineCache.get(rel);
      const text = this.read(rel);
      const lines = text === null ? null : text.replace(/\r\n?/g, '\n').split('\n');
      lineCache.set(rel, lines);
      return lines;
    },
  };
}
