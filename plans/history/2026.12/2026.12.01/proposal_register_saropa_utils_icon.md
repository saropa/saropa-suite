# PROPOSAL: Register the new Saropa Utils extension icon with the suite

**Status: Closed**

Resolution: icon registered as `images/icon_saropa_utils.png` (byte-for-byte copy of `extension/media/icon.png`, 256x256) and referenced in README.md; shipped in 1.3.0.

Created: 2026-12-01
Type: Pack manifest / Documentation
Related: `D:\src\saropa_dart_utils\extension` (member `saropa.saropa-utils`), `D:\src\claude-chat-explorer` icon, `D:\src\saropa_translate` icon

Filing location: placed in `bugs/` at the owner's explicit instruction. The guide places proposals in `plans/`; move to `plans/PROPOSAL_REGISTER_SAROPA_UTILS_ICON.md` if the guide location is preferred.

---

## Summary

Saropa Utils (`saropa.saropa-utils`, extension version 0.2.0) now has its own icon files. The suite is asked to register them wherever it lists or references member-extension icons (README member table, any per-member icon reference, marketplace metadata), so the suite shows the same icon as the member extension.

---

## Motivation

Before this commit the member extension shipped no icon. Other members have icons in a shared style; Saropa Utils was the gap in the set.

Source repo: `saropa_dart_utils` (GitHub `https://github.com/saropa/saropa_dart_utils`, folder `extension/`), local `D:\src\saropa_dart_utils`.
Commit: `85500e3750f7a56d7abd0d24bb70b2b70065473e` on `main`, pushed to origin.

---

## Behavior

Files to register (absolute local paths, repo-relative paths in parentheses):

| File | Purpose | Spec |
|------|---------|------|
| `D:\src\saropa_dart_utils\extension\media\icon.png` (`extension/media/icon.png`) | Marketplace / Open VSX store icon | PNG, 256x256, RGBA |
| `D:\src\saropa_dart_utils\extension\media\icon-activitybar.svg` (`extension/media/icon-activitybar.svg`) | Activity-bar and view icon | SVG, 24 px, `currentColor` (theme-adaptive) |
| `D:\src\saropa_dart_utils\extension\scripts\make_icons.py` | Generator for both files above | Python |

Design: dart-in-target motif. Cream tile, soft border, lilac and orange accent dots, green / dark / coral palette. Matches the style of the `claude-chat-explorer` and `saropa_translate` icons.

Member manifest wiring, already committed in `D:\src\saropa_dart_utils\extension\package.json`: `"icon": "media/icon.png"`, and the Findings view uses the activity-bar SVG.

Suite-owned areas to check (suite owns `package.json`, `scripts/`, docs):

- `D:\src\saropa-suite\package.json`: `icon` field and `extensionPack` entry `saropa.saropa-utils` (the suite itself needs no change unless it embeds per-member icons).
- `D:\src\saropa-suite\README.md`: member table row for Saropa Utils.
- `D:\src\saropa-suite\scripts\` publish pre-flight: any per-member icon validation list.

---

## Edge Cases

1. **Store icon format** - the PNG is 256x256 RGBA; the publish pre-flight PNG validation must accept it.
2. **Activity-bar SVG** - uses `currentColor`; it must not be recolored or rasterized.
3. **Icon source** - the files live in the member repo; the suite references them and does not copy them unless it already copies other members' icons.

---

## Alternatives Considered

- Copy the icon files into the suite repo. Rejected unless the suite already copies other members' icons, to keep one source of truth in the member repo.

---

## Decision

<!-- Fill in when the proposal is accepted or declined -->

---

## Implementation Notes

<!-- Fill in when work begins -->

---

## Commits

- `85500e3` (saropa_dart_utils) Add Saropa Utils extension icon and activity-bar icon
