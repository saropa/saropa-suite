# BUG: package.json `main` makes VS Code stop 1.2.0 updates with an "executable code" warning

**Status: Closed**

<!-- Status values: Open → Investigating → Fix Ready → Closed -->

Created: 2026-11-30
Component: Manifest
File: `package.json` (lines 15-18), `src/extension.js`, `src/ratePrompt.js` (line numbers as of 1.2.0; both source files are since deleted)
Severity: High
Closed: 2026-11-30

Fixed in 1.2.3: the suite is code-less (`e7caa9a`), and publishing blocks any code (`a2ecce5`). Sections from Summary through Root Cause describe 1.2.0 as it was when this report was filed.

---

## Summary

Release 1.2.0 added executable code to what was a pure extension pack. VS Code does not auto-update an installed code-less version to it, and a manual update shows this dialog:

> **Update Saropa Suite Extension**
>
> The update for Saropa Suite extension introduces executable code, which is not present in the currently installed version.
>
> Would you like to update the extension?
>
> Update / Review / Cancel

The owner describes the need as a simple "please rate" prompt with a store link. What shipped is a 672-line prompt module plus a 66-line entry point.

---

## Owner Statements (verbatim)

1. "This is simply a prompt. It can have a link to the store to say, please rate. What have you implemented?"
2. "I never told you to remove the ratings reminder. Why is there executable code?"
3. "i dont want shared ratings. be standalone!" (meaning not yet confirmed; not interpreted in this report)

On statement 2: the reminder is present in the source tree (`src/ratePrompt.js`, `src/extension.js`, last changed in `00a7dc7`) and in `saropa-suite-1.2.0.vsix`. The executable code is the reminder.

---

## Attribution Evidence

The defect is in files this repo owns.

```text
package.json:15:    "main": "./src/extension.js",
package.json:16:    "activationEvents": [
```

**Owned files:** `package.json:15-31`, `src/extension.js`, `src/ratePrompt.js`, `test/extension.test.js`, `test/ratePrompt.test.js`, `.vscodeignore`, `README.md`, `CHANGELOG.md`, `bugs/ISSUE_REPORT_GUIDE.md`.

---

## Environment

- OS: Windows 11 Pro 10.0.22631
- Suite version: 1.2.0 (published to the VS Code Marketplace on 2026-11-30; `reports/20261130/20261130_095300_publish.log` records "VS Code Marketplace shows v1.2.0")
- VS Code version on the maintainer's machine: 1.148.0
- Previous release: 1.1.0 (no `main`, no `activationEvents`)
- Open VSX state of 1.2.0: unverified (the publish log has no Open VSX publish step)

---

## Steps to Reproduce

1. Have a code-less version of the suite installed (1.1.0).
2. Let 1.2.0 become available.
3. ACTUAL: auto-update skips the suite. EXPECTED: it updates without intervention.
4. Press **Update** on the extension.
5. ACTUAL: the dialog quoted in Summary.

**Frequency:** Every update from a code-less version to a version with `main` or `browser` (from VS Code source, below). Not reproduced by this investigation in a live VS Code instance; the dialog text is the one the owner reports and matches the source.

---

## Expected Behavior

The suite asks for a rating with a link to the store.

Whether an update warning is acceptable as the price of that is an owner decision. See "The Constraint".

---

## Actual Behavior

- Users updating from a code-less version get the warning and are not auto-updated.
- Until they accept, they also do not receive the other 1.2.0 changes, including the `extensionPack` fix that makes Saropa Capture install with the suite (`373ecb7`).
- Neither `CHANGELOG.md`, `README.md`, nor the reports under `plans/history/2026.11/` mention this dialog (no match for "executable" or "consent"). The original options and the finish report's "Unverified" list do not include it.

---

## The Constraint

