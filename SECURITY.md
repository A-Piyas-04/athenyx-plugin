# Security

## Reporting a problem

Please report security problems in private: open the [Security tab](https://github.com/A-Piyas-04/athenyx-plugin/security/advisories/new) of this repository and choose **Report a vulnerability**. If that button is missing, open an issue that says only that you have a security report, without details. Include the version (`athenyx version`), your system, and the smallest example that shows the problem. Remove real secrets from it first.

Only the latest release gets fixes.

## What counts

Athenyx reads code it does not trust and shows text an AI wrote. These would be real problems:

- a secret from a file or a diff reaching the brief, the report, the ledger or an export
- a file outside the project being read or quoted
- repository or AI text running as code in the HTML report
- Athenyx making a network request, or changing a file outside `.athenyx/`, `athenyx-reports/` and the folders `install` names

A review that misses a bug or raises a false alarm is not a vulnerability. Please open a normal issue for that.

## What it does by design

- Secret files (`.env`, keys, credentials) are never opened. Text that looks like a credential is replaced with `[REDACTED_SECRET]`. Pattern matching can miss an unusual secret, so treat reports as private.
- `.athenyx/` and `athenyx-reports/` keep themselves out of git.
- Your AI tool sends the brief and the code it reads to its own model, under that tool's terms. Athenyx sends nothing.
