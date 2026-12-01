# Plan: add Saropa Utils (`saropa.saropa-utils`) to the extension pack

**Status: Implemented and committed (07d1a93) for 1.3.0, with follow-up fixes after it. Publish and tag are awaiting the owner. Release with a plain `python scripts/publish.py`: it releases the version package.json already declares (1.3.0) when that is above the last changelog heading, so no `--bump` is needed.**

The suite ships no code (`CLAUDE.md`). This change touches the manifest, docs and tests only. No `main`, `browser`, `activationEvents`, `contributes`, `.js`, `.cjs` or `.mjs` enters this repo.

## 1. Survey results

### The extension (source: `D:\src\saropa_dart_utils\extension\package.json`, `README.md`, `CHANGELOG.md`)

| Fact | Value | Status |
|---|---|---|
| Id | `saropa.saropa-utils` (`publisher` saropa, `name` saropa-utils) | verified |
| Display name | Saropa Utils (formerly Saropa Dart Scanner, renamed in 0.2.0) | verified |
| Version | 0.2.0 | verified |
| Min VS Code | `^1.85.0` | verified |
| Pack min VS Code | `^1.74.0` (this repo) | verified |
| Open VSX | `https://open-vsx.org/api/saropa/saropa-utils` returns namespace saropa, name saropa-utils, version 0.2.0, not deprecated | verified (API fetch 2026-12-01) |
| Marketplace | `https://marketplace.visualstudio.com/items?itemName=saropa.saropa-utils` loads a Saropa Utils page, version 0.2.0, 1 install, 0 reviews | verified (page fetch 2026-12-01) |
| Dependencies on pack members | none: no `extensionDependencies`, no `extensionPack`. Soft touch only: `src/extension-activation.ts:82` reads whether `saropa.saropa-lints` is active, to lower its scan-on-save load threshold | verified |
| Dependency on other tools | runs the `saropa_scan` CLI (bundled in platform VSIXes, else downloaded on first use after a prompt, else `dart run`); needs the Dart SDK only for the fallback | verified (README) |
| Activation | `workspaceContains:pubspec.yaml`, `workspaceContains:*/pubspec.yaml` | verified |
| Footprint for users | 23 settings under `saropaUtils.*`, commands in category "Saropa Scanner", Explorer view "Saropa Utils", Activity Bar icon, status bar item, Problems-panel diagnostics, quick fixes, report tab, one-time nudge toasts (add/upgrade `saropa_dart_utils`, at most once per session per workspace, trusted workspaces only, each action behind a modal), a scanner-download prompt | verified (README, package.json) |
| Workspace support | virtual workspaces unsupported; untrusted workspaces limited | verified |
| Release state in its own docs | README "Status": "Pre-release, not published to the Marketplace"; `CHANGELOG.md` `[0.2.0] - 2026-12-01 (unreleased)`; release pipeline "has not run", so no bundled platform binaries or manifest | verified (docs). Conflicts with the live listings above: see Q1 |
| Real-world run history | run once in VS Code 1.105.1 via code-server; desktop Electron, Windows, macOS, remote hosts, download flow unverified | verified (README) |
| Install counts | Marketplace 1, Open VSX 0 | verified (fetch) |

### This repo (verified by reading)

- `package.json`: version 1.2.3, `engines.vscode` `^1.74.0`, five-entry `extensionPack`, `description` names five tools, keywords include `dart`, `flutter`.
- `README.md`: "five" at lines 3 and 90; Foundation Library section lines 78-83 (line 83: "not a VS Code extension, so it is not bundled in the install"); diagram lines 16-51.
- `CHANGELOG.md`: `[Unreleased]` already holds Open VSX workflow notes (see Q6).
- `scripts/modules/checks.py`: `check_extension_pack_ids` (format, duplicates, prints count dynamically), `check_marketplace_listings` (`vsce show` per id, fatal if missing). No hard-coded member list or count.
- `scripts/tests/*`: `test_codeless.py` and `test_publish.py` use a fake `["saropa.example"]` pack. No test asserts the real member list or a count. `verify_publish.py`, `codeless.py`, `.github/workflows/release.yml`: no member list or count (grep for the five ids and "five" in `scripts/` and `.github/` returns nothing).
- `.vscodeignore`: no change needed (a new icon under `images/` ships; `plans/**`, `bugs/**` stay excluded).
- `images/icon-hierarchy.svg`: names no member (0 matches for workspace/chats); no change.

