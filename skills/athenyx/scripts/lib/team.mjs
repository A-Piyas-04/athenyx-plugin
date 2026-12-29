// What each specialist did in a review: the signals it was given, the checks it logged, the files it dealt with.
// The AI writes the log. This file only keeps what points at real code, and copies that code from disk.
import { text, toRepoPath } from './arbiter.mjs';
import { redactSecrets } from './redact.mjs';
import { asArray, asInt, clip, toEnum } from './util.mjs';

const MAX_CHECKS = 8;
const MAX_SIGNALS = 12;
const CONTEXT_LINES = 4;

/** The pattern hits for one specialist that lie in lines the review reads: its assignment. */
export function signalsFor(key, session) {
  const planned = new Map(session.plan.map((p) => [p.path, p.ranges]));
  const own = session.hotspots.filter((h) => h.persona === key);
  const inPlan = own.filter((h) => !h.path || planned.get(h.path)?.some(([s, e]) => h.line >= s && h.line <= e));
  const seen = new Set();
  const list = inPlan.filter((h) => {
    const id = `${h.path}:${h.line}:${h.label}`;
    return !seen.has(id) && seen.add(id);
  });
  return { list: list.slice(0, MAX_SIGNALS).map(({ path, line, label }) => ({ path, line, label })), total: list.length };
}

/** Redacted lines of a file, read once per build. */
export function redactedLines(reader) {
  const cache = new Map();
  return (path) => {
    if (!cache.has(path)) {
      const lines = reader.lines(path);
      cache.set(path, lines ? redactSecrets(lines.join('\n')).text.split('\n') : null);
    }
    return cache.get(path);
  };
}

const covers = (f, path, line, slack) => f.evidence.some((e) => e.path === path && line >= e.startLine - slack && line <= e.endLine + slack);
const mine = (f, key) => f.persona === key || f.alsoRaisedBy.includes(key);

/** Which finding a check or a signal led to, if any. Only the specialist's own findings may be a few lines away. */
function findingAt(findings, key, path, line) {
  if (!path || !line) return null;
  const own = findings.filter((f) => mine(f, key));
  return (own.find((f) => covers(f, path, line, 0)) ?? own.find((f) => covers(f, path, line, 3)) ?? findings.find((f) => covers(f, path, line, 0)))?.id ?? null;
}

export function specialistWork(key, input, { session, findings, root, linesOf }) {
  const checks = [];
  for (const c of asArray(input?.checks).slice(0, MAX_CHECKS)) {
    const check = text(c?.check ?? c?.question, 200);
    if (!check) continue;
    const path = c.path || c.file ? toRepoPath(root, c.path ?? c.file) : '';
    const lines = path ? linesOf(path) : null;
    const line = asInt(c.line ?? c.startLine);
    const real = lines && line >= 1 && line <= lines.length;
    let result = toEnum(c.result, ['OK', 'ISSUE', 'UNSURE'], 'UNSURE');
    const findingId = result === 'ISSUE' ? findingAt(findings, key, path, line) : null;
    // An issue without a finding that survived the Arbiter is a remark, not a result.
    if (result === 'ISSUE' && !findingId) result = 'NOTED';
    checks.push({ check, result, note: text(c.note ?? c.answer, 500), path: lines ? path : null, line: real ? line : null, code: real ? clip(lines[line - 1].trim(), 200) : null, findingId });
  }
  const signals = signalsFor(key, session);
  const list = signals.list.map((s) => ({ ...s, findingId: findingAt(findings, key, s.path, s.line) }));
  const files = [...new Set([...list.map((s) => s.path), ...checks.map((c) => c.path), ...findings.filter((f) => mine(f, key)).flatMap((f) => f.evidence.map((e) => e.path))].filter(Boolean))];
  return { checks, signals: list, signalCount: signals.total, files };
}

/** A few lines around each quote, so the report can show it in place. Left out when the code has moved since. */
export function codeAround(findings, linesOf) {
  const out = {};
  for (const e of findings.flatMap((f) => f.evidence)) {
    const lines = linesOf(e.path);
    if (!lines || lines.slice(e.startLine - 1, e.endLine).join('\n') !== e.snippet) continue;
    const from = Math.max(1, e.startLine - CONTEXT_LINES);
    out[`${e.path}:${e.startLine}-${e.endLine}`] = { from, lines: lines.slice(from - 1, e.endLine + CONTEXT_LINES).map((l) => l.trimEnd().slice(0, 300)) };
  }
  return out;
}
