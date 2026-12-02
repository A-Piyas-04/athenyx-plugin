# Athenyx

An independent engineering review board for your codebase, inside the AI coding tool you already use. Type `/athenyx` and up to nine specialist reviewers — architecture, security, data integrity, reliability, testing, product/UX, DevOps, algorithms and code quality, plus an AI/ML auditor when it's relevant — review your code. Every claim must quote your code; an Evidence Arbiter checks each quote against your files and drops the ones it can't match. You get one self-contained HTML report with fix options, a decision ledger and an advisory release verdict.

- **No API keys, no accounts, no GitHub app.** It uses the AI you're already running (Claude Code, Codex, Cursor, Antigravity, Copilot, Gemini CLI, Windsurf…).
- **Lightweight.** A small Node CLI decides what to read before the AI starts, so the AI reads line ranges, not your whole repository, and never writes HTML. The nine specialists are lenses applied in one pass, not nine agents.
- **Evidence or nothing.** Snippets in the report are copied from your files by code, never from the AI. "Resolved" is only accepted when the cited code changed or the fix is cited.
- **Advises, never acts.** It doesn't edit, commit, run, install or test your code.

![Overview](docs/screenshots/overview.png)

## Install

**One command.** Run it inside the project you want reviewed — it works the same whether you use Claude Code in the terminal, the VS Code extension or the desktop app:

```sh
npx -y github:A-Piyas-04/athenyx-plugin install claude --project
```

Then reload your tool and type `/athenyx`. Nothing else to configure: the skill is copied into `.claude/skills/athenyx/` with its CLI path baked in, and it makes no network requests when it runs.

Drop `--project` to install it once for every project (into `~/.claude/skills/athenyx/`) instead. Needs **Node.js 18+**; git is optional (without it, reviews aren't tied to a commit and `changes` is unavailable).

### Claude Code

Two routes to the same review board. The skill route is one command and types shorter; the plugin route can be updated in place.

| | As a skill *(simplest)* | As a plugin |
|---|---|---|
| **Install** | `npx -y github:A-Piyas-04/athenyx-plugin install claude --project` | `claude plugin marketplace add A-Piyas-04/athenyx-plugin`<br>`claude plugin install athenyx@athenyx-plugins` |
| **You type** | `/athenyx` | `/athenyx:athenyx` |
| **Installs to** | `.claude/skills/athenyx/`, or `~/.claude/skills/` without `--project` | Claude Code's own plugin storage |
| **Update** | re-run the install command | `claude plugin update athenyx@athenyx-plugins` |
| **Remove** | delete the folder | `claude plugin uninstall athenyx@athenyx-plugins` |

The marketplace in this repo is named `athenyx-plugins`, which is why the plugin is `athenyx@athenyx-plugins`. On Claude Code 2.1.292 and later you can collapse the two plugin commands into one: `claude plugin install athenyx --marketplace A-Piyas-04/athenyx-plugin`.

**Where to run them.** The CLI, the VS Code extension and the desktop app share the same `~/.claude` configuration, so anything you install for your user in one of them shows up in the others.

| You use Claude Code in | Do this |
|---|---|
| **The terminal (CLI)** | Run either install command in your project folder, then type `/athenyx` |
| **The VS Code extension** | Run the skill command in VS Code's integrated terminal (**View → Terminal**) — that's all. For the plugin route instead, type `/plugins` in the chat box to open Manage plugins → **Marketplaces** → add `A-Piyas-04/athenyx-plugin` → **Plugins** → Install. Either way it applies to open sessions without a restart |
| **The desktop app** | Click **+** beside the prompt box → **Add plugins**, or just run the skill command in any terminal: local sessions read the same `~/.claude/skills/` |

Inside a session you can also type `/plugin marketplace add A-Piyas-04/athenyx-plugin` and then `/plugin install athenyx@athenyx-plugins`. If a project-level skill doesn't appear in your slash menu, install it for your user instead (drop `--project`) and reload.

### Other AI tools

```sh
npx -y github:A-Piyas-04/athenyx-plugin install all    # Claude Code + Codex/Cursor/Copilot/Gemini CLI/Windsurf + Antigravity
npx -y github:A-Piyas-04/athenyx-plugin install agents # or: claude · agents · antigravity · gemini   (add --project for one repo)
```

Or use the open [skills](https://github.com/vercel-labs/skills) installer, which covers ~80 agents:

```sh
npx skills add A-Piyas-04/athenyx-plugin     # asks which agents
npx skills add A-Piyas-04/athenyx-plugin -g -a claude-code -a codex -a cursor -a antigravity
```

Or each tool's own marketplace:

| Tool | Install | Then type |
|---|---|---|
| Codex | `codex plugin marketplace add A-Piyas-04/athenyx-plugin`, then `/plugins` | `$athenyx` |
| Cursor | `cursor-agent plugin marketplace add https://github.com/A-Piyas-04/athenyx-plugin`, then `/plugin` | `/athenyx` |
| Antigravity | `agy plugin install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |
| Gemini CLI | `gemini extensions install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |
| GitHub Copilot | `copilot plugin install A-Piyas-04/athenyx-plugin` (VS Code: "Chat: Install Plugin from Source") | `/athenyx` |
| Windsurf / Devin | `devin plugins install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |

Skills installed with `npx skills` or `npx … install` are invoked as plain `/athenyx` in Claude Code too. Codex plugins don't load in Codex's IDE extension — use `npx skills add … -a codex` there.

### Check it worked

```sh
npx -y github:A-Piyas-04/athenyx-plugin doctor   # Node, git and write access
```

Then type `/athenyx` in your tool (`/athenyx:athenyx` if you took the plugin route) and the first review starts. Everything you can type is in [Use](#use) below.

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
