# Modes and commands

| Command | Report name | What `scan` plans to read |
|---|---|---|
| `scan health ["focus"]` | Project Health | Hotspot windows for the seated lenses, the manifest, schema/CI when relevant, then core modules to fill the budget |
| `scan changes [--base <ref>]` | Latest Changes | The diff since the last health, changes or release review on this branch (else the merge-base with the default branch, else `HEAD~1`) **plus uncommitted edits**, the changed hunks, and the callers of changed modules |
| `scan pr [--base <ref>]` | Latest Changes | The same, but always from where this branch left the default branch: what a pull request would contain |
| `scan ask "question"` | Ask About My Codebase | Files whose path or content mention your words, plus relevant hotspots |
| `scan proposal "idea"` | Proposal Review | Code the idea would touch; concerns may rest on your description (`userPremise`) |
| `scan issue "symptom"` | Issue Investigation | Code matching the symptom; causes are ranked with checks — never a claimed reproduction |
| `scan release` | Release Assessment | CI and config files, recent migrations, entry points, plus open findings; verdict capped by fixed rules |
| `scan recheck [ATX-…]` | Re-check | Only the cited code of those findings (default: up to 8 open ones), with a note on whether it changed |

## Options for `scan`

| Option | Effect |
|---|---|
| `--path src/api,src/db` | Review only these folders or files. `health src/api` works too |
| `--depth quick\|standard\|deep` | Reading budget ≈ 900 / 2200 / 4500 lines. `deep` seats all nine specialists |
| `--all` · `--personas a,b` | Seat all nine, or exactly these |
| `--base <ref>` | Compare with this commit or branch |
| `--text-file <file>` | Take the question, idea or symptom from a file, so nothing passes through the shell (also for `decide` and `status`) |
| `--root <dir>` | Use another project folder |

An unknown option or value is an error, not a guess.

## Ledger commands (no code is read)

| Command | Effect |
|---|---|
| `list [--json]` | Open findings, decisions and recent reports |
| `show ATX-001` | One finding in full: evidence, options, how to check the fix |
| `decide ATX-001 2 "why"` | Records a decision (DEC-###) for option 2, lists the other options as ruled out, sets the finding in progress |
| `status ATX-001 accepted "why"` | `open`, `in-progress`, `accepted` (risk), `dismissed` (false positive), `resolved` (manual: shown as "resolved by you, not verified"). A note is required for the last three |
| `export md\|sarif\|json [--out <file>\|-]` | Open findings for a pull request, for code scanning, or for a script. Default file: `athenyx-reports/athenyx-findings.*` |
| `report [--open]` | Re-renders the latest review with the current ledger into a new file |
| `install` / `uninstall <claude\|codex\|cursor\|copilot\|windsurf\|antigravity\|gemini\|all>` | Copies the skill where your AI tool looks, or removes that copy (`--project`, `--path <dir>`, `--dry-run`) |
| `doctor` | Checks Node, git, write access, the template and installed copies |

## Files

- `athenyx-reports/athenyx-<mode>-<YYYY-MM-DD_HH-mm-ss>-<sha7>.html` — never overwritten
- `athenyx-reports/index.html` — every report, newest first
- `.athenyx/ledger.json` — findings, statuses, checks, decisions, run history
- `.athenyx/session.json` — the current scan; `.athenyx/runs/` — each run's data and the agent's findings, secrets removed
- `.athenyx/.gitignore`, `athenyx-reports/.gitignore` — keep reviews out of git; edit the first to share the ledger
- `.athenyxignore` (yours, in the project root) — files Athenyx should never read, in `.gitignore` syntax

## Token budget, roughly

`scan` output ≈ 2–4k tokens. Reading: quick ≈ 10–15k, standard ≈ 20–30k, deep ≈ 40–60k (≈ 7–10 tokens per line). Writing findings ≈ 3–8k. `build` output < 1k. The agent never reads the whole repository and never writes HTML.
