# BUG: Extension pack cannot show the shared "please rate" prompt

**Status: Open**

<!-- Status values: Open → Investigating → Fix Ready → Closed -->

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

---

## Acceptance criteria

- [ ] Owner decision recorded in this file.
- [ ] Option 1: the report is closed with no code change.
- [ ] The `extensionPack` id observation is confirmed or refuted and handled in its own issue.

---

## Changes Made

## Commits