## 2. Wording inventory: every place to change

Replace all text below exactly as shown. "Before" is current text.

### 2.1 `package.json`

| Field | Before | After |
|---|---|---|
| `version` | `"1.2.3"` | `"1.3.0"` (publish script also syncs it from `CHANGELOG.md`; edit both) |
| `description` | `One-click install for the full integrated Saropa developer toolkit: Capture, Drift, Lints, Workspace, and Chats.` | `One-click install for the full integrated Saropa developer toolkit: Capture, Drift, Lints, Workspace, Chats, and Utils.` |
| `keywords` | ends `"flutter", "dart"` | add `"utils"` after `"dart"` (Q7) |
| `extensionPack` | five entries, last `"saropa.claude-chat-explorer"` | append `"saropa.saropa-utils"` as sixth entry (last; do not reorder others) |
| `engines.vscode` | `^1.74.0` | `^1.85.0` (owner decision, Q4: matches the Saropa Utils minimum) |

Add nothing else. No `main`, `activationEvents`, `contributes`, `extensionDependencies`.

### 2.2 `README.md`

1. Line 3. Before: `**Saropa Suite** bundles five powerful VS Code extensions to fortify your Flutter and Dart development workflow, providing persistent capture of debug output, strict behavioral analysis, comprehensive local database diagnostics, a fast project-aware launcher for your files and scripts, and full-text search of your Claude Code session history.`
   After: `**Saropa Suite** bundles six powerful VS Code extensions to fortify your Flutter and Dart development workflow, providing persistent capture of debug output, strict behavioral analysis, comprehensive local database diagnostics, a fast project-aware launcher for your files and scripts, full-text search of your Claude Code session history, and a scanner that finds hand-written code a library function already replaces.`
2. "What's Included": add a sixth entry after Saropa Chats (line 72) and its screenshot (line 74). Icon `images/icon_saropa_utils.png` (new asset, Q5). Text written fresh, one sentence of what it does plus a link; do not paste its README:
   ```
   ### <img src="images/icon_saropa_utils.png" width="28" align="top"> [Saropa Utils](https://marketplace.visualstudio.com/items?itemName=saropa.saropa-utils)
   **Finds code a library function already replaces.** Scans Dart and Flutter projects for hand-written code that a `saropa_dart_utils` member replaces and for repeated code worth extracting, with one-click quick fixes. Activates only in workspaces with a `pubspec.yaml`. [Full README](https://github.com/saropa/saropa_dart_utils/blob/main/extension/README.md)
   ```
   Do not repeat commands, settings, scanner download, or version-sync behavior from its README.
3. "Foundation Library" section, lines 78-83. Before heading: `## 📦 Foundation Library: Saropa Dart Utils`. After: keep the heading. Replace line 83. Before: `A pure Dart **library**, not a VS Code extension, so it is not bundled in the install. It is the suite's remediation layer: the safe primitives the other tools' fixes steer you toward, plus a `suggest_saropa_utils` scanner that finds hand-rolled code the library already solves. [Full README](https://github.com/saropa/saropa_dart_utils/blob/main/README.md)`
   After: `A pure Dart **library**, so the package itself is not part of the install; add it to your `pubspec.yaml`. It is the suite's remediation layer: the safe primitives the other tools' fixes steer you toward. **Saropa Utils**, included above, is the VS Code extension that finds hand-rolled code the library already solves. [Full README](https://github.com/saropa/saropa_dart_utils/blob/main/README.md)`
   (Drops the `suggest_saropa_utils` scanner claim; unverified as current, Q8.)
