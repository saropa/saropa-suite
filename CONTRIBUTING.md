# Contributing

## Publishing

The publish script validates, packages, and publishes the extension pack to
both the VS Code Marketplace and the Open VSX Registry.

```bash
python scripts/publish.py              # full publish (Marketplace + Open VSX)
python scripts/publish.py --dry-run    # validate + package only
python scripts/publish.py --skip-ovsx  # skip Open VSX, Marketplace only
```

The version is determined by the first `## [x.y.z]` heading in `CHANGELOG.md`.
If `package.json` has a different version, it is updated automatically.

`--dry-run` does not edit `CHANGELOG.md` or `package.json`, does not commit, push or tag, and does not publish. It prints the next version, runs the checks against it, and packages the version currently in `package.json`, so the `.vsix` is not the release package when a version change is pending (it overwrites an existing `.vsix` of the same version). It still writes a log under `reports/` and installs or updates the global `vsce` tool.

The pack ships no code. Both dry and full runs stop before packaging, committing or publishing if `package.json` has `main`, `browser`, `activationEvents` or `contributes`, or if a `.js`, `.cjs` or `.mjs` file is in the `.vsix` file list or the repository. No option skips this check.

A full publish handles everything automatically:

- Reads the version from `CHANGELOG.md` and syncs `package.json`
- Installs/updates `vsce` and `ovsx` CLI tools
- Runs 15+ pre-flight checks (required fields, icon PNG validation, extension IDs, Marketplace listings, git state, etc.)
- Packages the `.vsix` and asks for confirmation before publishing
- Commits the version sync and creates a `vX.Y.Z` git tag after publish
- Writes a full log to `reports/<yyyymmdd>/<datetime>_publish.log`

## Changelog

`CHANGELOG.md` ships in the `.vsix` and links back to saropa.com:

- The header carries `Full release history: <https://saropa.com/developers/saropa-suite/changelog/>`.
- Every released version opens with one line: a plain-language summary, a single space, then `[saropa.com](https://saropa.com/developers/saropa-suite/changelog/#vX-Y-Z)`. The anchor is `v` plus the version with dots replaced by hyphens (`1.1.0` becomes `#v1-1-0`).
- `## [Unreleased]` takes the summary but no link. The publish script appends the link when it promotes that section; add it by hand when writing a numbered heading yourself.
- On promotion, a release link on its own line or ending the summary is replaced by the correct one at the end of the summary line, and a wrapped summary is joined into one line. Promotion aborts without editing anything if the section has no summary.
- The publish script aborts before committing or pushing if the section being published does not open with that line. `--dry-run` runs the same check, on the promoted text held in memory when `[Unreleased]` has entries.

Run the tooling tests from the repository root:

```bash
python -m unittest discover -s scripts/tests -t .
```

## Environment variables

| Variable | Required? | Purpose |
|---|---|---|
| `VSCE_PAT` | If not using `vsce login` | Personal Access Token for the VS Code Marketplace |
| `OVSX_PAT` | For Open VSX publishing | Personal Access Token from https://open-vsx.org/ |
| `NO_COLOR` | Optional | Disable colored terminal output |

## Requirements

- Python 3.10+
- Node.js
- npm
