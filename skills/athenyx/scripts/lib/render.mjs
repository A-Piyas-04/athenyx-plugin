// Writes the self-contained HTML report (never overwriting an earlier one) and the run index.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileStamp } from './util.mjs';

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets');
const TOKEN = '__ATHENYX_DATA__';

/** JSON that is safe inside <script type="application/json">: no "</script>", no U+2028/9. */
export function embedJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

const FONT_TOKEN = '__ATHENYX_FONT__';
const THEME_TOKEN = '/*__ATHENYX_THEME__*/';

/** Fills a page template: shared theme, embedded font (so reports look the same offline, on any OS), then the data. */
function fill(templateName, data) {
  const asset = (name, encoding) => readFileSync(join(ASSETS, name), encoding);
  const theme = asset('theme.css', 'utf8').split(FONT_TOKEN).join(asset('lexend.woff2', 'base64'));
  const template = asset(templateName, 'utf8').split(THEME_TOKEN).join(theme);
  if (!template.includes(TOKEN)) throw new Error(`template ${templateName} has no data slot`);
  return template.split(TOKEN).join(embedJson(data));
}

/** athenyx-reports/athenyx-<mode>-YYYY-MM-DD_HH-mm-ss-<sha7>.html — a new file every run. */
export function reportFileName(reportsDir, mode, at, shortSha) {
  const base = `athenyx-${mode}-${fileStamp(new Date(at))}-${shortSha ?? 'nogit'}`;
  let name = `${base}.html`;
  for (let n = 2; existsSync(join(reportsDir, name)); n += 1) name = `${base}-${n}.html`;
  return name;
}

export function writeReport(reportsDir, fileName, data) {
  mkdirSync(reportsDir, { recursive: true });
  const file = join(reportsDir, fileName);
  writeFileSync(file, fill('report.html', data));
  return file;
}

/** athenyx-reports/index.html — every run, newest first. The only file Athenyx rewrites. */
export function writeIndex(reportsDir, { project, ledger }) {
  mkdirSync(reportsDir, { recursive: true });
  const runs = [...ledger.runs].reverse().map((r) => ({ ...r, exists: existsSync(join(reportsDir, r.file)) }));
  const counts = {};
  for (const f of ledger.findings) counts[f.status] = (counts[f.status] ?? 0) + 1;
  const file = join(reportsDir, 'index.html');
  writeFileSync(file, fill('index.html', { project, runs, counts, decisions: ledger.decisions.length, generatedAt: new Date().toISOString() }));
  return file;
}

/** Windows is quoted by hand, because an unquoted & in a folder name ("R&D") would end the command. */
export function openCommand(platform, file) {
  if (platform === 'win32') return ['cmd.exe', ['/d', '/s', '/c', `"start "" "${file}""`], { windowsVerbatimArguments: true }];
  return [platform === 'darwin' ? 'open' : 'xdg-open', [file], {}];
}

/** Opens a file in the default browser; never fails the command. */
export function openInBrowser(file) {
  if (process.env.ATHENYX_NO_OPEN || process.env.CI) return false;
  // Nobody would see it over SSH or on a machine without a display.
  if (process.env.SSH_CONNECTION) return false;
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && !process.env.WSL_DISTRO_NAME) return false;
  try {
    const [cmd, args, extra] = openCommand(process.platform, file);
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true, ...extra });
    child.on('error', () => undefined);
    child.unref();
    return true;
  } catch {
    return false;
  }
}

export const displayPath = (root, file) => relative(root, file).replaceAll('\\', '/');
