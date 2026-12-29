<p align="center"><img src=".claude-plugin/icon.png" width="84" alt=""></p>
<h1 align="center">Athenyx</h1>
<p align="center"><b>A team of eleven engineers that reviews your whole project, inside the AI tool you already use.</b></p>
<p align="center">
  <a href="https://github.com/A-Piyas-04/athenyx-plugin/actions/workflows/test.yml"><img src="https://github.com/A-Piyas-04/athenyx-plugin/actions/workflows/test.yml/badge.svg?branch=main" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4a2805" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-18%2B-157a45" alt="Node 18 or newer">
  <img src="https://img.shields.io/badge/dependencies-none-157a45" alt="No dependencies">
</p>
<p align="center">
  <a href="#install">Install</a> &nbsp; <a href="#your-first-review">First review</a> &nbsp; <a href="#commands">Commands</a> &nbsp; <a href="#the-team">The team</a> &nbsp; <a href="#the-report">The report</a> &nbsp; <a href="#how-it-works">How it works</a> &nbsp; <a href="#problems">Problems</a>
</p>

Type `/athenyx`. A few minutes later a report opens in your browser with the problems that matter most, the exact lines that prove them, and the ways to fix each one.

![The report's first page: a headline, a short summary, and one solid block per problem](docs/screenshots/overview.png)

- **A specialist for every angle.** Security, data, reliability, testing, UX, DevOps and more. Each one works its own turn, keeps a log of what it checked, and signs its findings.
- **Proof or it's dropped.** Every finding must quote your code. A program, not an AI, looks each quote up in your files and removes what it can't find.
- **It reads a little, not everything.** Quick checks pick the risky lines first, so the AI reads those instead of your whole repository.
- **It remembers.** Findings keep their number (`ATX-001`) from one review to the next. A fix only counts when the code really changed.
- **It advises, you decide.** A review never edits, commits, runs or installs anything in your project.
- **Nothing to sign up for.** No API key, no account, no server. It uses the AI plan you already have.

## Install

**You need** [Node.js](https://nodejs.org) 18 or newer and [Git](https://git-scm.com). No Git? Use the [manual install](#install-by-hand).

### 1. Run one command

Open any terminal and run the line for your tool. Only the last word changes.

| Your tool | Run this | Then type |
|---|---|---|
| **Claude Code** | `npx -y github:A-Piyas-04/athenyx-plugin install claude` | `/athenyx` |
| **Cursor** (Grok Build) | `npx -y github:A-Piyas-04/athenyx-plugin install cursor` | `/athenyx` |
| **Codex** | `npx -y github:A-Piyas-04/athenyx-plugin install codex` | `$athenyx` |
| **GitHub Copilot** | `npx -y github:A-Piyas-04/athenyx-plugin install copilot` | `/athenyx` |
| **Antigravity** | `npx -y github:A-Piyas-04/athenyx-plugin install antigravity` | `/athenyx` |
| **Windsurf / Devin** | `npx -y github:A-Piyas-04/athenyx-plugin install windsurf` | `/athenyx` |
| **Gemini CLI** | `npx -y github:A-Piyas-04/athenyx-plugin install gemini` | `/athenyx` |
| Several of these | `npx -y github:A-Piyas-04/athenyx-plugin install all` | as above |

### 2. Reload your tool and type the command

Start a new session (or reload the window), open your project, and type `/athenyx`.

This installs Athenyx **for you, in every project**. To install it **in one project only**, run the command inside that project and add `--project`. You can commit the folder it creates, so everyone on your team gets it.

Not sure yet? Add `--dry-run` to see what it would write, without writing anything.

### Terminal, editor or app?

One install covers all of these for the same tool. You don't need to repeat it for each one.

| Tool | Terminal | Editor | Desktop app | Cloud |
|---|---|---|---|---|
| **Claude Code** | Yes | Yes: VS Code, JetBrains | Yes: Code tab, local sessions | Yes, with `--project` and the folder committed |
| **Cursor** | Yes | Yes | Yes | Not tested |
| **Codex** | Yes | Yes | Yes | Not tested |
| **GitHub Copilot** | Yes | Yes: VS Code | n/a | Not tested |
| **Antigravity** | Yes | Yes | Yes | n/a |
| **Windsurf / Devin** | Yes | Yes | Yes | Not tested |

Athenyx has been run for real in Claude Code. For the other tools, these steps follow each tool's own documentation. If one is wrong, please [tell us](https://github.com/A-Piyas-04/athenyx-plugin/issues/new/choose).

Plain chat windows, such as the Claude or ChatGPT chat page, can't run it: they can't read your project or run Node.

### Other ways to install

Open your tool for every route it offers. Pick **one** route, or the command shows up twice.

<details>
<summary><b>Claude Code</b>: terminal, VS Code, JetBrains, desktop app, cloud</summary>

**As a skill** (you type `/athenyx`). The command in step 1. It works in the terminal, the VS Code extension, JetBrains and local sessions of the desktop app, because they all read `~/.claude/skills`.

**As a plugin** (you type `/athenyx:athenyx`). Choose where you want to do it:

| Where | Steps |
|---|---|
| Terminal | `claude plugin marketplace add A-Piyas-04/athenyx-plugin`<br>`claude plugin install athenyx@athenyx-plugins` |
| Inside a Claude Code session | `/plugin marketplace add A-Piyas-04/athenyx-plugin`<br>`/plugin install athenyx@athenyx-plugins`<br>`/reload-plugins` |
| VS Code extension | 1. Type `/plugins` in the prompt box.<br>2. Open **Marketplaces** and add `A-Piyas-04/athenyx-plugin`.<br>3. Open **Plugins**, find Athenyx and click **Install**. |
| Desktop app (Code tab) | 1. In a local session, run the `/plugin marketplace add` line above.<br>2. Click **+** next to the prompt box, then **Add plugins**.<br>3. Choose Athenyx. |

**In the cloud** (claude.ai/code). Cloud sessions don't see what's on your computer, so put the skill in the repository: run `npx -y github:A-Piyas-04/athenyx-plugin install claude --project`, then commit `.claude/skills/athenyx`.

</details>

<details>
<summary><b>Cursor</b>: app and terminal</summary>

Cursor's newer versions are called Grok Build. The steps are the same.

1. Run `npx -y github:A-Piyas-04/athenyx-plugin install cursor`. It writes to `~/.agents/skills`, which both the app and the terminal version read.
2. Reload the window: open the command palette and choose **Developer: Reload Window**.
3. In the Agent chat, type `/` and choose `athenyx`.

If you already installed it for Claude Code, look for it under `/` first: Cursor also reads Claude's skill folder.

</details>

<details>
<summary><b>Codex</b>: terminal, editor extension, app</summary>

**As a skill** (you type `$athenyx`). The command in step 1. It writes to `~/.agents/skills`. This is the only route for the editor extension, which doesn't support plugins.

**As a plugin** (you type `$athenyx:athenyx`):

1. In a terminal: `codex plugin marketplace add A-Piyas-04/athenyx-plugin`
2. Start `codex`, type `/plugins`, and install Athenyx.
3. Start a new session.

If the skill doesn't appear, type `/skills` to see the list, or restart Codex.

</details>

<details>
<summary><b>GitHub Copilot</b>: VS Code and terminal</summary>

**As a skill.** The command in step 1. It writes to `~/.copilot/skills`, or to `.github/skills` with `--project`.

**As a plugin:**

| Where | Steps |
|---|---|
| VS Code | 1. Open the command palette and run **Chat: Install Plugin from Source**.<br>2. Enter `https://github.com/A-Piyas-04/athenyx-plugin`. |
| Terminal | `copilot plugin marketplace add A-Piyas-04/athenyx-plugin`<br>`copilot plugin install athenyx@athenyx-plugins` |

In the chat, switch to **Agent**, type `/` and choose `athenyx`.

</details>

<details>
<summary><b>Antigravity</b>: app, editor, terminal</summary>

**As a skill.** The command in step 1. It writes to `~/.gemini/config/skills`, which the app, the editor and the terminal version all read.

**As a plugin:** `agy plugin install https://github.com/A-Piyas-04/athenyx-plugin`

If it doesn't appear in the terminal version, type `/skills reload`.

</details>

<details>
<summary><b>Windsurf / Devin</b></summary>

**As a skill.** The command in step 1. It writes to `~/.agents/skills`.

**As a plugin** (you type `/athenyx:athenyx`): `devin plugins install https://github.com/A-Piyas-04/athenyx-plugin`

</details>

<details>
<summary><b>Gemini CLI</b></summary>

The command in step 1. It adds the skill to `~/.agents/skills` and an `/athenyx` command to Gemini.

Google has moved most personal accounts from Gemini CLI to Antigravity. If yours was moved, follow the Antigravity steps.

</details>

<details>
<summary><b>Any other tool that supports skills</b></summary>

`npx skills add A-Piyas-04/athenyx-plugin` uses the open [skills](https://github.com/vercel-labs/skills) installer, asks which tools you have, and needs Node 22.20 or newer.

</details>

### Install by hand

No Git and no `npx`. You still need Node.

1. On this page, click **Code**, then **Download ZIP**, and unzip it.
2. Copy the folder `skills/athenyx` into your tool's skill folder, from the table below. Create that folder if it isn't there.
3. Check that you now have, for example, `~/.claude/skills/athenyx/SKILL.md`. Then reload your tool.

| Tool | For every project | For one project |
|---|---|---|
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Cursor, Codex, Windsurf, Gemini CLI | `~/.agents/skills/` | `.agents/skills/` |
| GitHub Copilot | `~/.copilot/skills/` | `.github/skills/` |
| Antigravity | `~/.gemini/config/skills/` | `.agents/skills/` |

In Gemini CLI, a copy made by hand has no `/athenyx` command. Ask "Run an Athenyx health review" instead.

`~` is your user folder: `C:\Users\you` on Windows, `/Users/you` on a Mac, `/home/you` on Linux.

### Update or remove

| You installed with | Update | Remove |
|---|---|---|
| The `npx` command | Run it again | The same command with `uninstall` in place of `install` |
| Claude Code plugin | `claude plugin marketplace update athenyx-plugins`<br>`claude plugin update athenyx@athenyx-plugins` | `claude plugin uninstall athenyx@athenyx-plugins` |
| Copilot plugin | `copilot plugin update athenyx` | `copilot plugin uninstall athenyx` |
| By hand | Copy the new folder over the old one | Delete the folder |

## Your first review

1. Open your project in your AI tool and type `/athenyx`. Small AI plan? Type `/athenyx health --depth quick`.
2. Your tool may ask before it runs `node … athenyx.mjs`. That's the program that picks the lines and checks the quotes. Allow it.
3. Wait a few minutes. The report opens in your browser.
4. Click **Start with the first one**. Read the problem, then open **The fix**.
5. Click **Copy a prompt for this fix** and paste it into your AI tool. Look over the change it makes.
6. Type `/athenyx recheck ATX-001`. It reads the code again and marks the finding fixed only if the code really changed.

## Commands

In Codex, type `$athenyx` instead of `/athenyx`. If you installed a plugin, use the longer name shown in the [install section](#other-ways-to-install).

Start with the first one. The others are there when you need them.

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
| `--all` | Use all nine specialists. Otherwise Athenyx picks the three to five your code gives a reason for |
| `--personas security,data` | Use exactly these specialists |
| `--base main` | Compare with this branch or commit |

To keep files out of every review, list them in `.athenyxignore`, written like a `.gitignore`.

</details>

## The team

| Member | Works on |
|---|---|
| **Architecture Skeptic** | Boundaries, layers, coupling, more design than the project needs |
| **Security Adversary** | Who may do what, injection, secrets, unsafe defaults |
| **Data Integrity Auditor** | Schemas, transactions, race conditions, money and rounding |
| **Reliability & Performance Engineer** | Timeouts, retries, slow queries, recovery from errors |
| **Quality & Testing Critic** | Correct logic, edge cases, missing tests |
| **Product & UX Guardian** | User flows, error and empty states, accessibility |
| **DevOps & Operations Auditor** | CI, settings, deploys, rollback, logging |
| **Algorithm & Data Structure Specialist** | Correctness and speed at realistic sizes |
| **Code Quality & Maintainability Engineer** | Duplication, mixed responsibilities, code that is hard to change |
| **AI/ML Systems Auditor** | Prompt injection, unchecked model output, cost. Joins when the project uses AI |
| **Evidence Arbiter** | Checks every quote against your files. It's a program, not an AI |

A normal review picks the three to five specialists your code gives a reason for. `/athenyx health --all` brings in everyone.

The report has a page for each member: its verdict, every check it made with the line of code behind it, and the findings it raised.

![The Security Adversary's page: its verdict, then each check with the exact line of code and a link to the finding](docs/screenshots/team.png)

The specialists are roles, not separate AIs. Your AI tool reads the code once, then works as one specialist at a time, each with its own checklist and log. That gives you every angle without paying for the same code nine times.

## The report

Each review writes one HTML file to `athenyx-reports/`. It opens in any browser, works offline and loads nothing from the internet. Open a finding and it takes you from the problem, to the fix, to checking that it worked:

![One finding, on its Fix tab: two ways to fix it, with a sketch of the change and what is good and bad about it](docs/screenshots/finding.png)

**Copy a prompt for this fix** gives you a ready instruction to paste into your AI tool. When it's done, `/athenyx recheck` reads the code again.

A release review shows the verdict, and lets you tick what you plan to fix to see how it would change:

![A release review: a red No-Go block, and a checklist of what would change the verdict](docs/screenshots/release.png)

There is a [sample set of reports](docs/sample) for a made-up food delivery app. Download the folder and open `index.html`.

## How it works

```
/athenyx
  1. scan     a small program maps the project, marks risky lines, and writes a short reading list
  2. review   the AI reads only those lines, as one specialist at a time: security, data, testing, …
  3. build    the program checks every quote against your files, then writes the report
```

[How Athenyx works, in plain words](docs/how-it-works.md) explains every step, with pictures.

**Cost.** It uses the AI plan you already have. A standard review of a 15-file app, with five specialists, took 3 minutes in Claude Code, with about 56,000 tokens read and 20,000 written. `--depth quick` uses less, `--all` more. The bigger the project, the more this saves, because the amount it reads is capped.

## Privacy

Athenyx makes no network requests. Your AI tool sends its own model the reading list and the lines it reads, as it does with any other request.

Secret files such as `.env` and keys are never opened, and anything that looks like a password or key is blanked out before it's shown or saved. Reports can describe holes you haven't fixed yet, so `athenyx-reports/` and `.athenyx/` keep themselves out of git. To share findings with your team, edit `.athenyx/.gitignore` as its comment says.

## Problems

| What you see | What to do |
|---|---|
| `/athenyx` isn't in the list | Start a new session or reload the window. In Claude Code, `/reload-skills` also works. In Codex, type `/skills` to see the list. |
| Still not there | Ask in plain words: "Run an Athenyx health review". If the tool doesn't know Athenyx, it reads skills from another folder: see [install by hand](#install-by-hand). |
| Installed with `--project`, but it's missing | Not every tool reads project folders everywhere. Run the install again without `--project`. |
| It's listed twice | You have two copies, for example a skill and a plugin. [Remove one](#update-or-remove). |
| PowerShell says running scripts is disabled | Type `npx.cmd` instead of `npx`. |
| `npx` or `node` isn't found | Install [Node.js](https://nodejs.org), then open a new terminal. |
| `npx` stops with an error about `git` | Install [Git](https://git-scm.com), or [install by hand](#install-by-hand). |
| You work in WSL | WSL has its own user folder. Run the install inside WSL. |
| The report didn't open | Open `athenyx-reports/index.html` in your browser. |

For anything else, run this in your project. It checks Node, Git, write access and which copies are installed:

```sh
npx -y github:A-Piyas-04/athenyx-plugin doctor
```

Then [open an issue](https://github.com/A-Piyas-04/athenyx-plugin/issues/new/choose) with what it printed.

## Limits

It's a second opinion, not a guarantee. It reads code and never runs it, so it can miss problems and raise false alarms. A quote that exists doesn't prove the conclusion drawn from it: check a finding before you act on it. The risky-line checks are deepest for JavaScript and TypeScript, with a smaller set for Python, Java, C#, Go, Ruby, PHP and Rust. A stronger AI model gives a better review.

## Contributing

Bug reports, false alarms and small fixes are welcome: see [CONTRIBUTING.md](.github/CONTRIBUTING.md). To report a security problem, see [SECURITY.md](.github/SECURITY.md). What changed in each version is in the [changelog](CHANGELOG.md).

[MIT licensed](LICENSE). The reports use the [Lexend](https://github.com/googlefonts/lexend) typeface ([OFL](skills/athenyx/assets/LEXEND-OFL.txt)).
