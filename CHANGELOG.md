# Changelog

All notable changes to the **Saropa Suite** extension pack will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!-- cspell:disable -->

> Full release history: <https://saropa.com/developers/saropa-suite/changelog/>

<!--
Every released version opens with one line: a plain-language summary, a
single space, then the link to saropa.com:
Summary sentence. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#vX-Y-Z)
The anchor is "v" plus the version with dots replaced by hyphens.
Write the summary under [Unreleased] too; it has no link. The publish script
appends the link to the summary when it promotes [Unreleased]; add it by
hand when writing a numbered heading yourself.
-->

## [1.4.0]

This release adds Saropa Translate to the suite, as the seventh bundled extension. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-4-0)

**NOTE** Updating from 1.3.0 adds a member: the pack now installs Saropa Translate. It needs VS Code 1.101 or later, so VS Code 1.85 to 1.100 does not receive 1.4.0 or later and stays on the last compatible release, 1.3.0.

### Added

- **Saropa Translate** — the pack now installs `saropa.saropa-translate`, which checks, translates and reviews a project's translation files with a local model. Installed copies of the suite get it on update (`package.json`, `README.md`, `bugs/ISSUE_REPORT_GUIDE.md`). It activates when VS Code starts. It needs Python 3, and Ollama with a translation model for translation runs.

### Changed

- **Minimum VS Code version** — raised from 1.85 to 1.101, the minimum of Saropa Translate. Users on VS Code 1.85 to 1.100 do not receive 1.4.0 or later and stay on the last compatible release, 1.3.0 (`package.json`).
- **Lockfile sync** — the publish script copies the version and minimum VS Code version from `package.json` into `package-lock.json`, which had stayed at 1.2.3. A damaged lockfile stops the publish before any file is edited, and `--dry-run` reports a pending lockfile update (`scripts/modules/version.py`, `scripts/publish.py`, `package-lock.json`).

## [1.3.0]

This release adds Saropa Utils to the suite, as the sixth bundled extension, and publishes to Open VSX from GitHub Actions with trusted publishing, so no Open VSX token is stored. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-3-0)

**NOTE** Updating from 1.2.3 adds a member: the pack now installs Saropa Utils. It needs VS Code 1.85 or later, so VS Code 1.74 to 1.84 does not receive 1.3.0 or later and stays on the last compatible release, 1.2.3.

### Added

- **Saropa Utils** — the pack now installs `saropa.saropa-utils`, which finds hand-written Dart code that a `saropa_dart_utils` function replaces. Installed copies of the suite get it on update (`package.json`, `README.md`, `bugs/ISSUE_REPORT_GUIDE.md`). In a trusted Dart or Flutter workspace it may show a one-time prompt to add `saropa_dart_utils` and a prompt to download its scanner; each action is behind a confirmation.
- **Open VSX workflow** — pushing a `vX.Y.Z` tag packages the tagged commit, runs the code-less check and publishes to Open VSX without a token (`.github/workflows/release.yml`, `scripts/publish.py`, `scripts/modules/publish_openvsx.py`).
- **Local-output guard** — packaging fails if the `.vsix` holds `.saropa/`, `reports/` or `.github/` (`scripts/modules/packaging.py`, `.vscodeignore`).
- **Publish flags** — `--openvsx-local` uploads to Open VSX from this machine with `OVSX_PAT`; `--skip-tag` skips the git tag (`scripts/publish.py`).

### Changed

- **Minimum VS Code version** — raised from 1.74 to 1.85, the minimum of Saropa Utils. Users on VS Code 1.74 to 1.84 do not receive 1.3.0 or later and stay on the last compatible release, 1.2.3 (`package.json`).
- **Open VSX upload** — a normal publish no longer uploads to Open VSX or asks for `OVSX_PAT`; the tag push starts the workflow. `--skip-openvsx` (alias `--skip-ovsx`) now needs `--skip-tag` (`scripts/publish.py`).

- **Release version** — promoting `[Unreleased]` no longer bumps below a `package.json` version that is already higher than the last changelog heading, so 1.3.0 releases as 1.3.0 instead of 1.2.4 (`scripts/modules/version.py`, `scripts/publish.py`).