4. Line 90. Before: `2. All five extensions are installed and activated automatically.` After: `2. All six extensions are installed automatically. Saropa Utils activates only in a workspace that contains a `pubspec.yaml`.`
   (The pack cannot control member activation; the old "activated automatically" claim is also loosened.)
5. "Suite Integrations" bullets (lines 11-14) and the ASCII diagram (lines 16-51): add no integration bullet; the extension has no cross-extension API with the others beyond a load check on Lints. Diagram unchanged (Q9). Making no cross-extension claim keeps the "no unverified claim" rule.
6. Rating Request section: unchanged.

### 2.3 `CONTRIBUTING.md`

No "five", member list or member-bug routing text exists (grep). No change. Add nothing unless Q10 is accepted.

### 2.4 `bugs/ISSUE_REPORT_GUIDE.md`

1. Line 7. Before: `It bundles five member extensions via `package.json` → `extensionPack` (`saropa.saropa-log-capture`, `saropa.saropa-lints`, `saropa.drift-viewer`, `saropa.saropa-workspace`, `saropa.claude-chat-explorer`)`
   After: `It bundles six member extensions via `package.json` → `extensionPack` (`saropa.saropa-log-capture`, `saropa.saropa-lints`, `saropa.drift-viewer`, `saropa.saropa-workspace`, `saropa.claude-chat-explorer`, `saropa.saropa-utils`)`
2. Line 10. `inside one of the five bundled extensions` -> `inside one of the six bundled extensions`.
3. Line 43. `User-visible behavior comes from the five member extensions.` -> `...the six member extensions.`
4. Table lines 70-76: append row `| Saropa Utils | `saropa.saropa-utils` | `D:\src\saropa_dart_utils\extension` (GitHub: `https://github.com/saropa/saropa_dart_utils`, folder `extension/`) |`. Its bugs go to that repo's `bugs/`; a suite referral file uses `REFERRAL_UTILS_<DESCRIPTION>.md`.
5. Line 408 (Packaging checklist). `pull in all five member extensions` -> `all six`.
6. Line 477. `confirm all five member extensions appear` -> `all six`.
7. Line 515. `pulls in all five member extensions` -> `all six`.
8. Lines 154 and 440-444 ("2 of 3 member extensions" example, "add/remove a member" criteria): unchanged; they are generic examples.
9. Line 33 example `PROPOSAL_ADD_FOURTH_MEMBER_EXTENSION.md`: unchanged (naming example).
10. Line 27 example referral name: unchanged. Add to the new row note: Saropa Utils is its own repo with its own bug flow; the standalone-reproduce rule applies to it unchanged.

### 2.5 Places where "not a member" wording exists

- `README.md` line 83 (changed in 2.2 item 3: "not a VS Code extension, so it is not bundled in the install" becomes the Saropa Utils extension is bundled; the library itself is not).
- Auto-memory `C:\Users\craig\.claude\projects\d--src-saropa-suite\memory\saropa-utils-not-member.md` and its line in `MEMORY.md` (`[saropa-utils not a member](saropa-utils-not-member.md) — separate extension from saropa_dart_utils; bugs go there, not in pack`). Outside this repo; update only after the owner approves the member change, and as part of the implementing session, not this plan:
  - Rename to `saropa-utils-is-member.md`. New body: `` `saropa.saropa-utils` is the sixth member of this pack's `extensionPack`. Source and bugs: https://github.com/saropa/saropa_dart_utils (folder `extension/`). Suite bugs cover only the manifest, publish toolchain and docs; its runtime bugs get a `REFERRAL_UTILS_*` file here and are filed upstream. Setup/commands/settings live in `D:\src\saropa_dart_utils\extension\README.md`; do not copy its content into suite docs. ``
  - New `MEMORY.md` line: `- [Saropa Utils is a member](saropa-utils-is-member.md) — sixth pack member; runtime bugs referred to saropa_dart_utils`
