# BUG: README screenshots show retired product names

**Status: Fixed**

Scope: the interim fix (stale images replaced or removed from the README). Retakes are tracked in [BUG_DOCS_README_SCREENSHOTS_NEED_RETAKE.md](../../../../bugs/BUG_DOCS_README_SCREENSHOTS_NEED_RETAKE.md).

Created: 2026-11-20
Component: Documentation
File: `README.md` (Saropa Capture, Saropa Lints and Saropa Workspace sections), `images/screenshots/`
Severity: Low

---

## Summary

README screenshots showed names the README text no longer uses ("Saropa Chat Explorer", "Saropa Log Capture", "Saropa Drift Advisor"; now "Saropa Chats", "Saropa Capture", "Saropa Drift").

---

## Attribution Evidence

The README and the images under `images/screenshots/` are committed files in this repo. Each stale image was byte-identical to its source in the member repo.

---

## Root Cause

The images were copied from the member repos as they stood, before those repos retook them after the renames, and were not checked for old names or private project content.

---

## Impact

Cosmetic. Marketplace and GitHub readers of the published 1.1.0 page see mismatched names. No functional effect.

---

## Finish Report (2026-11-30)

Scope: documentation, one image and packaging exclusions. No code, tests or localized strings are affected.

- `images/screenshots/chats_session_manager_and_activity.png`: replaced with the retaken `D:\src\claude-chat-explorer\images\sidebar_session_manager_and_activity_panel.png` ("Saropa Chats" header).
- `README.md`: removed the Capture, Lints and Workspace screenshot lines.
- `CHANGELOG.md`: added a `Fixed` entry under `[Unreleased]`. `package.json` stays at 1.1.0.
- `.vscodeignore`: the package no longer includes `bugs/`, `plans/`, `.saropa/`, `.vscode/` or `images/screenshots/`.
