// `athenyx export` — open findings in formats other tools read:
//   md     paste into a pull request, issue or chat
//   sarif  GitHub code scanning, VS Code's SARIF viewer, most security dashboards (SARIF 2.1.0)
//   json   anything else
import { PERSONAS } from './personas.mjs';
import { AthenyxError, SEVERITIES, VERSION } from './util.mjs';

export const EXPORT_FORMATS = { md: 'md', markdown: 'md', sarif: 'sarif', json: 'json' };
const REPO = 'https://github.com/A-Piyas-04/athenyx-plugin';
const LEVEL = { CRITICAL: 'error', HIGH: 'error', MEDIUM: 'warning', LOW: 'note', INFO: 'note' };
/** GitHub sorts code-scanning alerts by this CVSS-like number. */
const SCORE = { CRITICAL: '9.5', HIGH: '8.0', MEDIUM: '5.5', LOW: '2.5', INFO: '0.0' };
const word = (s) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll('_', ' ');
const place = (e) => `${e.path}:${e.startLine}${e.endLine !== e.startLine ? `-${e.endLine}` : ''}`;
const recommended = (f) => f.options[f.chosenOptionIndex ?? f.recommendation?.optionIndex ?? 0] ?? null;

/** A code fence longer than any run of backticks inside the snippet. */
const fence = (code) => '`'.repeat(Math.max(3, 1 + Math.max(0, ...[...code.matchAll(/`+/g)].map((m) => m[0].length))));

function markdown(findings, { project }) {
  const counts = SEVERITIES.map((s) => [s, findings.filter((f) => f.severity === s).length]).filter(([, n]) => n > 0);
  const out = [`## Athenyx review of ${project}`, '', findings.length ? counts.map(([s, n]) => `**${n}** ${s.toLowerCase()}`).join(', ') : 'No open findings.', ''];
  for (const f of findings) {
    out.push(`<details><summary><b>${word(f.severity)}</b>: ${f.title.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])} (${f.id})</summary>`, '');
    for (const e of f.evidence.slice(0, 3)) {
      const ticks = fence(e.snippet);
      out.push(`\`${place(e)}\``, ticks, e.snippet, ticks, '');
    }
    out.push(f.observation, '', `**Why it matters:** ${f.impact}`, '');
    const fix = recommended(f);
    if (fix) out.push(`**Suggested fix:** ${fix.title}. ${fix.description}`, '');
    out.push('</details>', '');
  }
  out.push(`<sub>Quotes checked against the code by <a href="${REPO}">Athenyx</a>. Advisory only.</sub>`, '');
  return out.join('\n');
}

function sarif(findings) {
  const rules = new Map();
  const results = findings.filter((f) => f.evidence.length > 0).map((f) => {
    const ruleId = `athenyx/${f.persona}/${f.severity.toLowerCase()}`;
    const lens = PERSONAS[f.persona];
    if (!rules.has(ruleId)) {
      rules.set(ruleId, {
        id: ruleId,
        name: `${lens?.short ?? f.persona} (${f.severity.toLowerCase()})`,
        shortDescription: { text: `${lens?.name ?? f.persona}: ${f.severity.toLowerCase()} finding` },
        fullDescription: { text: lens?.focus ?? '' },
        helpUri: REPO,
        defaultConfiguration: { level: LEVEL[f.severity] },
        properties: { tags: [f.persona], ...(f.persona === 'security' ? { 'security-severity': SCORE[f.severity] } : {}) },
      });
    }
    const fix = recommended(f);
    const location = (e) => ({ physicalLocation: { artifactLocation: { uri: e.path.split('/').map(encodeURIComponent).join('/'), uriBaseId: '%SRCROOT%' }, region: { startLine: e.startLine, endLine: e.endLine, snippet: { text: e.snippet } } } });
    return {
      ruleId,
      level: LEVEL[f.severity],
      message: { text: [`${f.id}: ${f.title}`, f.observation, f.impact && `Why it matters: ${f.impact}`, fix && `Suggested fix: ${fix.title}. ${fix.description}`].filter(Boolean).join('\n\n') },
      locations: [location(f.evidence[0])],
      ...(f.evidence.length > 1 ? { relatedLocations: f.evidence.slice(1).map((e, i) => ({ id: i + 1, ...location(e) })) } : {}),
      partialFingerprints: { athenyxId: f.id },
      properties: { severity: f.severity, confidence: f.confidence, classification: f.classification },
    };
  });
  return `${JSON.stringify({
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: 'Athenyx', version: VERSION, informationUri: REPO, rules: [...rules.values()] } },
      results,
    }],
  }, null, 2)}\n`;
}

export function exportFindings(format, findings, meta) {
  const kind = EXPORT_FORMATS[String(format ?? 'md').toLowerCase()];
  if (!kind) throw new AthenyxError(`Unknown format "${format}". Use: md, sarif or json.`);
  if (kind === 'json') return { ext: 'json', text: `${JSON.stringify({ project: meta.project, sha: meta.sha, generator: `Athenyx ${VERSION}`, findings }, null, 2)}\n` };
  return kind === 'md' ? { ext: 'md', text: markdown(findings, meta) } : { ext: 'sarif', text: sarif(findings) };
}
