# README screenshots with retired product names: interim fix

The suite README showed screenshots containing retired product names ("Saropa Chat Explorer", "Saropa Log Capture", "Saropa Drift Advisor"). The Chats image is replaced and the other three stale images are no longer referenced; the bug stays open until retakes exist.

## Finish Report (2026-11-30)

Scope: documentation and one image. No code, tests or localized strings are affected, and the repo tracks no test files.

### Changes
- `images/screenshots/chats_session_manager_and_activity.png`: replaced with the current capture from the Saropa Chats repo.
- `README.md`: removed the Capture, Lints and Workspace screenshot lines.
- `CHANGELOG.md`: added a `Fixed` entry under `[Unreleased]`. `package.json` stays at 1.1.0.
- `bugs/BUG_DOCS_README_SCREENSHOTS_OLD_PRODUCT_NAMES.md`: corrected the affected image list, recorded root cause, evidence and remaining work.

- `.vscodeignore`: the package no longer includes `bugs/`, `plans/`, `.saropa/`, `.vscode/` or `images/screenshots/`.

### Open
- Retake the Capture, Lints, Workspace and `health.png` screenshots from a demo project.
- The three unreferenced stale PNGs stay in the repo because the published 1.1.0 listing loads them from GitHub.
- The new Chats image shows placeholder bars in its Account & Usage panel and real session titles from the Chats project.

Tracking: `bugs/BUG_DOCS_README_SCREENSHOTS_OLD_PRODUCT_NAMES.md`.