- No other file in the repo (`CLAUDE.md`, `.claude/`, `bugs/`, `plans/`, `scripts/`, `.github/`) says it is "not a member" or "not bundled" (grep for `not bundled`, `not a member`, `dart_utils` outside README and history returns nothing).

### 2.6 Historical files: do not edit

`plans/history/**` and previously released `CHANGELOG.md` sections mention "four", "five" and the old member counts; they are records and stay as they are. `plans/SPEC_saropa_workspace.md` is a spec for Workspace only; no change.

## 3. Changelog (`CHANGELOG.md`)

Add under `## [Unreleased]`, keep the existing Open VSX entries (Q6). Replace the summary line with a line that covers both, for example (the publish script appends the saropa.com link on promotion):

```
This release adds Saropa Utils to the suite, as the sixth bundled extension, and publishes to Open VSX from GitHub Actions with trusted publishing, so no Open VSX token is stored.
```

and under `### Added`, first bullet:

```
- **Saropa Utils** — the pack now installs `saropa.saropa-utils`, which finds hand-written Dart code that a `saropa_dart_utils` function replaces. Installed copies of the suite get it on update (`package.json`, `README.md`, `bugs/ISSUE_REPORT_GUIDE.md`).
```

Updating from 1.2.3 adds a member; state this plainly. The publish script promotes `[Unreleased]` to `[1.3.0]` and syncs `package.json`.

## 4. Version

Minor bump, 1.2.3 to 1.3.0: a new bundled extension is a feature, no break. Follows the 1.0.8 to 1.0.9 precedent only in being a member add; that precedent used a patch bump, so the owner may prefer 1.2.4 (Q3).

## 5. Store-visible consequences to state to the owner before publishing

1. Existing installs of the pack gain Saropa Utils on update (Marketplace and Open VSX update behavior for packs is unverified for already-installed packs; VS Code installs pack members at pack install time, and whether auto-update of the pack installs a new member is unverified). Users who uninstalled other members are not affected by this change.
2. New user-facing surface from the member: Explorer view, Activity Bar icon, status bar item, Problems diagnostics, 23 settings, notifications and a scanner-download prompt (see section 1). Everything activates only where a `pubspec.yaml` exists.
3. Pack stays code-less: the pack manifest gains one string in `extensionPack` only. The 1.2.3 "executable code" update warning concerned the pack's own manifest (`main`/`activationEvents`/`contributes`); the pack still has none, and the code-less check in `scripts/modules/codeless.py` enforces it at publish. Whether VS Code shows any warning for the added member is unverified; the member itself has `main` and `activationEvents`.
4. Engine compatibility: member needs `^1.85.0`; pack declares `^1.74.0`. On VS Code 1.74 to 1.84 the pack installs but the member is incompatible (behavior on install unverified). Q4.
5. The member's own docs call it pre-release and unreleased; its release pipeline and platform binaries have not run, so a fresh install downloads the scanner or falls back to `dart run` (needs the Dart SDK). Install counts are 1 (Marketplace) and 0 (Open VSX), so the pack would be the main distribution channel. Q1.
6. The pack's Marketplace ratings, reviews and changelog page on saropa.com will describe a six-member pack; the saropa.com changelog anchor `#v1-3-0` must exist when the link is published (not part of this repo; unverified).
7. Both stores must list the member at publish time: `check_marketplace_listings` (`vsce show`) is fatal if the Marketplace does not; Open VSX has no equivalent check (Open VSX listing verified manually above).

## 6. Tests

No test asserts the real member list, so none breaks. Add:

