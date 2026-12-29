# Contributing

Bug reports and small fixes are welcome. For a larger change, open an issue first so we can agree on the shape of it.

## Setup

You need Node 18 or newer and git. There is nothing to install.

```sh
git clone https://github.com/A-Piyas-04/athenyx-plugin
cd athenyx-plugin
node test/run.mjs                 # all tests, a few seconds
node test/run.mjs ledger          # only tests with "ledger" in the name
claude --plugin-dir .             # try your copy in Claude Code
```

## Where things are

`skills/athenyx/` is the whole product. The manifests around it only point there. [How it works](../docs/how-it-works.md) explains each file.

| To change | Edit |
|---|---|
| What the scanner flags | `scripts/lib/hotspots.mjs` |
| A specialist's checklist, or the rules the AI follows | `scripts/lib/personas.mjs` |
| How quotes are checked | `scripts/lib/arbiter.mjs` |
| The report | `assets/report.html`, `assets/theme.css` |

## Ground rules

- No runtime dependencies and no network requests.
- Athenyx never edits, runs or installs the user's code.
- A hotspot is a reason to look, not a finding. A new rule should stay quiet on ordinary code: try it on a few real projects first.
- Every bug fix comes with a test that fails without it.

## Releasing

1. Change the version in `scripts/lib/util.mjs`, `SKILL.md`, `package.json` and the plugin manifests. A test fails if one is missed.
2. Add an entry to `CHANGELOG.md`.
3. Tag the commit `vX.Y.Z`. Plugin users only get an update when the version changes.
