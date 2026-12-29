# Athenyx

**Code review for your whole project, inside the AI tool you already use.** Type `/athenyx`. A few minutes later a report opens in your browser with the problems that matter most, the exact lines that prove them, and the ways to fix each one.

![The report's first page: a headline, a short summary, and one solid block per problem](docs/screenshots/overview.png)

- **Proof or it's dropped.** Every finding must quote your code. A program, not an AI, looks each quote up in your files and removes what it can't find.
- **It reads a little, not everything.** Quick checks pick the risky lines first, so the AI reads those instead of your whole repository.
- **It remembers.** Findings keep their number (`ATX-001`) from one review to the next. A fix only counts when the code really changed.
- **It advises, you decide.** It never edits, commits, runs or installs anything in your project.
- **Nothing to sign up for.** No API key, no account, no server. Works with Claude Code, Codex, Cursor, Copilot, Antigravity, Gemini CLI and Windsurf.

## Install

You need [Node.js](https://nodejs.org) 18 or newer. Run this in a terminal:

```sh
npx -y github:A-Piyas-04/athenyx-plugin install all
```

Reload your AI tool, open a project, and type `/athenyx` (in Codex: `$athenyx`). That's it.

To install for one tool, replace `all` with `claude`, `codex`, `cursor`, `copilot`, `antigravity` or `gemini`. Add `--project` to put it in the current project only; you can commit that folder so your team gets it too. Run the same command again to update, or use `uninstall` in place of `install` to remove it.

<details>
<summary><b>Install as a plugin instead</b> (from each tool's own marketplace)</summary>

| Tool | Install | Then type |
|---|---|---|
| Claude Code | `claude plugin marketplace add A-Piyas-04/athenyx-plugin`<br>`claude plugin install athenyx@athenyx-plugins` | `/athenyx:athenyx` |
| Codex | `codex plugin marketplace add A-Piyas-04/athenyx-plugin`, then `/plugins` | `$athenyx:athenyx` |
| GitHub Copilot | `copilot plugin marketplace add A-Piyas-04/athenyx-plugin`<br>`copilot plugin install athenyx@athenyx-plugins` | `/athenyx`, or pick it from the `/` menu |
| Antigravity | `agy plugin install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |
| Gemini CLI | `gemini extensions install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx` |
| Windsurf / Devin | `devin plugins install https://github.com/A-Piyas-04/athenyx-plugin` | `/athenyx:athenyx` |

- **Claude Code in VS Code or the desktop app:** the terminal commands above work for them too, because they share the same settings. In VS Code you can also type `/plugins` in the chat box.
- **Codex in an IDE:** plugins don't load there. Use `install codex`.
- **Cursor:** use `install cursor`, which puts the skill where Cursor looks for it.
- **Plugin updates** are manual in Claude Code unless you turn on auto-update for the marketplace: `claude plugin update athenyx@athenyx-plugins`.
- **The [skills](https://github.com/vercel-labs/skills) installer** also works, and needs Node 22.20 or newer: `npx skills add A-Piyas-04/athenyx-plugin`.

</details>

<details>
<summary><b>It doesn't show up?</b></summary>

1. Reload the tool, or start a new session.
2. Run `npx -y github:A-Piyas-04/athenyx-plugin doctor` in your project. It checks Node, git, write access and which copies are installed.
3. Installed with `--project` and still missing? Install it for your user instead: leave `--project` out.
4. Still stuck? [Open an issue](https://github.com/A-Piyas-04/athenyx-plugin/issues/new/choose) with what `doctor` printed.

</details>

## Use

Start with `/athenyx`. These are the others you'll use most:

| Type | You get |
|---|---|
| `/athenyx` | The biggest risks across the project |
| `/athenyx pr` | A review of this branch, before you open the pull request |
| `/athenyx changes` | A review of what changed since the last one, uncommitted edits included |
| `/athenyx ask "Can one user delete another user's data?"` | An answer that points at files and lines |
| `/athenyx release` | Should you ship? Go, Conditional go or No-Go |
| `/athenyx recheck` | Which earlier problems are really fixed |

On a big project, point it at one part: `/athenyx health --path src/payments`. On a small AI plan, add `--depth quick`.

<details>
<summary><b>All commands and options</b></summary>

| Type | What happens |
|---|---|
| `/athenyx proposal "Move sessions to Redis"` | A critical look at an idea before you build it |
| `/athenyx issue "Totals are off by a cent"` | Likely causes, most likely first, each with a way to check it |
| `/athenyx show ATX-003` | One finding in full |
| `/athenyx decide ATX-003 2 "why"` | Records that you chose fix 2, and why |
| `/athenyx status ATX-003 accepted "why"` | `accepted` (you'll live with it), `dismissed` (false alarm), `resolved`, `in-progress` or `open` |
| `/athenyx list` | Open findings, decisions and reports |
| `/athenyx export md` | Open findings as text for a pull request. `sarif` is for GitHub code scanning and other tools, `json` for scripts |

| Option | Effect |
|---|---|
| `--path src/api,src/db` | Review only these folders or files |
| `--depth quick`, `standard`, `deep` | Read about 900, 2,200 or 4,500 lines |
| `--all` | Use all nine specialists. Otherwise it picks the three to five your code gives a reason for |
| `--personas security,data` | Use exactly these specialists |
| `--base main` | Compare with this branch or commit |

To keep files out of every review, list them in `.athenyxignore`, written like a `.gitignore`.

</details>

## The report

Each review writes one HTML file to `athenyx-reports/`. It opens in any browser, works offline and loads nothing from the internet. Open a finding and it takes you from the problem, to the fix, to checking that it worked:

![One finding, on its Fix tab: two ways to fix it, with the good and the costs of the recommended one](docs/screenshots/finding.png)

**Copy a prompt for this fix** gives you a ready instruction to paste into your AI tool. When it's done, `/athenyx recheck` reads the code again.

A release review shows the verdict, and lets you tick what you plan to fix to see how it would change:

![A release review: a red No-Go block, and a checklist of what would change the verdict](docs/screenshots/release.png)

There is a [sample set of reports](docs/sample) for the small app in `test/fixture`. Download the folder and open `index.html`.

## How it works

```
/athenyx
  1. scan     a small program maps the project, marks risky lines, and writes a short reading list
  2. review   the AI reads only those lines, through up to nine checklists: security, data, testing, …
  3. build    the program checks every quote against your files, then writes the report
```

The specialists are checklists that one AI applies in a single read, not nine separate AIs. [How Athenyx works, in plain words](docs/how-it-works.md) explains every step, with pictures.

**Cost.** It uses the AI plan you already have. A quick review of a 22-file app took 2 minutes in Claude Code, with about 51,000 tokens read and 12,000 written. A standard one took about 5 minutes, with 63,000 and 32,000. The bigger the project, the more this saves, because the amount it reads is capped.

## Privacy

Athenyx makes no network requests. Your AI tool sends its own model the reading list and the lines it reads, as it does with any other request.

Secret files such as `.env` and keys are never opened, and anything that looks like a password or key is blanked out before it's shown or saved. Reports can describe holes you haven't fixed yet, so `athenyx-reports/` and `.athenyx/` keep themselves out of git. To share findings with your team, edit `.athenyx/.gitignore` as its comment says.

## Limits

It's a second opinion, not a guarantee. It reads code and never runs it, so it can miss problems and raise false alarms. A quote that exists doesn't prove the conclusion drawn from it: check a finding before you act on it. The risky-line checks are deepest for JavaScript and TypeScript, with a smaller set for Python, Java, C#, Go, Ruby, PHP and Rust. A stronger AI model gives a better review.

## Contributing

Bug reports, false alarms and small fixes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md). What changed in each version is in the [changelog](CHANGELOG.md).

[MIT licensed](LICENSE). The reports use the [Lexend](https://github.com/googlefonts/lexend) typeface ([OFL](THIRD_PARTY_NOTICES.md)).
