# Contributing

## Publishing

The publish script validates, packages, and publishes the extension pack to
the VS Code Marketplace. Open VSX is published by GitHub Actions after the tag
push (see "Open VSX (GitHub Actions)" below).

```bash
python scripts/publish.py              # full publish (Marketplace; tag push starts Open VSX)
python scripts/publish.py --dry-run    # validate + package only
python scripts/publish.py --skip-openvsx --skip-tag  # Marketplace only, no tag, no workflow
python scripts/publish.py --openvsx-local            # also upload to Open VSX from here (OVSX_PAT)
```

The version is determined by the first `## [x.y.z]` heading in `CHANGELOG.md`.
If `package.json` has a different version, it is updated automatically, and `package-lock.json` is brought in line with it.

When `[Unreleased]` has entries, the release is the patch bump of the last numbered heading, or the version already in `package.json` when that is higher. To release a minor or major version, set `package.json` to it (for example `1.3.0` over a `1.2.3` changelog) and run `publish.py` with no flag; `--bump minor` or `--bump major` gives the same result.

`--dry-run` does not edit `CHANGELOG.md`, `package.json` or `package-lock.json`, does not commit, push or tag, and does not publish. It prints the next version and any pending file updates, runs the checks against it, and packages the version currently in `package.json`, so the `.vsix` is not the release package when a version change is pending (it overwrites an existing `.vsix` of the same version). It still writes a log under `reports/` and installs or updates the global `vsce` tool.

The pack ships no code. Both dry and full runs stop before packaging, committing or publishing if `package.json` has `main`, `browser`, `activationEvents` or `contributes`, or if a `.js`, `.cjs` or `.mjs` file is in the `.vsix` file list or the repository. No option skips this check.

A full publish handles everything automatically:

- Reads the version from `CHANGELOG.md` and syncs `package.json` and `package-lock.json`
- Installs/updates the `vsce` CLI tool
- Runs 15+ pre-flight checks (required fields, icon PNG validation, extension IDs, Marketplace listings, git state, etc.)
- Packages the `.vsix` and asks for confirmation before publishing
- Commits the version sync (including `CHANGELOG.md`, `package.json` and `package-lock.json`) and creates a `vX.Y.Z` git tag after publish; the tag push starts the Open VSX workflow
- Writes a full log to `reports/<yyyymmdd>/<datetime>_publish.log`

## Open VSX (GitHub Actions)

`.github/workflows/release.yml` runs when a `vX.Y.Z` tag is pushed. It checks the tag against `package.json`, packages the `.vsix` from the tagged commit (including the code-less check) and publishes it to Open VSX with trusted publishing: no stored token, OIDC only. The workflow is not part of the package (`.github/**` is in `.vscodeignore`).

- Check the result on the repository's Actions page. A successful local run does not mean Open VSX has the version.
- Retry: on the Actions page open "Release", choose "Run workflow" and enter the tag. An already published version is skipped. The tag must contain the workflow file.
- Same retry from a terminal: `gh workflow run release.yml --repo saropa/saropa-suite -f tag=vX.Y.Z`.
- `--skip-openvsx` needs `--skip-tag`, because the tag push is what publishes to Open VSX.
- Fallback when the workflow cannot run: set `OVSX_PAT` and add `--openvsx-local`.
- `.vscodeignore` excludes `.saropa/`, `reports/` and `.github/`, and packaging fails if the `.vsix` contains any of them: vsce packages the working tree, not git.

One-time registration on open-vsx.org (Settings, Trusted Publishers). Do this before the first workflow run:

| Field | Value |
|---|---|
| Namespace | `saropa` |
| Publisher | GitHub |
| Extension name | `saropa-suite` |
| GitHub owner | `saropa` |
| Repository name | `saropa-suite` |
| Workflow filename | `release.yml` |
| Environment | none |

Renaming the workflow file breaks the registration. Any branch or tag that runs the file is trusted. The repository must be public for OIDC trusted publishing.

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

## Adding a member extension

1. `package.json`: append the id to `extensionPack` (last, do not reorder), update `description` and `keywords`, and check `engines.vscode` is at least the member's own minimum.
2. `README.md`: add a "What's Included" entry (`### [Name](marketplace link)` with an icon under `images/`), and update the member count in the intro and in "Getting Started".
3. `bugs/ISSUE_REPORT_GUIDE.md`: update every member count word, the id list in the intro and the attribution table (id and repo).
4. `CHANGELOG.md`: state the added member under `### Added`.
5. Confirm the member is listed on both the Marketplace and Open VSX (the publish script checks only the Marketplace).
6. Run `npm install --package-lock-only` so `package-lock.json` picks up the changes to `package.json`; the tests fail on a stale lockfile.
7. Run `python -m unittest discover -s scripts/tests -t .`; `scripts/tests/test_pack_manifest.py` fails when the README entries or the count word drift from `extensionPack`.
8. The pack must stay code-less: add no `main`, `browser`, `activationEvents` or `contributes`.

## Environment variables

| Variable | Required? | Purpose |
|---|---|---|
| `VSCE_PAT` | If not using `vsce login` | Personal Access Token for the VS Code Marketplace |
| `OVSX_PAT` | Only with `--openvsx-local` | Personal Access Token from https://open-vsx.org/ (the workflow needs none) |
| `NO_COLOR` | Optional | Disable colored terminal output |

## Requirements

- Python 3.10+
- Node.js
- npm