### Known limitations

- **Saropa Utils 0.2.0 is early** — its own README lists it as verified only in VS Code through `code-server`, and not on the desktop Electron app, Windows, macOS or remote hosts. No scanner binaries are bundled with it yet.

## [1.2.3]

This release makes the suite a code-less extension pack again and removes the rating message. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-2-3)

Updating from 1.1.0 or earlier, VS Code no longer asks to confirm that the update "introduces executable code".

### Removed

- **Rating message** — the suite contains no code. The rating and issue report links are in the README (`src/extension.js`, `package.json`, `README.md`).

### Added

- **Code-less check** — publishing stops if the pack contains code (`scripts/publish.py`, `scripts/modules/codeless.py`).

## [1.2.2]

This release lets **Not now** bring the rating request back later and adds issue and store page links to it. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-2-2)

### Changed

- **Rating request** — new wording with **View the store page** and **Report an issue** links, and **Not now** and **Don’t ask again** buttons beside the two rate buttons. It first appears on the first startup. A rate button or **Don’t ask again** ends it; **Not now** or closing it brings it back after 10 more activations. It is not shown to anyone who was asked by 1.2.1, or who ended the 1.2.0 reminder (`src/extension.js`, `README.md`).

## [1.2.1]

This release replaces the rating reminder with a single, one-time request for a store rating. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-2-1)

Updating from 1.1.0 or earlier, VS Code asks once to confirm because the update "introduces executable code": press **Update**.

### Changed

- **Rating request** — one message inviting a rating or review, shown only once, with **Rate on Marketplace** and **Rate on Open VSX** buttons. It is not shown to anyone who ended the 1.2.0 reminder with a rate button or **Don’t ask again** (`src/extension.js`, `README.md`).
- **Untrusted workspaces** — the request does not run there; the `capabilities` entry was removed (`package.json`).

### Removed

- **Reminder schedule** — day counting, deferral, cross-window handling and the extra buttons and links, along with their tests (`src/ratePrompt.js`, `test/`, `package.json`, `.vscodeignore`).

## [1.2.0]

This release adds an occasional rating reminder and links to the online release history, shrinks the extension package, and fixes outdated README screenshots and the missing Saropa Capture install. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-2-0)

### Added

- **Rating reminder** — the suite now shows the shared Saropa "please rate" notification once it has proved useful: on the second day VS Code runs with the suite and at least one bundled extension installed, at most once per day across all windows, 10 seconds after startup, and never while an earlier one is still open in another window. Changing the clock or timezone does not make it appear sooner, and unreadable stored values are reset instead of blocking it. **Rate on Marketplace** / **Rate on Open VSX** open the review page and end the reminder, **Not now** (or closing it) brings it back after 10 more days of use, **Don’t ask again** ends it. This is the suite's first runtime code: plain JavaScript with no dependencies, activated on `onStartupFinished`, English only, with `node --test` unit tests that are not shipped in the `.vsix` (`src/ratePrompt.js`, `src/extension.js`, `test/`, `package.json`, `.vscodeignore`, `README.md`).
- **Release history links to saropa.com** — the changelog header, every released version and the README now link to the full release history on saropa.com (`CHANGELOG.md`, `README.md`, `scripts/modules/version.py`).

### Changed

- **Changelog included in the extension package** — `CHANGELOG.md` is no longer listed in `.vscodeignore`, so the extension's Changelog tab shows the release history (`.vscodeignore`).
- **Extension homepage** — now points to https://saropa.com/developers/ (`package.json`).
- **Claude Code files excluded from the .vsix** — `.claude/**` is now listed in `.vscodeignore`, so project-level Claude Code config is no longer shipped in the extension package (`.vscodeignore`).
- **Lockfile version** — `package-lock.json` now carries the package version (it still said 1.0.4) (`package-lock.json`).
- **Smaller extension package** — internal folders (`bugs/`, `plans/`, `.saropa/`, `.vscode/`), the README screenshots and the unused `images/icon-hierarchy.svg` are no longer shipped in the `.vsix`. Screenshots still display because the README loads them from GitHub (`.vscodeignore`).