1. `scripts/tests/test_pack_manifest.py` (new): read the real `package.json`; assert `extensionPack` has no duplicates, every id matches `^[a-z0-9_-]+\.[a-z0-9_-]+$`, `saropa.saropa-utils` is present, and the README "What's Included" section has one `### [..](https://marketplace.visualstudio.com/items?itemName=<id>)` entry per member id (guards the count/list drift that this task fixes by hand). Comments explain why on every assertion.
2. Same file: assert no number-word count ("five", "six", "four") in README line 3 disagrees with `len(extensionPack)`. Low cost, catches the "five" drift. Maps 6 to "six".
3. Extend `scripts/tests/test_codeless.py` with one case: a pack with six ids and no code fields passes (confirms adding a member is not treated as code).
4. Run scoped: `python -m unittest discover -s scripts/tests -t .` from the repo root (Python from `D:\Tools\Python\Python314\python.exe`).
5. `python scripts/publish.py --dry-run` after the edits: runs the pre-flight checks, the Marketplace listing check for all six ids, the code-less check and packaging; it edits and publishes nothing.

## 7. Release steps (all require owner approval; none run by this plan)

1. Owner approves the change set, the version (Q3) and the member's release state (Q1).
2. Implement the edits in sections 2 and 3 and the tests in section 6 on a branch or master per owner preference; commit with a descriptive subject and body, only the files touched.
3. `python scripts/publish.py --dry-run`; read the log under `reports/<yyyymmdd>/`.
4. **Owner approval gate.** Full publish: `python scripts/publish.py` (needs `VSCE_PAT` or `vsce login`). It syncs the version, publishes to the Marketplace after its own confirmation prompt, commits, creates tag `v1.3.0` and pushes it.
5. **The tag push is the Open VSX publish trigger** (`.github/workflows/release.yml`, trusted publishing, no token). It needs the one-time Trusted Publisher registration listed in `CONTRIBUTING.md` (status unverified for this repo) and a public repository. Check the Actions page; a green local run does not mean Open VSX has 1.3.0. Retry: `gh workflow run release.yml --repo saropa/saropa-suite -f tag=v1.3.0`.
6. Verify: `code --install-extension saropa-suite-1.3.0.vsix` on a clean profile shows six members; open a Dart workspace and confirm Saropa Utils activates, open a non-Dart one and confirm it does not.
7. Update the auto-memory note (section 2.5) and move this plan to `plans/history/YYYY.MM/YYYY.MM.DD/add-saropa-utils-to-extension-pack.md` (completion date).

## 8. Risks

- Member is documented as pre-release/unreleased while listed live; a defect in it shows under the Saropa Suite name in users' extension lists (attribution rules in `ISSUE_REPORT_GUIDE.md` route these upstream).
- Engine mismatch (1.74 pack vs 1.85 member).
- Added notifications and a scanner download prompt in Dart workspaces for every pack user.
- README claims drift: this plan removes the `suggest_saropa_utils` claim and makes no integration claim.
- A new icon asset enters the repo (blast-radius gate, Q5).

## 9. Owner decisions

1. Bundle `saropa.saropa-utils` 0.2.0 now: yes.
2. Add it to the pack now: yes.
3. Version: 1.3.0.
4. Raise `engines.vscode` to `^1.85.0`: yes. VS Code 1.74 to 1.84 can no longer install the pack (stated in the changelog; README and changelog compatibility text updated).
5. Icon: copied byte-for-byte from `D:\src\saropa_dart_utils\extension\media\icon.png` to `images/icon_saropa_utils.png` (256x256, 27,442 bytes).
6. Fold the `[Unreleased]` Open VSX notes into 1.3.0: yes.
7. Keyword `utils`: yes.
8. Drop the `suggest_saropa_utils` README claim: yes.
9. Diagram box and integration bullet: no (as recommended).
10. "Adding a member extension" checklist in `CONTRIBUTING.md`: yes.

Implemented: edits in sections 2 and 3, tests in section 6 (`scripts/tests/test_pack_manifest.py`, new case in `scripts/tests/test_codeless.py`). Not run: publish, tag, release.
