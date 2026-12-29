# Changelog

## 1.2.0 — 2026-12-29

### Added

- **The team is in the report.** A Team page for all eleven members: who worked, why, what each one checked line by line, what it raised, and who sat out. Every finding names who found it.
- More depth for developers: the code around each quote, severity and confidence at a glance, and a sketch of the recommended change.
- Pages, tabs and folds now move smoothly. Systems set to reduce motion stay still.

### Changed

- Specialists now work one at a time, each with its own assigned signals, log, findings and verdict, instead of sharing one pass. The code is still read once.
- `build` checks the lines in each log and copies them from your files.

## 1.1.0 — 2026-12-29

### Fixed

- **Secrets could leave through a diff.** `changes` printed the raw diff, so a changed `.env` or key reached the AI. The diff now only shows files Athenyx may read, with secrets blanked out. More kinds of secret are recognised, and they are also removed from what the AI writes and from the saved copy of its findings.
- **It reviewed itself** when installed with `--project`. Its own folder is now skipped.
- Running `install` from an installed copy deleted that copy.
- A ledger damaged by a merge conflict crashed with a stack trace, and one with missing parts was silently replaced. Both now stop with an explanation, and the file is left alone.
- Mistyped options such as `--dept deep` were ignored. They are now errors.
- Some git settings (`diff.external`) broke `changes`. After a rebase it could compare with a commit from another branch.
- Files outside the project could be listed through a linked folder.
- A very short quote such as `}` counted as evidence.
- A recorded decision could point at a different option after a later review.
- A path you typed was ignored when the project was opened through a linked folder or a Windows short name (`JOHNDO~1`).
- On Windows, a report in a folder with `&` in its name did not open.

### Added

- `/athenyx pr`: review everything on the current branch.
- `--path` and `.athenyxignore`: choose what gets reviewed.
- `/athenyx show`, and `/athenyx export` to Markdown, SARIF or JSON.
- `uninstall`, and project installs you can commit for your team.
- `install copilot` uses Copilot's own folders (`~/.copilot/skills`, `.github/skills`), and `install windsurf` is new.
- About 20 new checks, including Python, Java, C#, Go, Ruby, PHP, Rust and GitHub Actions workflows. Stack and test detection for the same languages.
- `--text-file`, so questions with quotes or `$` never pass through a shell.

### Changed

- **A new report.** Fewer things on each page: an overview with one solid block per problem, then one page per finding with the problem, the fix and what to do after it. Every fix has a prompt you can copy.
- `athenyx-reports/` and `.athenyx/` keep themselves out of git unless you opt in.
- The skill asks for less: it may read, write inside `.athenyx/` and run its own program, instead of any Node command.

### Removed

- The Gemini CLI extension. `install gemini` still adds the `/athenyx` command.

## 1.0.0 — 2026-11-27

First release.

- `/athenyx` review modes: health, changes, ask, proposal, issue, release, recheck; ledger commands decide, status, list, report.
- The nine-specialist board plus the conditional AI/ML Auditor, seated in code from hotspots, the review type, your words and the stack; `--all`, `--personas`, `--depth`.
- Evidence Arbiter in code (ported from the Athenyx web app): quote matching with re-anchoring, snippets copied from disk with secrets redacted, downgrades, per-lens and per-run caps, duplicate merging, one fix round before anything is written.
- Persistent ledger with stable `ATX-###` ids; repeats link instead of duplicating; re-check rules; decisions; Release Gate verdict caps.
- Self-contained offline HTML report with the web app's six tabs, light and dark; a new file per run plus an index.
- Installs: `npx skills add`, `npx github:A-Piyas-04/athenyx-plugin install`, and manifests for Claude Code, Codex, Cursor, Copilot, Antigravity, Gemini CLI and Windsurf/Devin.
