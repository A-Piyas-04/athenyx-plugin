# Athenyx

An independent engineering review board for your codebase, inside the AI coding tool you already use. Type `/athenyx` and up to nine specialist reviewers — architecture, security, data integrity, reliability, testing, product/UX, DevOps, algorithms and code quality, plus an AI/ML auditor when it's relevant — review your code. Every claim must quote your code; an Evidence Arbiter checks each quote against your files and drops the ones it can't match. You get one self-contained HTML report with fix options, a decision ledger and an advisory release verdict.

- **No API keys, no accounts, no GitHub app.** It uses the AI you're already running (Claude Code, Codex, Cursor, Antigravity, Copilot, Gemini CLI, Windsurf…).
- **Lightweight.** A small Node CLI decides what to read before the AI starts, so the AI reads line ranges, not your whole repository, and never writes HTML. The nine specialists are lenses applied in one pass, not nine agents.
- **Evidence or nothing.** Snippets in the report are copied from your files by code, never from the AI. "Resolved" is only accepted when the cited code changed or the fix is cited.
- **Advises, never acts.** It doesn't edit, commit, run, install or test your code.

![Overview](docs/screenshots/overview.png)

## Install

Pick one. All three use the same files from this repository.

**Any agent, one command** (the open [skills](https://github.com/vercel-labs/skills) installer, ~80 agents):

```sh
npx skills add A-Piyas-04/athenyx-plugin     # asks which agents
npx skills add A-Piyas-04/athenyx-plugin -g -a claude-code -a codex -a cursor -a antigravity
```

**With npm** (works without a marketplace, and offline after install):

```sh
npx athenyx install all          # Claude Code + Codex/Cursor/Copilot/Gemini CLI/Windsurf + Antigravity
npx athenyx install claude       # or: agents · antigravity · gemini   (add --project for this repo only)
```

**From your tool's own marketplace:**

| Tool | Install | Then type |
|---|---|---|
| Claude Code | `claude plugin install athenyx --marketplace A-Piyas-04/athenyx-plugin` | `/athenyx:athenyx` |
| Codex | `codex plugin marketplace add A-Piyas-04/athenyx-plugin`, then `/plugins` | `$athenyx` |
| Cursor | `cursor-agent plugin marketplace add https://github.com/A-Piyas-04/athenyx-plugin`, then `/plugin` | `/athenyx` |
| Antigravity | `agy plugin install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |
| Gemini CLI | `gemini extensions install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |
| GitHub Copilot | `copilot plugin install A-Piyas-04/athenyx-plugin` (VS Code: "Chat: Install Plugin from Source") | `/athenyx` |
| Windsurf / Devin | `devin plugins install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |

Skills installed with `npx skills` or `npx athenyx install` are invoked as plain `/athenyx` in Claude Code too. Codex plugins don't load in Codex's IDE extension — use `npx skills add … -a codex` there. Needs **Node.js 18+**; git is optional (without it, reviews aren't tied to a commit and `changes` is unavailable).

## Use

| Type | What happens |
|---|---|
| `/athenyx` | Project Health: the most important risks across the codebase |
| `/athenyx changes` | Latest Changes: everything since the last Athenyx run (or your main branch), uncommitted edits included, plus the code that calls what changed |
| `/athenyx ask "Is authorization consistent?"` | A grounded answer with `file:line` references |
| `/athenyx proposal "Move sessions to Redis"` | A critical review of an idea before you build it |
| `/athenyx issue "Totals are off by a cent"` | Ranked plausible causes, each with a check — never a fake reproduction |
| `/athenyx release` | Release Gate: advisory Go / Conditional Go / No-Go. Fixed rules cap it — an open critical finding is always No-Go |
| `/athenyx recheck [ATX-003]` | Re-checks findings against your current code |
| `/athenyx decide ATX-003 2 "why"` | Records a decision for fix option 2 |
| `/athenyx status ATX-003 accepted "why"` | `accepted`, `dismissed`, `resolved` (marked "by you, not verified"), `open`, `in-progress` |
| `/athenyx list` | Open findings, decisions and reports |

Choose the board: `--all` seats all nine specialists, `--personas security,data` picks them, `--depth quick|standard|deep` sets how much code is read. By default Athenyx seats every specialist your code gives a reason to (3–5).

## The report

Every run writes a new file — nothing is overwritten:

```
athenyx-reports/athenyx-health-2026-11-27_14-03-22-1a2b3c4.html
athenyx-reports/index.html          ← every report, newest first
.athenyx/ledger.json                ← findings (stable ATX ids), statuses, re-checks, decisions
```

Open the HTML in any browser. It works offline and loads nothing from the internet. Four views, each answering one question:

| View | Shows |
|---|---|
| Summary | How bad is it: a one-line verdict, the board's summary, a skyline with one bar per finding (taller is more severe), the one finding to fix first, and the rest as a list. A release review leads with a large Go / Conditional go / No-Go and a what-if panel: tick the blockers you will fix and the verdict is recomputed with the release rules. Ask, proposal and issue reviews lead with your question and the answer |
| Findings | Every finding across runs, in a list next to its detail: what is wrong, why it matters, the cited code with line numbers, the recommended fix (other options folded below), copy-ready commands and history |
| Decisions | What you chose, why, and what you ruled out |
| How it was reviewed | Each specialist's stance and statement, where the Evidence Arbiter's proposed findings went, the line budget, and a code map with every finding placed at its line |

![A finding with its code and recommended fix](docs/screenshots/review.png)

Add `athenyx-reports/` and `.athenyx/` to `.gitignore`, or commit `.athenyx/ledger.json` to share findings and decisions with your team.

## How it stays cheap

```
/athenyx
  1. athenyx scan   — maps the repo, finds hotspots with ~40 cheap pattern checks, seats the lenses,
                      and prints a brief: which line ranges to read and why, the lenses, the JSON format
  2. the AI         — reads only those ranges, applies every lens once, writes .athenyx/findings.json
  3. athenyx build  — checks every quote against your files, merges duplicates, links repeats to the
                      ledger, caps the release verdict, writes the HTML
```

The AI never reads your whole repository, never re-reads a file per specialist, and never writes the report. Reading budgets are about 900 / 2,200 / 4,500 lines for quick / standard / deep.

**Measured:** a standard Project Health review of a 22-file Next.js + Prisma app in Claude Code (Opus 5.5) took about 5 minutes and 22 turns, created ~63k tokens of context and wrote ~32k output tokens (17k of them thinking); all 12 findings' citations passed the Evidence Arbiter. The plugin adds ~160 tokens to every session (its slash-menu entry) and ~1.4k when you invoke it. On a smaller plan, use `--depth quick`, or `/athenyx changes` after the first full review.

## What leaves your machine

Only what your AI tool already sends to its own model: the brief and the line ranges the agent reads. Athenyx makes no network requests. Secret files (`.env`, keys, credentials) are never read, and anything that looks like a credential is redacted in stored snippets.

## Limitations

Reviews are advisory. Athenyx can miss defects and raise false alarms; it reads code, it doesn't run it. Hotspot detection is tuned for JavaScript/TypeScript (React, Next.js, Node); other languages get the same review process with fewer hints. You decide what to change and when to ship.

## Develop

```sh
node test/run.mjs                                  # tests (Node 18+, no dependencies)
claude --plugin-dir .                              # try it in Claude Code
node skills/athenyx/scripts/athenyx.mjs help       # the CLI on its own
```

`skills/athenyx/` is the whole product (an [Agent Skill](https://agentskills.io)): `SKILL.md`, the CLI in `scripts/`, the report template in `assets/`, and reference notes. The manifests around it (`.claude-plugin/`, `plugin.json`, `.antigravity-plugin/`, `gemini-extension.json`) all point at that one folder.

MIT licensed. Icons: [Lucide](https://lucide.dev) (ISC).
