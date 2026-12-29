// Secret redaction for stored evidence snippets. Ported from src/lib/repo/redact.ts.
// Line count is preserved exactly so line numbers stay valid; values are never returned.

export const REDACTED = '[REDACTED_SECRET]';

const blank = (match) => REDACTED + '\n'.repeat(match.split('\n').length - 1);

const RULES = [
  { pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/g, replace: blank },
  { pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, replace: blank },
  { pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g, replace: blank },
  { pattern: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g, replace: blank },
  { pattern: /\b(?:sk|rk)_live_[A-Za-z0-9]{10,}\b/g, replace: blank },
  { pattern: /\bsk-[A-Za-z0-9_-]{20,}/g, replace: blank },
  { pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g, replace: blank },
  { pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g, replace: blank },
  { pattern: /\b(?:npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|ya29\.[A-Za-z0-9_-]{20,}|whsec_[A-Za-z0-9]{16,}|hf_[A-Za-z0-9]{30,})/g, replace: blank },
  { pattern: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+/g, replace: blank },
  {
    // Credentials in a URL: postgres://app:hunter2@host → the user and host stay readable.
    pattern: /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@"'`]+:)([^\s@/"'`$<{]{3,})@/gi,
    replace: (match, prefix) => `${prefix}${REDACTED}@`,
  },
  {
    // Unquoted env, Dockerfile or YAML style: DB_PASSWORD=hunter2hunter2. The value must hold a digit, so constants stay.
    pattern: /^([+\- ]?\s*(?:-\s+|export\s+|ENV\s+|ARG\s+)?[A-Za-z0-9_]*(?:password|passwd|secret|api_?key|token|private_key|access_key|_pass)[A-Za-z0-9_]*\s*[=:]\s*)(?=[^\s]*\d)([A-Za-z0-9+/=_!@#%^&*-]{8,})[ \t]*$/gim,
    replace: (match, prefix) => `${prefix}${REDACTED}`,
  },
  { pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, replace: blank },
  {
    // `apiKey = "…"`, `CLIENT_SECRET: '…'`, `"password": "…"` — key name kept, value replaced.
    pattern: /([A-Za-z0-9_]*(?:password|passwd|secret|api[_-]?key|token)[A-Za-z0-9_]*["']?\s*[:=]\s*)(["'`])([^"'`\s$]{8,})\2/gi,
    replace: (match, prefix, quote, value) => (value === REDACTED ? match : `${prefix}${quote}${REDACTED}${quote}`),
  },
];

/** Replaces likely secrets with [REDACTED_SECRET], keeping the line count. */
export function redactSecrets(text) {
  let count = 0;
  let out = String(text ?? '');
  for (const rule of RULES) {
    out = out.replace(rule.pattern, (match, ...rest) => {
      const groups = rest.slice(0, -2).map((g) => (typeof g === 'string' ? g : ''));
      const replaced = rule.replace(match, ...groups);
      if (replaced !== match) count += 1;
      return replaced;
    });
  }
  return { text: out, count };
}