### Fixed

- **README screenshots no longer show old product names** — the Saropa Chats screenshot is replaced with a current one. The Saropa Capture, Saropa Lints and Saropa Workspace screenshots, which showed earlier product names, are removed until new ones are available (`README.md`, `images/screenshots/chats_session_manager_and_activity.png`).
- **Saropa Capture installs with the suite again** — version 1.1.0 listed Capture under an ID that has since been unpublished, so the pack did not install it. The pack now lists `saropa.saropa-log-capture`, and the README's Capture link points to the same listing (`package.json`, `README.md`).

## [1.1.0]

This release updates the suite's description and README to match new product names and features, including Saropa Capture, Saropa Chats and Saropa Drift. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-1-0)

### Changed

- **README updated for upstream renames** — Saropa Log Capture is now **Saropa Capture** (v9.8.0; the extension ID stays `saropa.saropa-log-capture`) and Saropa Chat Explorer is now **Saropa Chats** (ID unchanged). Names, Marketplace link, integration bullets and the architecture diagram updated; Lints rule count raised to 2,300+ (`README.md`). Added Workspace and Chats screenshots (`images/screenshots/`). README condensed: each member now has a short summary and a link to its own README. README: Saropa Drift Advisor renamed to Saropa Drift (extension ID `saropa.drift-viewer` unchanged; `package.json` description updated). README feature lists refreshed from each member's changelog: Capture (signal-delta API, export redaction, settings migration), Lints (rule disable from Rules & Tiers, scan flags), Drift (SQL Console, column-name suppression), Workspace (Release Board, HubGrid), Chats (Activity diagram, New session, Clean up, simplified Account & Usage). Description updated (`package.json`). The pack keeps `saropa.saropa-log-capture`: `saropa.saropa-capture` was an accidental duplicate listing that has been unpublished (Capture bug 127), so bundling it would install nothing.

## [1.0.9]

This release adds Saropa Chat Explorer, a search tool for Claude Code session history, as the fifth extension in the suite. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-9)

### Added

- **Saropa Chat Explorer added to the suite** — `saropa.claude-chat-explorer` is now bundled in `extensionPack`, making the suite a five-extension install. Saropa Chat Explorer is full-text search of your Claude Code session history: find a session by any word, file, command, branch or PR, see which session edited a file, check a session's git state, and resume it from the sidebar. The README "What's Included" section, "Better Together" integrations, suite description, keywords, and architecture diagram were updated to include it, and its icon was added to `images/` (`package.json`, `README.md`, `images/icon_saropa_chat_explorer.png`).

## [1.0.8]

This release adds Saropa Workspace, a project-aware launcher for files and scripts, as the fourth extension in the suite. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-8)

### Added

- **Saropa Workspace added to the suite** — `saropa.saropa-workspace` is now bundled in `extensionPack`, making the suite a four-extension install. Saropa Workspace is a project-aware launcher: pin any file or script as a favorite (single-click opens, double-click runs), with project/global scopes, scheduling, auto-detected recipes, groups, and run-target inference. The README "What's Included" section, "Better Together" integrations, suite description, keywords, and architecture diagram were updated to include it, and its icon was added to `images/` (`package.json`, `README.md`, `images/icon_saropa_workspace.png`).

## [1.0.7]

This is a maintenance release that stops the publishing process from leaving an empty Unreleased heading in the changelog. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-7)

### Changed

- **Version promotion no longer leaves an empty `[Unreleased]` placeholder** — when promoting `## [Unreleased]` to a numbered release, the publish script now renames the heading in place instead of seeding a fresh empty `## [Unreleased]` above the new version. An empty heading directly above the latest release was noise; the next release's changes get a new `## [Unreleased]` heading when they are written (`scripts/modules/version.py`).

## [1.0.6]

This release makes publishing new versions more reliable and updates the README descriptions of Log Capture and Drift Advisor. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-6)