**A notification shown by the suite itself needs JavaScript:** a `main` (or `browser`) entry point exporting `activate()`, plus an activation event. The [activation events documentation](https://code.visualstudio.com/api/references/activation-events) states that an extension must export `activate()` from its main module.

**The warning does not depend on code size.** Verified in the public VS Code source on the `main` branch (not the exact 1.148.0 build):

- `src/vs/workbench/contrib/extensions/browser/extensionsWorkbenchService.ts`, `shouldRequireConsentToUpdate` (about line 2562). It asks for consent when the installed manifest has no `main` and no `browser`, and the new version executes code (gallery `executesCode` property, or `main` / `browser` in the gallery manifest). No line or file count is involved.
- Same file, auto-update loop (about line 2475): an extension that needs consent is skipped and logged as "Auto update consent required for extensions".
- `src/vs/workbench/contrib/extensions/browser/extensionsActions.ts` (about line 1055): the manual update action shows the Update / Review / Cancel dialog. **Review** opens the Changelog tab and does not update.
- The same check has a second, separate message for re-published listings (UUID change). It is not the one reported here.

So a three-line prompt triggers the same dialog as the 738 lines that shipped. Reducing the code reduces what a reviewer has to read; it does not remove the dialog.

A public third-party report of the same dialog: [ronnidc/vscode-nunjucks issue 55](https://github.com/ronnidc/vscode-nunjucks/issues/55).

---

## What Was Built

### Size

| File | Total lines | Non-blank, non-comment lines |
|---|---|---|
| `src/extension.js` | 66 | 31 |
| `src/ratePrompt.js` | 672 | 340 |
| **Source total** | **738** | **371** |
| `test/extension.test.js` | 104 | not counted |
| `test/ratePrompt.test.js` | 536 | not counted |
| **Test total** | **640** | 46 tests (4 + 42), 46 pass on 2026-11-30 |

History: `bd68785` added 57 + 429 source lines and 79 + 325 test lines. `00a7dc7` (the hardening commit, 18 minutes later) brought them to the totals above.

For comparison, the reference implementation named in the code (`D:\src\saropa_lints\extension\src\ratePrompt.ts`) is 110 lines.

### Activation and entry point (`src/extension.js`)

- Activates on `onStartupFinished`, in every window.
- Reads the member IDs from the running manifest's `extensionPack`.
- Passes each VS Code API into the prompt module as an injected dependency (for test stubbing).
- Registers a disposable that cancels the pending delay and releases the open-toast marker.

### When the prompt shows

- A "use" is one local calendar day on which the suite activates and at least one `extensionPack` member is returned by `vscode.extensions.getExtension`.
- First prompt on the 2nd use (days need not be consecutive).
- Threshold: `2 + deferred * 10` uses.
- One count per day across all windows.
- 10-second delay between counting the day and showing the toast.
- Nothing is counted or shown once dismissed.

### Cross-window coordination

- `lastUseDay`: a day counts once across windows.
- `claim`: a random token; when two windows count the same day at once, only the last writer shows the toast.
- `openToast` `{ token, since }`: a toast unanswered in one window blocks a new one elsewhere, for up to 7 days. Cleared on answer, on a thrown error, and (best effort) on deactivate.
- In-flight flag: one toast per window.
- `deferred` is re-read when the toast is answered, so another window's deferral is kept.
- Dismissal is re-checked after the delay.

### Clock and timezone defenses

- Stored day exactly one day ahead of today: skip counting.
- Stored day two or more days ahead: treated as bad data, counting resumes.
- Marker age compared as an absolute value (a clock set back keeps it; a far past or future timestamp expires).
- Day computed once per activation so it cannot straddle midnight.

### Stored-data defenses

- `lastUseDay` must be a real `YYYY-MM-DD` date (impossible dates rejected).
- Counts must be finite and non-negative, floored, clamped to 1,000,000.
- The marker must be `{ token: string, since: finite number }`.
- Only a literal `true` counts as dismissed.

### Failure handling

- The prompt function never throws or rejects.
- Failed count write: no toast.
- Failed marker write: toast still shows.
- Failed save after a click: warning "Saropa Suite could not save this choice, so the rating reminder may appear again." (text as shipped)
- Review page not opened: warning with a link to the review page.
- Cancellable timer so none outlives the extension.
- Errors logged to the extension host console with `[saropa-suite]`.

### Message and buttons

Message:

> Finding Saropa Suite helpful? A quick rating or review helps other developers find it, and it really motivates the people building it. Every one counts! If it could be more helpful, please raise an issue report. View the store page · Report an issue

| Button / action | Effect |
|---|---|
| `Rate on Marketplace` | `dismissed = true`, opens the Marketplace review tab |
| `Rate on Open VSX` | `dismissed = true`, opens the Open VSX review page |
| `Not now` | `deferred + 1`; status bar for 5 seconds: "Saropa Suite: the rating reminder will return later." |
| `Don’t ask again` | `dismissed = true`; status bar for 5 seconds: "Saropa Suite: the rating reminder is turned off." |
| Closing the toast | `deferred + 1`, no message |
| Inline links | no state change |

### URLs

| Use | URL |
|---|---|
| Store page (inline link) | `https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite` |
| Report an issue (inline link) | `https://github.com/saropa/saropa-suite/issues` |
| Marketplace review | `https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite&ssr=false#review-details` |
| Open VSX review | `https://open-vsx.org/extension/saropa/saropa-suite/reviews` (listing existence unverified) |

### Stored state (`globalState`)

`saropaSuite.rate.dismissed`, `saropaSuite.rate.useCount`, `saropaSuite.rate.deferred`, `saropaSuite.rate.lastUseDay`, `saropaSuite.rate.claim`, `saropaSuite.rate.openToast`.

No settings, no commands, no network calls made by the code. English only.

### Manifest and packaging changes in 1.2.0

`package.json` (`bd68785`):

| Field | Change | Needed for the prompt |
|---|---|---|
| `main` | added, `./src/extension.js` | yes; this triggers the warning |
| `activationEvents` | added, `["onStartupFinished"]` | an activation event is needed |
| `extensionKind` | added, `["ui", "workspace"]` | placement choice |
| `capabilities` | added, untrusted and virtual workspaces supported | keeps the prompt active in those workspaces |
| `scripts.test` | added, `node --test test/*.test.js` | tests only |
| `version` | 1.1.0 to 1.2.0 | release |
| `homepage` | GitHub README to `https://saropa.com/developers/` | no (separate changelog backlink item) |

`extensionPack` was not changed by `bd68785`. `engines.vscode` is unchanged (`^1.74.0`).

Other files:

- `.vscodeignore`: excludes `test/**`, `node_modules/**` (`bd68785`), `images/icon-hierarchy.svg` (`00a7dc7`); stops excluding `CHANGELOG.md`.
- `package-lock.json`: version fields 1.0.4 to 1.2.0.
- `README.md`: "Rating Reminder" section.
- `bugs/ISSUE_REPORT_GUIDE.md`: rating prompt added as an owned code area.
- `CHANGELOG.md`: 1.2.0 "Rating reminder" entry (`71b78e2`, updated in `00a7dc7`).
- The `.vsix` ships `extension/src/extension.js` (2,957 bytes) and `extension/src/ratePrompt.js` (27,429 bytes).

---

## Gap: Described Need vs. Built

Described need (owner statement 1): a prompt, with a link to the store, saying please rate.

| Item | Part of a simple please-rate prompt with a store link | Beyond it |
|---|---|---|
| `main` + activation event | yes (unavoidable for a suite-shown notification) | |
| Message and one link or button to the store | yes | |
| One stored flag so it does not repeat every startup | yes (minimum for a non-nagging prompt) | |
| Day counting and 2nd-day threshold | | yes |
| `Not now` deferral by 10 uses | | yes |
| Separate Open VSX button | | yes |
| `Don’t ask again` button | | yes |
| "Report an issue" link and second store link | | yes |
| Member-installed check | | yes |
| 10-second settle delay and claim token | | yes |
| Open-toast marker with 7-day expiry | | yes |
| Clock and timezone defenses | | yes |
| Stored-data validation and clamping | | yes |
| Status bar confirmations and failure warnings | | yes |
| Cancellation and marker release on deactivate | | yes |
| Dependency injection and 640 lines of tests | | yes |
| `extensionKind`, `capabilities`, `scripts.test` | | yes |

---

## Where the Requirement Came From

Source: `plans/history/2026.11/2026.11.30/bug_manifest_rate_prompt_pack_without_runtime.md`.

- First version (`9f6f34e`, dated "Created: 2026-11-29"): "Every published Saropa extension is to show the same rating prompt." and "An owner decision is needed." It listed two options: "**No prompt in the pack (recommended).**" and "**Add runtime code to the pack.**" It gave the message, four button labels and review URLs.
- Closed version, "Owner decision": "**Option 2, except for localization.** The pack gets runtime code that shows the prompt, in English only [...] The message, buttons and URLs are the values in the table above, verbatim."
- Same file, "Show rule and its source": "the shared Saropa rule set used by every member (reference `D:\src\saropa_lints\extension\src\ratePrompt.ts`; rules 1–10 restated in Capture bug 129, `saropa_drift_advisor/bugs/bug_infra_rate_prompt_missing.md` and `claude-chat-explorer/bugs/proposal_ux_rate_prompt.md`). Thresholds, deferral, dismissal, in-flight guard and fire-and-forget behavior are copied unchanged." The three other-repo reports were not opened for this report.
- Same section: the day-based "use" is recorded as an adaptation because "the pack has no feature of its own".
- Same file, "Hardening after review (closing commit)": records the open-toast marker, clock handling, data validation, deferral re-read and cancellation. The file records no owner request for these.

---

## Users Who Already Accepted 1.2.0

- Their installed manifest has `main`, so later updates do not raise this warning, whether or not the code stays (`shouldRequireConsentToUpdate` returns early when the installed version has `main`).
- A later release that removes the code updates them without this dialog, and the reminder stops.
- Their `saropaSuite.rate.*` values stay unused if the code is removed (cleanup behavior unverified).
- A later release that replaces the prompt with a smaller one needs a decision on whether to honor an existing `saropaSuite.rate.dismissed = true`.
- Fresh installs of 1.2.0 do not see this update dialog (the check needs an installed version).
- The number of users on each version is unverified.

---

## Options (as presented; B selected, see Owner Decision)

| Option | Warning for users still on a code-less version | Rating prompt | Trade-offs |
|---|---|---|---|
| A. Minimal prompt: a few lines, one message, store link, one stored flag | Yes, same dialog | Yes | Small to review. Gives up deferral, cross-window and clock handling; two windows opened together can each show a toast. Replaces most of `src/ratePrompt.js` and its tests. Users on 1.2.0: no new warning. |
| B. No code; rating link in `README.md` | No, for updates from a code-less version to this release | No notification | README text is seen only by users who open the listing or details page. Removes `main`, `activationEvents`, `src/`, `test/`, and related manifest and doc entries; needs a new release. Users on 1.2.0 lose the reminder. Overlaps the first report's option 1. |
| C. Keep as is | Yes | Yes, as built | No work. 738 source and 640 test lines to maintain in a pack. Each user who accepts once is not asked again by this check. |

Notes:

- Option B: whether the Marketplace marks the new release as non-executing (`executesCode`) as soon as it is published is unverified; the source shows that value, or the gallery manifest, decides.
- Options A and C: the dialog can be explained in the README or changelog. Users see that only if they read it (**Review** opens the Changelog tab).

---

## What I Already Tried

- [x] Read `src/`, `test/`, `package.json`, `.vscodeignore`, `README.md`, `CHANGELOG.md`, `bd68785`, `00a7dc7`, `71b78e2`, `9f6f34e`
- [x] Ran `npm test`: 46 pass
- [x] Checked the consent logic in the public VS Code source
- [ ] Reproduced the dialog in a live VS Code instance
- [ ] Ran `python scripts/publish.py --dry-run`

---

## Regression Info

- Last version without the warning: 1.1.0
- First version with it: 1.2.0
- What changed: `bd68785` added `main` and `activationEvents`

---

## Root Cause

`package.json:15` declares `main`. VS Code requires consent before updating an installed extension that has no `main` or `browser` to a version that has one. The size of the code has no part in that check.

The size of the implementation is a separate matter: the recorded decision called for runtime code showing the prompt under the shared show rules, and `00a7dc7` added further cross-window, clock, data and cancellation handling.

---

## Suggested Fix

Option B: remove the code (applied; see Owner Decision).

---

## Owner Decision

Remove the code (option B). The suite is a code-less extension pack; the rating and issue report links are in `README.md`. This replaces the earlier decision for a simple standalone prompt (releases 1.2.1 and 1.2.2). Remove all code and block it permanently.

---

## Changes Made

### 1.2.3

- Deleted `src/extension.js`.
- `package.json`: removed `main`, `activationEvents` and `extensionKind`; version 1.2.3 (also `package-lock.json`). No `capabilities`, `browser` or `contributes` keys.
- `.vscodeignore`: comments no longer refer to runtime.
- `README.md`: rating request text with Marketplace, Open VSX and issue links.
- `CHANGELOG.md` (1.2.3), `bugs/ISSUE_REPORT_GUIDE.md`: updated.
- `scripts/modules/codeless.py`, `scripts/publish.py` (`a2ecce5`): publishing stops, in dry and full runs with no skip option, if `package.json` has `main`, `browser`, `activationEvents` or `contributes`, or if a `.js`, `.cjs` or `.mjs` file is in the `.vsix` list or the repository. Tests in `scripts/tests/`.
- `CLAUDE.md` (excluded from the `.vsix`), `CONTRIBUTING.md`: record the rule.

Tagged `v1.2.3`. The absence of the dialog in a live VS Code instance is unverified.

### 1.2.2 (superseded)

- `src/extension.js`: **Not now** or closing the message brings the rating request back after 10 more activations; issue and store page links added.

### 1.2.1 (superseded)

- `src/extension.js`: rewritten as the whole implementation. One message with **Rate on Marketplace** and **Rate on Open VSX**, shown once ever (`saropaSuite.rate.shown`); skipped when `saropaSuite.rate.dismissed` is `true`.
- Deleted `src/ratePrompt.js`, `test/ratePrompt.test.js`, `test/extension.test.js`. No tests remain.
- `package.json`: removed `capabilities` and `scripts.test`; kept `main`, `activationEvents` and `extensionKind`; version 1.2.1 (also `package-lock.json`).
- `.vscodeignore`: removed the `test/**` entry.
- `CHANGELOG.md` (1.2.1), `README.md`, `bugs/ISSUE_REPORT_GUIDE.md`: updated, including the update confirmation note.

The update confirmation for users on 1.1.0 or earlier remains; it is documented, not removed. The new prompt has not been run in a live VS Code instance.

---

## Commits

Fix:

- `e7caa9a` Make the suite a code-less extension pack again (1.2.3)
- `a2ecce5` Block any code in the suite at publish time

Superseded interim releases:

- `0082f73` Replace the rating reminder with a one-time rating request (1.2.1)
- `6c741c1` Use the friendlier rating request wording (1.2.1)
- `46184a9` Bring the rating request back after Not now, with issue and store links (1.2.2)

History that led to the defect:

- `9f6f34e` docs: add bug reports for changelog backlink and pack rating prompt
- `bd68785` feat: add the shared rating prompt to the suite pack
- `71b78e2` docs: record the rating reminder in the 1.2.0 changelog section
- `00a7dc7` Harden suite rating prompt and archive its report

---

## Impact

As filed against 1.2.0:

- Who is affected: users with a code-less suite version installed.
- What is blocked: automatic update to 1.2.0 and later versions that carry `main`.
- Data risk: none found.
- Frequency: once per user, until the user accepts the update.

---

## Finish Report (2026-11-30)

The owner decided to remove all code and block it permanently. Release 1.2.3 returns the suite to a code-less extension pack (`e7caa9a`); the rating and issue report links are in `README.md`. A publish-time check rejects code in the manifest or the shipped files (`a2ecce5`).

Unverified:

- Store availability of 1.2.3. A check made for this closure found neither store serving it yet. `reports/20261130/20261130_105349_publish.log` (finished 11:00 AM) records "VS Code Marketplace shows v1.2.3". Open VSX has no confirmation.
- The disappearance of the update warning has not been seen in a live VS Code instance.
