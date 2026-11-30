# BUG: Extension pack cannot show the shared "please rate" prompt

**Status: Fixed**

<!-- Status values: Open → Investigating → Fix Ready → Closed / Fixed -->

Created: 2026-11-29
Component: Manifest
File: `package.json`
Severity: Low

---

## Summary

Every published Saropa extension is to show the same rating prompt. Saropa Suite (`saropa.saropa-suite`) is a pack with no runtime code (`package.json` has no `main` and no `contributes`), so it can neither detect a "successful use" nor show a toast. An owner decision is needed.

Published: yes. Marketplace: a gallery-sourced install of 1.1.0 is present on the maintainer's machine. Open VSX: `scripts/publish.py:82` imports the Open VSX publish step, skipped with `--skip-ovsx`. The live store listings were not queried.

---

## Attribution Evidence

```bash
grep -nE '"main"|"contributes"|"activationEvents"' package.json   # 0 matches
```

---

## Options

1. **No prompt in the pack (recommended).** The member extensions each show their own prompt. No code change; record the exemption.
2. **Add runtime code to the pack.** Turns a manifest-only pack into an extension with activation, localization and tests, and a pack has no main feature whose use could be counted.

If a prompt is ever added, the pack values are:

| Item | Value |
|---|---|
| Message | Finding Saropa Suite helpful? A quick rating or review helps other developers find it, and it really motivates the people building it. Every one counts! If it could be more helpful, please raise an issue report. [View the store page](https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite) · [Report an issue](https://github.com/saropa/saropa-suite/issues) |
| Buttons | `Rate on Marketplace`, `Rate on Open VSX`, `Not now`, `Don’t ask again` |
| Marketplace review | https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite&ssr=false#review-details |
| Open VSX review | https://open-vsx.org/extension/saropa/saropa-suite/reviews |

---

## CLI

No user-facing CLI. No `bin` entry; `scripts/**` is excluded from the VSIX and holds the publish toolchain only.

---

## Related observation (separate defect, verify before acting)

`package.json:30` lists `saropa.saropa-capture` in `extensionPack` and `README.md:57` links it. The Saropa Capture repository publishes as `saropa.saropa-log-capture`, and its open bug 127 describes `saropa.saropa-capture` as an unpublished duplicate listing. This repo's issue guide also names `saropa.saropa-log-capture`. If confirmed, the pack does not install Saropa Capture.

**Confirmed and fixed** in commit `373ecb7` (`fix: bundle Capture under its real id saropa.saropa-log-capture`). The published 1.1.0 `.vsix` lists `saropa.saropa-capture` (`extension/package.json:30`), so 1.2.0 is the first release that installs Saropa Capture with the suite.

---

## Owner decision

**Option 2, except for localization.** The pack gets runtime code that shows the prompt, in English only: no l10n bundles, no `package.nls*.json`, no `vscode.l10n.t`. The message, buttons and URLs are the values in the table above, verbatim.

### Show rule and its source

Source: the shared Saropa rule set used by every member (reference `D:\src\saropa_lints\extension\src\ratePrompt.ts`; rules 1–10 restated in Capture bug 129, `saropa_drift_advisor/bugs/bug_infra_rate_prompt_missing.md` and `claude-chat-explorer/bugs/proposal_ux_rate_prompt.md`). Thresholds, deferral, dismissal, in-flight guard and fire-and-forget behavior are copied unchanged.

Adaptation of "successful use" (the pack has no feature of its own): **one use = one local calendar day on which VS Code starts with the suite enabled and at least one `extensionPack` member installed.** Activation alone never shows the prompt; it can only count the day.

1. First prompt on the 2nd use: `useCount >= 2 + deferred * 10`.
2. `Rate on Marketplace` / `Rate on Open VSX`: `dismissed = true`, open that review URL.
3. `Don’t ask again`: `dismissed = true`.
4. `Not now` or closing the toast: `deferred + 1` (10 more days).
5. `dismissed` → return before counting or showing.
6. State in `globalState`: `saropaSuite.rate.dismissed`, `.useCount`, `.deferred`, plus `.lastUseDay` (a day counts once across all windows), `.claim` (cross-window tie-break) and `.openToast` (`{ token, since }` while a toast is open in some window).
7. One toast per window (in-flight flag); across windows, at most one count per day, and when two windows count the same day at once, only the last writer of `.claim` shows the toast after a 10-second settle delay. A window that would prompt while another window's `.openToast` marker is younger than 7 days counts the day but shows no toast; the marker is cleared when the toast is answered or the window deactivates (best-effort), and expires after 7 days otherwise.
8. Fire-and-forget; never throws or rejects into activation.
9. Inline links change no state.

---

## Acceptance criteria

- [x] Owner decision recorded in this file.
- [ ] ~~Option 1: the report is closed with no code change.~~ Not applicable: Option 2 chosen.
- [x] The `extensionPack` id observation is confirmed or refuted and handled in its own issue (confirmed; fixed in `373ecb7`).
- [x] Message text and four button labels match the table exactly (unit-tested).
- [x] Unit tests cover threshold, deferral, dismissal, same-day and cross-window cases, and failure paths (`node --test test/*.test.js`: 46 pass).
- [x] Tests are not in the `.vsix`; `src/extension.js` and `src/ratePrompt.js` are (`vsce ls`).
- [ ] Toast seen in an Extension Development Host, light and dark theme, both links rendered as links (unverified).
- [ ] Two windows opened at once on the 2nd day show one toast, not two (unverified; depends on `globalState` propagating between windows within the settle delay).

---

## Changes Made

- `src/ratePrompt.js` (new): constants (message, labels, URLs, keys, thresholds), pure decision logic (`sanitizeState`, `localDayKey`, `decideActivation`, `resolveChoice`) and the injected-deps glue `maybePromptForRating`. Every click has a visible outcome: rate buttons open the browser, or show a warning with the review link when `openExternal` fails or returns false; `Not now` and `Don’t ask again` confirm in the status bar; a failed state write after a click shows a warning.
- `src/extension.js` (new): `activate` wires the real `vscode` API into `maybePromptForRating`; member ids are read from the running manifest's `extensionPack`; a disposable cancels a pending toast on deactivate.
- `test/ratePrompt.test.js`, `test/extension.test.js` (new): `node --test`, `vscode` stubbed; 27 tests.
- `package.json`: version 1.2.0; added `main`, `activationEvents: ["onStartupFinished"]`, `extensionKind: ["ui", "workspace"]`, `capabilities` (untrusted and virtual workspaces supported, since the prompt reads no workspace files), `scripts.test`. `extensionPack` unchanged. `engines.vscode ^1.74.0` covers every API used (`onStartupFinished` 1.46, `context.extension` 1.55, `capabilities` 1.56).
- `.vscodeignore`: excludes `test/**` and `node_modules/**`.
- `README.md`: new "Rating Reminder" section.
- `bugs/ISSUE_REPORT_GUIDE.md`: the rating prompt is now an owned area; member count corrected from three to five, with Workspace and Chats in the member table.
- `CHANGELOG.md`: `[Unreleased]` promoted to `[1.2.0]` with a "Rating reminder" entry.

### Hardening after review (closing commit)

- `src/ratePrompt.js`: open-toast marker (`saropaSuite.rate.openToast`) so a toast still unanswered in one window blocks a new one in windows started on later days; written before the toast, cleared after the answer or a throw, released on deactivate, 7-day TTL as backstop (age compared as an absolute value, so a clock set back a few hours keeps it and a far-off timestamp expires).
- `src/ratePrompt.js`: clock and timezone: a stored day exactly one day ahead of today (westward timezone change, clock set back) skips counting; two or more days ahead is treated as a bad stored value and counting resumes, so a once-wrong future clock cannot freeze the reminder.
- `src/ratePrompt.js`: stored state validation: `lastUseDay` must be a real `YYYY-MM-DD` date, counts are clamped to 1,000,000, the marker must be `{ token: string, since: finite number }`; anything else is ignored.
- `src/ratePrompt.js`: `Not now` / closing re-reads `deferred` when the toast is answered, not when it opened, so a deferral stored meanwhile by another window is not lost.
- `src/ratePrompt.js`, `src/extension.js`: `createCancellation` owns the settle-delay timer; deactivation clears the timer and releases the wait instead of leaving it to fire.
- `test/ratePrompt.test.js`, `test/extension.test.js`: 19 new tests (46 total).
- `package-lock.json`: version fields aligned to 1.2.0 (were 1.0.4).
- `.vscodeignore`: excludes the unreferenced `images/icon-hierarchy.svg`; `vsce ls` now lists 12 files (CHANGELOG, LICENSE, package.json, README, 6 images, 2 `src/` files).
- `README.md`, `CHANGELOG.md`: describe the open-toast and clock behavior.

## Commits

- `373ecb7` fix: bundle Capture under its real id saropa.saropa-log-capture (#1) (the related `extensionPack` id observation)
- `bd68785` feat: add the shared rating prompt to the suite pack (`src/`, `test/`, `package.json`, `.vscodeignore`, `bugs/ISSUE_REPORT_GUIDE.md`)
- `71b78e2` docs: record the rating reminder in the 1.2.0 changelog section (`CHANGELOG.md`)
- Closing commit (the commit that moves this file to `plans/history/`): the later hardening listed above.

---

## Finish Report (2026-11-30)

### Defect

Saropa Suite was a manifest-only extension pack (no `main`, no `contributes`), so it had no way to count a successful use or show the rating notification that every published Saropa extension shows. Option 2 was chosen: runtime code in the pack, English only.

### Design

- `src/extension.js`: `activate` runs on `onStartupFinished`, passes the `vscode` APIs to `maybePromptForRating` as injected dependencies, reads member ids from the manifest's `extensionPack`, and registers a disposable that cancels the pending delay and releases the open-toast marker.
- `src/ratePrompt.js`: pure decision functions (`sanitizeState`, `localDayKey`, `decideActivation`, `resolveChoice`) with a thin asynchronous wrapper. One use is one local day with at least one member installed. The first prompt is on the 2nd use, each deferral adds 10 uses, and either rate button or the opt-out button ends it. A 10-second settle delay and a claim token select one window.

### Hardening

- Open-toast marker with a 7-day expiry, so an unanswered toast in one window blocks a second one in a window started on a later day.
- The deferral count is re-read when the toast is answered, so a deferral stored meanwhile by another window is kept.
- Clock handling: a stored day exactly one day ahead skips counting; two or more days ahead is treated as a bad value and counting resumes.
- Corrupted state: invalid day keys and markers are ignored, and counts are clamped to 1,000,000.
- Timer disposal: deactivation clears the settle-delay timer and releases the wait.
- VSIX exclusion: `test/**`, `node_modules/**` and `images/icon-hierarchy.svg` are not packaged.
- Lockfile: `package-lock.json` version fields aligned to 1.2.0.

### Tests

`node --test test/*.test.js`: 46 tests, 46 pass, 0 fail. The `vscode` API is stubbed. `vsce ls` lists 12 files, including both `src/` files and no tests.

### Release state

Recorded under `[1.2.0]` in `CHANGELOG.md`. Not published.

### Unverified

- No run in a live VS Code instance.
- Cross-window `globalState` propagation within the 10-second settle delay.
- Clearing of the open-toast marker when a window closes.
- Toast rendering and inline links in light and dark themes.
- `getExtension` member detection in remote and WSL windows.
- Existence of the Open VSX listing.
- `openExternal` resolving false when the user cancels.