### Added

- **Automatic version bump from `[Unreleased]`** — the publish script now promotes a non-empty `## [Unreleased]` section to a new numbered release before packaging: it bumps the latest version (patch by default, override with `--bump major|minor|patch`), renames the heading to the new version, and seeds a fresh empty `## [Unreleased]`. This prevents the "version already exists and cannot be modified" Marketplace rejection that occurred when changes accumulated under `[Unreleased]` while the version parser kept reusing the last numbered heading (`scripts/modules/version.py`, `scripts/publish.py`).
- **Final safety commit after publish** — once the version is live, the script commits and pushes any remaining working-tree changes (e.g. edits made during browser upload) so no released code is left unsaved. This post-publish commit is non-fatal: since the release already succeeded, a commit/push straggler only warns instead of aborting (`scripts/modules/git.py`, `scripts/publish.py`).

### Fixed

- **Publish script no longer aborts when npm's global bin is off PATH** — `ensure_vsce`/`ensure_ovsx` previously failed with "vsce was installed but is not on PATH" whenever the npm global prefix (e.g. `C:\Users\<user>\AppData\Roaming\npm`) was missing from the shell PATH, even though the install succeeded. They now resolve the prefix via `npm config get prefix` and prepend the global bin directory to the process PATH before the reachability check, so every `vsce`/`ovsx` subprocess works regardless of shell PATH state (`scripts/modules/npm_tools.py`).

### Changed

- **README feature list** — added Log Capture's Crashlytics & Vitals panel (Firebase crash issues, crash-free users/sessions, trend sparklines, issue archiving, background alerts) and the interactive Session Flow Map to the Log Capture section, and clarified Drift Advisor's security posture as secure-by-default (loopback-only binding, no wildcard CORS).

## [1.0.5]

This release gives the suite a new icon, shows each extension's icon in the README and reorganizes the image files. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-5)

### Changed

- **Reorganized image assets** — moved screenshots from `assets/screenshots/` to `images/screenshots/` and removed the `assets/` folder. All images now live under a single `images/` directory.
- **Extension icons in README** — replaced emoji headings with inline icons for each extension (Log Capture, Lints, Drift Advisor), copied from sibling projects.
- **New suite icon** — hierarchy diagram icon replacing the previous log-viewer style icon, with SVG source and Python conversion script (`scripts/svg_to_png.py`).

## [1.0.4]

This release makes publishing more dependable with access token checks, a browser upload fallback, confirmation that each new version is live and clearer error messages, and also updates the README feature list. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-4)

### Added

- **PAT validation with automatic browser fallback** — the publish script checks `VSCE_PAT` (via `vsce verify-pat`) and `OVSX_PAT` before any expensive work. If PATs are missing or invalid (MFA, billing, Azure DevOps org issues), it automatically falls back to browser-based upload: opens the Marketplace management page and highlights the `.vsix` in Explorer so you can drag-and-drop via ⋮ → Update. No flags or CLI knowledge needed.
- **Post-publish verification polling** — after publishing (CLI or browser upload), the script polls the VS Code Marketplace and Open VSX Registry every 15 seconds (up to 5 minutes) until the new version is live, confirming the release actually landed.
- **New modules**: `auth.py` (token validation), `verify_publish.py` (registry polling).

### Changed

- **Improved publish error messages** — `publish_marketplace.py` now detects PAT/auth failures specifically and includes targeted remediation hints instead of a generic "check the log" message.
- **README.md** — updated feature list

## [1.0.3]

This release changes the publishing process so that the changelog sets the version number and all changes are committed and pushed before publishing. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-3)

### Changed

- **CHANGELOG.md is now the version source of truth** — the publish script reads the first `## [x.y.z]` heading from CHANGELOG.md and automatically syncs package.json to match. The `--patch`, `--minor`, and `--major` flags have been removed.
- **Git commit & push before publish** — the script now commits all outstanding changes and pushes to the remote before publishing. After a successful publish, an annotated `vX.Y.Z` tag is created and pushed.

## [1.0.2]

