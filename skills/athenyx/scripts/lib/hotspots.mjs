// Deterministic hotspot scan: cheap pattern checks that point each lens at the
// lines worth reading. A hotspot is a reason to LOOK, never a finding by itself.
import { basename, dirname } from 'node:path';
import { isGenerated, isTestPath } from './files.mjs';
import { isCodePath } from './map.mjs';

const MONEY = /\b(amount|price|total|balance|cost|fee|cents?|currency|payment|charge|invoice|split|share|refund|payout|salary|tax|subtotal|wallet)\w*/i;
const TIMEOUT_MARKERS = /\b(signal|AbortController|AbortSignal|deadline)\b|timeout/i;
const PAYMENT_WORDS = /\b(payment|charge|stripe|paypal|invoice|payout|refund|transfer|checkout)\w*/i;
const IDEMPOTENCY = /idempoten/i;
const PENDING_MARKERS = /\b(disabled|isPending|pending|isSubmitting|submitting|loading|isLoading|useFormStatus|useTransition|aria-busy)\b/;
const AUTH_MARKERS = /\b(get(Server)?Session\w*|getCurrentUser|currentUser|getUser|requireUser|requireAuth|requireSession|withAuth|verifyToken|isAuthenticated|login_required|authenticate\w*|useSession|current_user|PreAuthorize|RolesAllowed|AuthenticationPrincipal)\b|\bauth\(\)|\bauth\.(getUser|getSession|protect)|req\.user|request\.user|session\.user|Auth::|->user\(\)|\[Authorize|before_action\s+:auth/;
const OWNER_MARKERS = /\b(userId|ownerId|authorId|user_id|owner_id|owner|members?|groupId|teamId|orgId|organizationId|tenantId|accountId|createdBy|current_user)\b|session\.user|req\.user|request\.user|->user\(\)|Auth::/;
const BY_ID_ACCESS = /\.(findUnique|findFirst|findOne|update|delete|upsert|findById|findByIdAndUpdate|findByIdAndDelete|deleteOne|updateOne|get_object_or_404|get|find_by|FindAsync|deleteById)\s*\(|\bget_object_or_404\(|::(find|findOrFail|destroy)\(/;
const LOOP = /\bfor\s*\(|\bwhile\s*\(|\.(forEach|map|flatMap|reduce)\s*\(|^\s*for\s+\w+(\s*,\s*\w+)?\s+in\s+|\bfor\s+(const|let|var)\s+\w+\s+of\b/;
const ROUTE_FILE = /(^|\/)(app\/(.+\/)?route\.(t|j)sx?|pages\/api\/.+\.(t|j)sx?|api\/.+\.(t|j)s|routes?\/.+\.(t|j)s|controllers?\/.+\.(t|j)s|[^/]+\.controller\.(t|j)s|views\.py|(routers?|routes|endpoints)\/.+\.py|handlers?\/.+\.(t|j)s|server\/.+\.(t|j)s|handlers?\/.+\.go|[^/]*(Controller|Resource)\.(java|kt|cs|php)|controllers\/.+\.rb)$/;
const SECRET_ASSIGNMENT = /[A-Za-z0-9_]*(?:password|passwd|secret|api[_-]?key|token)[A-Za-z0-9_]*["']?\s*[:=]\s*(["'])[^"'\s]{8,}\1/i;
const SQL = String.raw`(?:SELECT\s.+?\sFROM|INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM)\b`;
/** SQL text glued to a value: "… " + id, "… " . $id, f"… {id}", $"… {id}", "… $id", Sprintf("… %s"). A numbered placeholder ($1) is the safe way and does not count. */
const SQL_GLUED = new RegExp(
  String.raw`["']\s*${SQL}[^"']*["']\s*(?:\+|\.\s*\$|%\s*[\w(])|\bf["']+\s*${SQL}[^"']*\{|\$@?"\s*${SQL}[^"]*\{|"\s*${SQL}[^"]*\$\{?[A-Za-z_]|[Ss]printf\(\s*["\`]\s*${SQL}[^"\`]*%[sv]`,
  'i',
);
const PY = /\.py$/;
const GO = /\.go$/;
const NATIVE = /\.(c|cc|cpp|h|hpp)$/;
const CONFIG_FILE = /\.config\.\w+$|(^|\/)[\w.-]*(rc|config)\.(js|ts|json|cjs|mjs)$/;
const PLACEHOLDER_VALUE = /(example|changeme|placeholder|your[_-]|xxx|dummy|test|sample|<|\$\{|process\.env)/i;

/** Line rules: { id, persona, label, weight, re, only? (path filter), when?(line, ctx) }. */
const LINE_RULES = [
  // security
  { id: 'raw-html', persona: 'security', weight: 2, label: 'Raw HTML injection point', re: /dangerouslySetInnerHTML|\.innerHTML\s*=|v-html=|\{@html\b|\|\s*safe\b|mark_safe\(|\{!!|\.html_safe\b|Html\.Raw\(|\becho\s+[^;]*\$_(GET|POST|REQUEST)/ },
  { id: 'eval', persona: 'security', weight: 3, label: 'Dynamic code evaluation', re: /\beval\s*\(|new Function\s*\(/ },
  { id: 'exec', persona: 'security', weight: 2, label: 'Shell command execution', re: /\bchild_process\b|\bexecSync\s*\(|(?<![.\w])exec\s*\(\s*[`'"]|subprocess\.(run|call|Popen)\(|os\.system\(|\bexec\.Command\(|Runtime\.getRuntime\(\)\.exec|\b(shell_exec|passthru|proc_open)\s*\(|Process\.Start\(/ },
  { id: 'exec-shell', persona: 'security', weight: 3, label: 'Command run through a shell', re: /\bshell\s*[=:]\s*[Tt]rue\b/ },
  { id: 'sql-interp', persona: 'security', weight: 3, label: 'SQL built from interpolated input', re: /\$queryRawUnsafe|\$executeRawUnsafe|\b(query|execute|raw)\s*\(\s*`[^`]*\$\{|\.execute\(\s*f["']|cursor\.execute\([^)]*%\s*\(|FromSqlRaw\(\s*\$/ },
  { id: 'sql-glued', persona: 'security', weight: 3, label: 'SQL built by joining strings', re: SQL_GLUED },
  { id: 'deserialize', persona: 'security', weight: 3, label: 'Unsafe deserialization', re: /\bpickle\.loads?\(|\bmarshal\.loads\(|\byaml\.load\((?!.*Safe)|\bunserialize\s*\(|\bObjectInputStream\s*\(|\bBinaryFormatter\b|\bMarshal\.load\b/ },
  { id: 'mass-assign', persona: 'security', weight: 2, label: 'Request body written straight to a record', re: /\.permit!|(create|update|fill)\(\s*\$request->all\(\)|\.(create|insertOne|insert|update\w*|findByIdAndUpdate|findOneAndUpdate)\([^)]*\breq\.body\b\s*[,})]/ },
  { id: 'path-input', persona: 'security', weight: 3, label: 'File path taken from the request', re: /\b(readFile\w*|sendFile|createReadStream|unlink\w*|open|send_file|file_get_contents)\s*\([^)]*(\breq(uest)?\.(query|params|body|args|GET|files)|\$_(GET|POST|REQUEST))/ },
  { id: 'open-redirect', persona: 'security', weight: 2, label: 'Redirect target taken from the request', re: /\bredirect\(\s*(req(uest)?\.(query|body|params|args|GET)|\$_(GET|REQUEST))/ },
  { id: 'csrf-off', persona: 'security', weight: 2, label: 'CSRF protection turned off', re: /csrf\(\)\s*\.disable\(|csrf\s*->\s*csrf\.disable|csrf_exempt|AbstractHttpConfigurer::disable|skip_before_action\s+:verify_authenticity_token/ },
  { id: 'debug-on', persona: 'security', weight: 2, label: 'Debug mode switched on in code', re: /\bDEBUG\s*=\s*True\b|\.run\([^)]*debug\s*=\s*True/, only: PY },
  { id: 'public-secret', persona: 'security', weight: 3, label: 'Secret name in a variable that is bundled into the browser', re: /\b(NEXT_PUBLIC|VITE|REACT_APP|EXPO_PUBLIC|NUXT_PUBLIC)_\w*(SECRET|PRIVATE|SERVICE_ROLE|PASSWORD)\w*/ },
  { id: 'jwt-unverified', persona: 'security', weight: 2, label: 'Token decoded: is its signature verified?', re: /\bjwt\.decode\(|\bjwtDecode\(|\bjwt_decode\(|verify_signature["']?\s*:\s*False/ },
  { id: 'token-storage', persona: 'security', weight: 2, label: 'Session token kept in browser storage', re: /(localStorage|sessionStorage)\.setItem\(\s*['"`][^'"`]*(token|jwt|auth|session)/i },
  { id: 'buffer', persona: 'security', weight: 2, label: 'Unbounded copy into a buffer', re: /\b(strcpy|strcat|sprintf|gets)\s*\(/, only: NATIVE },
  { id: 'weak-random', persona: 'security', weight: 2, label: 'Math.random used for a secret value', re: /Math\.random\(\)/, when: (l) => /token|secret|password|nonce|salt|session|otp|key\b|code\b/i.test(l) },
  { id: 'weak-hash', persona: 'security', weight: 2, label: 'Weak hash algorithm', re: /createHash\(\s*['"](md5|sha1)['"]|hashlib\.(md5|sha1)\(|getInstance\(\s*"(MD5|SHA-?1)"|\b(MD5|SHA1)\.Create\(|\b(md5|sha1)\.(New|Sum)\(|(?<![\w.>:$])(md5|sha1)\s*\(\s*\$/ },
  { id: 'cors-any', persona: 'security', weight: 2, label: 'Permissive CORS', re: /origin\s*:\s*['"]\*['"]|Access-Control-Allow-Origin['"]?\s*[,:]\s*['"]\*['"]|\bcors\(\s*\)|allow_origins\s*=\s*\[\s*["']\*|AllowAnyOrigin\(|AllowAllOrigins|@CrossOrigin\s*(\(\s*\))?\s*$|CORS_(ORIGIN_)?ALLOW_ALL/ },
  { id: 'tls-off', persona: 'security', weight: 3, label: 'Signature or TLS verification disabled', re: /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|algorithms?\s*:\s*\[?\s*['"]none['"]|NODE_TLS_REJECT_UNAUTHORIZED|InsecureSkipVerify\s*:\s*true|CURLOPT_SSL_VERIFYPEER\s*(,|=>)\s*(false|0)|DangerousAcceptAnyServerCertificate/ },
  { id: 'hardcoded-secret', persona: 'security', weight: 3, label: 'Hard-coded credential', re: SECRET_ASSIGNMENT, when: (l, ctx) => !ctx.isTest && !PLACEHOLDER_VALUE.test(l) },
  { id: 'log-secret', persona: 'devops', weight: 2, label: 'Sensitive value may be logged', re: /console\.(log|info|debug)\([^)]*\b(token|password|secret|apiKey|authorization)\b/i },
  // data integrity
  { id: 'float-money', persona: 'data_integrity', weight: 3, label: 'Floating-point arithmetic on money', re: /\btoFixed\s*\(|\bparseFloat\s*\(|Math\.round\s*\([^)]*\*\s*100/, when: (l) => MONEY.test(l) },
  { id: 'float-money-schema', persona: 'data_integrity', weight: 3, label: 'Money stored as a float', re: /\b(amount|price|total|balance|cost|fee)\w*\s+(Float|float|real|double)\b/i, when: (_l, ctx) => /\.(prisma|sql)$|models?\.py$|schema\./.test(ctx.path) },
  { id: 'rmw-counter', persona: 'data_integrity', weight: 2, label: 'Read-modify-write on a shared counter', re: /\b(balance|stock|quantity|inventory|credits?)\s*[+-]=|\b(balance|stock|quantity|credits?)\s*:\s*\w+\.(balance|stock|quantity|credits?)\s*[+-]/i },
  // reliability
  { id: 'net-no-timeout', persona: 'reliability', weight: 2, label: 'Network call without a timeout', re: /\bfetch\s*\(|\baxios(\.(get|post|put|patch|delete|request))?\s*\(|\bgot\s*\(|requests\.(get|post|put|delete|patch)\(|\bhttp\.(Get|Post|ListenAndServe\w*|DefaultClient)\b|\bcurl_exec\(|new RestTemplate\(\s*\)/, when: (_l, ctx) => !ctx.hasTimeout && !ctx.isTest },
  { id: 'retry', persona: 'reliability', weight: 2, label: 'Retry loop: is the retried call idempotent?', re: /\bretr(y|ies|ying)\b|\battempts?\s*[<+]=?|for\s*\(\s*let\s+attempt/i, when: (l, ctx) => !CONFIG_FILE.test(ctx.path) && !/^\s*(import|from|using|use|package|require)\b/.test(l) },
  { id: 'swallowed-error', persona: 'reliability', weight: 1, label: 'Error swallowed silently', re: /catch\s*(\(\s*\w*\s*\))?\s*\{\s*\}|except\s*:\s*pass|except\s+\w+\s*:\s*pass|^\s*except\b.*:\s*$|\bcatch\s*(\([^)]*\))?\s*\{\s*$/, when: (l, ctx) => (/^\s*except\b.*:\s*$/.test(l) ? /^pass\b/.test(ctx.next) : /\{\s*$/.test(l) ? ctx.next.startsWith('}') : true) },
  { id: 'printed-error', persona: 'reliability', weight: 1, label: 'Exception printed, then ignored', re: /\.printStackTrace\(\s*\)/ },
  { id: 'ignored-error', persona: 'reliability', weight: 1, label: 'Returned error ignored', re: /^\s*(\w+\s*,\s*)?_\s*:?=\s*[\w.]+\(/, only: GO },
  { id: 'unbounded-query', persona: 'reliability', weight: 1, label: 'Query with no limit', re: /\.findMany\(\s*\)|\.find\(\s*\{\s*\}\s*\)|SELECT \* FROM \w+\s*;?\s*["'`]/i },
  { id: 'n-plus-1', persona: 'reliability', weight: 2, label: 'Query or request inside a loop (N+1)', re: /await\s+[\w.]*\.(find\w*|get\w*|query|select|fetch\w*|load\w*|count)\s*\(|await\s+fetch\(/, when: (_l, ctx) => ctx.inLoop },
  { id: 'n-plus-1-sync', persona: 'reliability', weight: 2, label: 'Query inside a loop (N+1)', re: /\.objects\.(get|filter|all)\(|\b(findById|find_by\w*|FindAsync)\(|::(find|where)\(|\.(Query|QueryRow|Exec)(Context)?\(|\bcursor\.execute\(/, only: /\.(py|rb|php|java|kt|cs|go)$/, when: (_l, ctx) => ctx.inLoop },
  { id: 'unbounded-loop', persona: 'reliability', weight: 1, label: 'Unbounded loop or timer', re: /setInterval\s*\(|while\s*\(\s*true\s*\)|while True:/ },
  // quality
  { id: 'todo', persona: 'quality', weight: 1, label: 'Unfinished-work marker', re: /\b(TODO|FIXME|HACK|XXX)\b|\b(todo|unimplemented)!\(|raise NotImplementedError|new NotImplementedException/, when: (_l, ctx) => !ctx.isTest },
  { id: 'mutable-default', persona: 'quality', weight: 1, label: 'Mutable default argument is shared between calls', re: /^\s*(async\s+)?def \w+\([^)]*=\s*(\[\s*\]|\{\s*\})/, only: PY },
  { id: 'focused-test', persona: 'quality', weight: 2, label: 'Skipped or focused test', re: /\b(it|test|describe)\.(only|skip)\s*\(|\bxit\s*\(|@pytest\.mark\.skip|@(Disabled|Ignore)\b|\[Fact\(Skip|\bt\.Skip\(|#\[ignore\]/, when: (_l, ctx) => ctx.isTest },
  // product & ux
  { id: 'img-no-alt', persona: 'product_ux', weight: 1, label: 'Image without alt text', re: /<img\b(?![^>]*\balt=)/ },
  { id: 'click-div', persona: 'product_ux', weight: 1, label: "Clickable element that isn't a button", re: /<(div|span|li)\b[^>]*\bonClick=/ },
  { id: 'form-no-pending', persona: 'product_ux', weight: 2, label: 'Form without a pending/disabled state', re: /onSubmit=|<form\b/, when: (_l, ctx) => !ctx.hasPending },
  // devops
  { id: 'docker-unpinned', persona: 'devops', weight: 1, label: 'Unpinned base image', re: /^FROM\s+(\S+:latest|[^:\s@]+)\s*(AS\s+\w+)?\s*$/i, when: (_l, ctx) => /(^|\/)Dockerfile[^/]*$/.test(ctx.path) },
  { id: 'migrate-at-startup', persona: 'devops', weight: 2, label: 'Schema changes applied at startup', re: /prisma migrate deploy|\.migrate\(\)|sequelize\.sync\(|synchronize\s*:\s*true|db\.create_all\(/ },
  // algorithms
  { id: 'lookup-in-loop', persona: 'algorithms', weight: 2, label: 'Linear lookup inside a loop', re: /\.(find|filter|some|every|includes|indexOf|findIndex)\s*\(/, when: (_l, ctx) => ctx.inLoop },
  { id: 'sort-in-loop', persona: 'algorithms', weight: 1, label: 'Sort inside a loop', re: /\.sort\s*\(/, when: (_l, ctx) => ctx.inLoop },
  { id: 'json-clone', persona: 'algorithms', weight: 1, label: 'Deep clone via JSON round-trip', re: /JSON\.parse\s*\(\s*JSON\.stringify/ },
  // ai/ml
  { id: 'model-call', persona: 'ai_ml', weight: 2, label: 'Model call', re: /chat\.completions\.create|messages\.create\(|generateText\(|streamText\(|generateObject\(|generateContent\(|new OpenAI\(|new Anthropic\(|ChatOpenAI|ChatAnthropic/ },
  { id: 'prompt-interp', persona: 'ai_ml', weight: 2, label: 'Prompt built from interpolated input', re: /(prompt|system|instructions?|content)\s*[:=]\s*`[^`]*\$\{/i, when: (_l, ctx) => ctx.aiFile },
  { id: 'model-output-parse', persona: 'ai_ml', weight: 2, label: 'Model output parsed without validation', re: /JSON\.parse\(\s*[\w.?]*(completion|response|content|output|text|message|choices)/i, when: (_l, ctx) => ctx.aiFile },
  { id: 'ai-browser-key', persona: 'ai_ml', weight: 3, label: 'Model API key used in the browser', re: /dangerouslyAllowBrowser\s*:\s*true/ },
];

/** CI workflows are part of the attack surface: they run with repository secrets. */
const WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const WORKFLOW_RULES = [
  { id: 'gha-injection', persona: 'security', weight: 3, label: 'Workflow puts untrusted text (title, body, branch name) into a script', re: /\$\{\{\s*github\.(event\.[\w.]*\.(title|body|message|ref|label)|head_ref)\b/, when: (_l, ctx) => ctx.inRun },
  { id: 'gha-pr-target', persona: 'security', weight: 2, label: 'pull_request_target runs with secrets for outside pull requests', re: /^\s*-?\s*pull_request_target\b|^\s*["']?on["']?\s*:.*\bpull_request_target\b/ },
  { id: 'gha-unpinned', persona: 'devops', weight: 1, label: 'Third-party action not pinned to a commit', re: /uses:\s*(?!actions\/|github\/|\.\/)[\w.-]+\/[\w./-]+@(?![0-9a-f]{40}\b)/ },
];

const indentOf = (line) => /^\s*/.exec(line)[0].replace(/\t/g, '  ').length;

/** True when a loop header with smaller indentation opens within the 8 lines above. */
function insideLoop(lines, i) {
  const own = indentOf(lines[i]);
  for (let j = i - 1; j >= Math.max(0, i - 8); j -= 1) {
    if (LOOP.test(lines[j]) && indentOf(lines[j]) <= own) return true;
  }
  return LOOP.test(lines[i]) && /\.(find|filter|some|includes|indexOf)\s*\(.*\.(find|filter|some|includes|indexOf)\s*\(/.test(lines[i]);
}

const indentStyleComment = /\.(py|rb|php|sh|bash|r|exs?|ya?ml)$/i;
/** A line that is only a comment says nothing about behaviour (TODO markers are the exception). */
const isComment = (line, path) => /^\s*(\/\/|\/\*|\*(?!\w)|<!--)/.test(line) || (indentStyleComment.test(path) && /^\s*#/.test(line));

const DEFINITION = /^\s*(?:(?:export|default|public|private|protected|internal|static|async|pub(?:\([^)]*\))?|override|final|abstract|virtual|unsafe|const)\s+)*(?:(?:function\*?|def|fn|func|fun|sub)\b|(?:const|let|var)\s+\w+\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*(?::\s*[^=]+)?=>))|^\s*(?:(?:public|private|protected|internal|static|final|async|override|virtual)\s+)+[\w<>[\],.? ]+\s\w+\s*\(|^\s*[\w$]+(?:\.[\w$]+)+\s*=\s*function\b/;

/** The longest function in a file: in a big module that is the part worth reading, not the imports on line 1. */
export function longestDefinition(lines) {
  let best = null;
  const open = []; // definitions whose body we are still inside, innermost last
  const close = (indent, end) => {
    while (open.length && open[open.length - 1].indent >= indent) {
      const d = open.pop();
      if (!best || end - d.line + 1 > best.length) best = { line: d.line, length: end - d.line + 1 };
    }
  };
  lines.forEach((l, i) => {
    // Blank lines, closing brackets and continued signatures don't end a body; anything else at the same depth does.
    if (l.trim() === '' || /^\s*[)\]}{]/.test(l) || isComment(l, '')) return;
    close(indentOf(l), i);
    if (DEFINITION.test(l)) open.push({ line: i + 1, indent: indentOf(l) });
  });
  close(-1, lines.length);
  return best;
}

const ENV_USE = /process\.env\.([A-Z][A-Z0-9_]*)|process\.env\[\s*['"]([A-Z][A-Z0-9_]*)['"]\s*\]|import\.meta\.env\.([A-Z][A-Z0-9_]*)|os\.environ(?:\.get)?\(?\[?\s*['"]([A-Z][A-Z0-9_]*)['"]|(?:os\.getenv|os\.Getenv|System\.getenv|\benv|ENV\.fetch)\(\s*['"]([A-Z][A-Z0-9_]*)['"]|\bENV\[\s*['"]([A-Z][A-Z0-9_]*)['"]/g;
const ENV_BUILTIN = new Set(['NODE_ENV', 'PORT', 'HOME', 'PATH', 'CI', 'TZ', 'PWD', 'HOSTNAME', 'VERCEL', 'VERCEL_ENV', 'VERCEL_URL', 'NEXT_RUNTIME', 'DEBUG']);

/** In a workflow: is this line part of a `run:` script (where an expression becomes shell code)? */
function insideRun(lines, i) {
  if (/^\s*-?\s*run:/.test(lines[i])) return true;
  const own = indentOf(lines[i]);
  for (let j = i - 1; j >= 0; j -= 1) if (lines[j].trim() !== '' && indentOf(lines[j]) < own) return /^\s*-?\s*run:/.test(lines[j]);
  return false;
}

const MAX_PER_RULE_PER_FILE = 3;
const MAX_HITS = 600;
const MAX_LARGE_FILES = 6;

/**
 * Scans readable files. Returns { hits, fileLines, envVars, project } where each
 * hit is { persona, rule, label, path, line, weight } (path null = project level).
 */
export function scanHotspots(files, reader, map) {
  const hits = [];
  const fileLines = new Map();
  const envUses = new Map(); // name -> { path, line }
  const paths = new Set(files.map((f) => f.path));
  const scannable = files.filter((f) => isCodePath(f.path) || /(^|\/)Dockerfile[^/]*$/.test(f.path) || /\.(prisma|sql)$/.test(f.path) || WORKFLOW_FILE.test(f.path));
  const large = [];
  const generated = new Set();

  for (const { path } of scannable) {
    const lines = reader.lines(path);
    if (!lines) continue;
    fileLines.set(path, lines.length);
    if (isGenerated(lines)) {
      generated.add(path);
      continue;
    }
    const text = lines.join('\n');
    const ctx = {
      path,
      isTest: isTestPath(path),
      hasTimeout: TIMEOUT_MARKERS.test(text),
      hasPending: PENDING_MARKERS.test(text),
      aiFile: /openai|anthropic|@ai-sdk|langchain|generativeai|genai|ollama|completions|llm/i.test(text),
      inLoop: false,
      next: '',
    };
    const rules = WORKFLOW_FILE.test(path) ? WORKFLOW_RULES : LINE_RULES;
    const perRule = new Map();
    const push = (rule, line, label = rule.label, weight = rule.weight) => {
      const n = perRule.get(rule.id) ?? 0;
      if (n >= MAX_PER_RULE_PER_FILE) return;
      perRule.set(rule.id, n + 1);
      hits.push({ persona: rule.persona, rule: rule.id, label, path, line, weight });
    };

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.length > 2000) continue; // minified or generated; never worth matching
      ctx.inLoop = false;
      ctx.next = (lines[i + 1] ?? '').trim();
      const comment = isComment(line, path);
      let loopChecked = false;
      for (const rule of rules) {
        if (comment && rule.id !== 'todo') continue;
        if (rule.only && !rule.only.test(path)) continue;
        if (!rule.re.test(line)) continue;
        if (rule.when) {
          if (!loopChecked && (rule.id.startsWith('n-plus-1') || rule.id === 'lookup-in-loop' || rule.id === 'sort-in-loop')) {
            ctx.inLoop = insideLoop(lines, i);
            loopChecked = true;
          }
          if (rule.id === 'gha-injection') ctx.inRun = insideRun(lines, i);
          if (!rule.when(line, ctx)) continue;
        }
        if (ctx.isTest && rule.id !== 'focused-test' && rule.persona !== 'quality') continue;
        let label = rule.label;
        let weight = rule.weight;
        if (rule.id === 'retry' && PAYMENT_WORDS.test(lines.slice(Math.max(0, i - 25), i + 25).join('\n')) && !IDEMPOTENCY.test(text)) {
          label = 'Retry around a payment/charge with no idempotency key';
          weight = 3;
        }
        push(rule, i + 1, label, weight);
      }
      if (!ctx.isTest) {
        for (const m of line.matchAll(ENV_USE)) {
          const name = m.slice(1).find(Boolean);
          if (name && !ENV_BUILTIN.has(name) && !envUses.has(name)) envUses.set(name, { path, line: i + 1 });
        }
      }
    }

    if (ctx.isTest) continue;

    // Ownership: a route handler that authenticates, then loads/changes a record by id with no owner filter nearby.
    if (ROUTE_FILE.test(path) && AUTH_MARKERS.test(text)) {
      for (let i = 0; i < lines.length; i += 1) {
        if (!BY_ID_ACCESS.test(lines[i])) continue;
        const near = lines.slice(Math.max(0, i - 3), i + 4).join('\n');
        if (!/\bid\b|params|pk\b|_id\b/.test(near) || OWNER_MARKERS.test(near)) continue;
        push({ id: 'ownership', persona: 'security', weight: 3 }, i + 1, 'Record loaded or changed by id after an auth check; ownership not checked nearby');
      }
    }

    // A handler that changes data in a file that never mentions a user or session. Middleware may cover it, so: look.
    if (ROUTE_FILE.test(path) && !AUTH_MARKERS.test(text) && !/webhook|health|login|signin|signup|register|auth/i.test(path)) {
      const at = lines.findIndex((l) => /\b(db|prisma|repo\w*|\w*[Rr]epository|knex|supabase|model|\w*Model)\b.*\.(create|update|delete|upsert|insert|save|remove|destroy)\w*\s*\(/.test(l));
      if (at >= 0) push({ id: 'no-auth', persona: 'security', weight: 2 }, at + 1, 'Handler changes data and this file has no auth check');
    }

    // Several writes in one module with no transaction.
    const writes = [];
    lines.forEach((l, i) => {
      if (/\.(create|update|delete|upsert|createMany|updateMany|deleteMany|insert|save)\s*\(/.test(l) && /\b(db|prisma|tx|knex|repo|repository|model|session|client)\b/i.test(l)) writes.push(i + 1);
    });
    if (writes.length >= 2 && !/\$transaction|\.transaction\(|BEGIN\b|atomic\(|with_transaction|session\.begin/.test(text)) {
      push({ id: 'writes-no-tx', persona: 'data_integrity', weight: 2 }, writes[0], `${writes.length} database writes in one module with no transaction`);
    }

    // Client component that imports server code.
    if (/^\s*['"]use client['"]/m.test(text) && /from\s+['"][^'"]*(prisma|\/db\b|server-only|\/server\/|node:fs|['"]fs['"])/.test(text)) {
      const at = lines.findIndex((l) => /from\s+['"][^'"]*(prisma|\/db\b|server-only|\/server\/|node:fs|['"]fs['"])/.test(l));
      push({ id: 'client-imports-server', persona: 'architecture', weight: 3 }, at + 1, 'Client component imports server-side code');
    }

    // UI module that also talks to the database directly.
    const isUi = /\.(tsx|jsx|vue|svelte)$/.test(path) && /return\s*\(?\s*</.test(text);
    if (isUi && /\b(prisma|db)\.\w+\.(find|create|update|delete)|\bquery\s*\(\s*['"`]\s*(SELECT|INSERT|UPDATE|DELETE)/i.test(text)) {
      const at = lines.findIndex((l) => /\b(prisma|db)\.\w+\.(find|create|update|delete)|\bquery\s*\(/.test(l));
      push({ id: 'ui-data-access', persona: 'architecture', weight: 1 }, at + 1, 'UI component queries the database directly');
      push({ id: 'mixed-concerns', persona: 'code_quality', weight: 1 }, at + 1, 'Rendering and data access mixed in one module');
    }

    // Large modules.
    if (isCodePath(path) && lines.length > 400) {
      const longest = longestDefinition(lines);
      const inside = longest && longest.length >= 40;
      large.push({
        persona: 'code_quality', rule: 'large-file', path, line: inside ? longest.line : 1, span: inside ? Math.min(longest.length, 100) : 40, weight: lines.length > 800 ? 2 : 1,
        label: `Large module (${lines.length} lines)${inside ? `; its longest function is about ${longest.length} lines` : ''}`,
      });
    }
  }
  // The few biggest are enough to judge structure; more would eat the whole reading budget.
  hits.push(...large.sort((a, b) => fileLines.get(b.path) - fileLines.get(a.path)).slice(0, MAX_LARGE_FILES));

  // Env vars the code reads that .env.example doesn't document.
  const template = [...paths].find((p) => /(^|\/)\.env\.(example|sample|template)$/.test(p));
  if (envUses.size > 0) {
    if (template) {
      const documented = new Set((reader.read(template) ?? '').split(/\r?\n/).map((l) => /^\s*#?\s*([A-Z][A-Z0-9_]*)\s*=/.exec(l)?.[1]).filter(Boolean));
      let n = 0;
      for (const [name, at] of envUses) {
        if (documented.has(name) || name.startsWith('NEXT_PUBLIC_VERCEL') || n >= 5) continue;
        n += 1;
        hits.push({ persona: 'devops', rule: 'env-undocumented', label: `${name} is read here but missing from ${basename(template)}`, path: at.path, line: at.line, weight: 1 });
      }
    } else if (envUses.size >= 3) {
      const first = envUses.values().next().value;
      hits.push({ persona: 'devops', rule: 'env-no-template', label: `The code reads ${envUses.size} environment variables but no .env.example documents them`, path: first.path, line: first.line, weight: 2 });
    }
  }

  // Project-level facts.
  if (!map.hasTests) hits.push({ persona: 'quality', rule: 'no-tests', label: 'No automated tests found', path: null, line: null, weight: 3 });
  if (map.ciFiles.length === 0) hits.push({ persona: 'devops', rule: 'no-ci', label: 'No CI configuration found', path: null, line: null, weight: 1 });
  if (map.stack.some((s) => ['kafka', 'rabbitmq', 'bullmq', 'nats'].includes(s))) {
    hits.push({ persona: 'architecture', rule: 'broker', label: 'Message broker in the stack: is the scale there to need it?', path: null, line: null, weight: 1 });
  }

  // Modules with logic but no test that names them (only when the project has tests at all).
  if (map.testFiles.length > 0) {
    const testStems = new Set(map.testFiles.map((t) => basename(t).replace(/\.(test|spec)\.[^.]+$/, '').replace(/^test_|_(test|spec)\.\w+$|\.\w+$/g, '').replace(/(Tests?|IT|Spec)$/, '')));
    const testDirs = new Set(map.testFiles.map((t) => dirname(t)));
    let n = 0;
    for (const { path } of scannable) {
      if (n >= 6 || isTestPath(path) || !/(^|\/)(lib|utils?|services?|server|core|domain|helpers?|Services|Domain)\//.test(path) || !/\.([tj]sx?|py|go|rb|java|kt|cs|php)$/.test(path)) continue;
      if (generated.has(path) || /\.d\.ts$|(^|\/)I[A-Z]\w*\.cs$|package-info\.java$/.test(path) || (path.endsWith('.go') && testDirs.has(dirname(path)))) continue;
      const stem = basename(path).replace(/\.\w+$/, '');
      if (testStems.has(stem) || (fileLines.get(path) ?? 0) < 15) continue;
      n += 1;
      hits.push({ persona: 'quality', rule: 'untested', label: 'No test file covers this module', path, line: 1, weight: 1 });
    }
  }

  // Over the cap, keep the heaviest hits instead of whichever folders come first in the alphabet.
  const top = hits.length > MAX_HITS ? [...hits].sort((a, b) => b.weight - a.weight).slice(0, MAX_HITS) : hits;
  return { hits: top, fileLines, envVars: [...envUses.keys()] };
}

/** Score per persona from hit weights (feeds routing). A rule counts at most 4 times, so one noisy pattern can't seat a lens over a rare serious one. */
export function personaScores(hits) {
  const scores = {};
  const seen = {};
  for (const h of hits) {
    seen[h.rule] = (seen[h.rule] ?? 0) + 1;
    if (seen[h.rule] <= 4) scores[h.persona] = (scores[h.persona] ?? 0) + h.weight;
  }
  return scores;
}