This release rewrites the README around what each extension does, adds screenshots and moves publishing instructions to a separate contributor document. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-2)

### Added

- **Screenshots section in README** — added screenshots from all three extensions: Log Capture (log viewer with severity markers, SQL query view), Lints (memory leak detection, AI solver), and Drift Advisor (health check, performance profiler). Images stored locally in `images/screenshots/`.

### Changed

- **CHANGELOG.md is now the version source of truth** — the publish script reads the first `## [x.y.z]` heading from CHANGELOG.md and automatically syncs package.json to match. The `--patch`, `--minor`, and `--major` flags have been removed.
- **Git commit & push before publish** — the script now commits all outstanding changes and pushes to the remote before publishing. After a successful publish, an annotated `vX.Y.Z` tag is created and pushed.
- **README rewritten** — removed publishing workflow and internal dev details. README now focuses on what each extension does, why to install them together, and how to get started.
- **License link** — MIT license text in README is now a clickable link to the LICENSE file.
- **Publishing docs moved to CONTRIBUTING.md** — publish script usage, environment variables, and requirements are now in a separate contributor document.

## [1.0.1]

This release adds publishing to the Open VSX Registry, used by editors such as VS Codium, along with more thorough checks and logging during publishing. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-1)

### Added

- **Open VSX publishing** — publish script now publishes to both the VS Code Marketplace and the Open VSX Registry (used by VS Codium, Gitpod, Eclipse Theia). Controlled via `OVSX_PAT` env var; skippable with `--skip-ovsx`.
- **Auto-update of CLI tools** — vsce and ovsx are automatically updated to the latest version before each publish run, preventing mid-publish "outdated version" warnings.
- **Git integration** — after a successful publish, creates an annotated `vX.Y.Z` git tag.
- **Expanded pre-flight checks:**
  - All required package.json fields (name, displayName, description, version, publisher, license).
  - `engines.vscode` field is present.
  - `categories` includes "Extension Packs".
  - LICENSE file exists on disk and matches the `license` field.
  - `repository.url` is set.
  - Icon is a valid PNG (magic-byte check).
  - `.vscodeignore` file exists to keep the .vsix clean.
  - Extension IDs in `extensionPack` have valid format and no duplicates.
  - Warns if the version is already published on the Marketplace.
  - Warns if a git tag for the version already exists.
  - Verifies Node.js is installed.
- **Colored terminal output** — errors (red), warnings (yellow), success (green), headings (cyan). Respects `NO_COLOR` env var and non-TTY pipes. Windows ANSI support enabled via `SetConsoleMode`.
- **Log files** — every run writes a full plain-text log to `reports/<yyyymmdd>/<yyyymmdd_HHMMSS>_publish.log`.
- `.vscodeignore` to exclude scripts, reports, and dev files from the .vsix package.
- `.gitignore` for .vsix files, reports, and node_modules.
- Contact email (saropa.suite@saropa.com) in README and package metadata.

### Changed

- **Modularized publish script** — split the monolithic `publish.py` into `scripts/modules/` subpackage: `color`, `log`, `npm_tools`, `checks`, `version`, `git`, `packaging`, `publish_marketplace`, `publish_openvsx`.
- Publish script now uses `shell=True` on Windows to resolve `.cmd` wrappers (fixes `FileNotFoundError` when running vsce on Windows).

## [1.0.0]

Saropa Suite installs Saropa Log Capture, Saropa Lints and Drift Viewer in one click. [saropa.com](https://saropa.com/developers/saropa-suite/changelog/#v1-0-0)

### Added

- Initial release of the Saropa Suite VS Code extension pack.
- One-click install bundles three Saropa extensions:
  - **Saropa Log Capture** (`saropa.saropa-log-capture`) - debug log tooling.
  - **Saropa Lints** (`saropa.saropa-lints`) - Dart/Flutter lint rules.
  - **Drift Viewer** (`saropa.drift-viewer`) - drift analysis tooling.
- Extension pack icon and marketplace metadata.
- Publish script (`scripts/publish.py`) for automated VSIX packaging and marketplace publishing.
