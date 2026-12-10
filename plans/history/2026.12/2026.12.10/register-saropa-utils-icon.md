# PROPOSAL: Register the Saropa Utils extension icon in the suite

**Status: Closed (2026-12-10)** — done in 1.3.0 (`07d1a93`): `images/icon_saropa_utils.png` is identical to the source `media/icon.png` and used in README "What's Included". Activity-bar SVG not applicable: the suite records member icons only in the README.

Note: this is a feature request filed in `bugs/` at the user's direction (the guide says `plans/`).

Created: 2026-12-01
Type: Pack manifest / Documentation
Related: `saropa.saropa-utils` (`D:\src\saropa_dart_utils\extension`), `plans/add-saropa-utils-to-extension-pack.md`

---

## Summary

Register the new Saropa Utils extension icon assets so the suite shows the same icon set for `saropa.saropa-utils` as for the other member extensions.

---

## Motivation

Saropa Utils 2.1.0 ships its own icons (saropa_dart_utils commit `85500e3`). The suite lists six members; the icon for this one is not registered.

---

## Behavior

Assets (repo `saropa_dart_utils`, version 2.1.0):

- Store icon: `d:\src\saropa_dart_utils\extension\media\icon.png` (256x256, RGBA)
- Activity-bar glyph: `d:\src\saropa_dart_utils\extension\media\icon-activitybar.svg` (24px, `currentColor`)
- Style: same as the `claude-chat-explorer` and `saropa_translate` icons
- Motif: dart in a target

Register both for `saropa.saropa-utils` wherever the suite records member icons.

---

## Edge Cases

1. **Icon changes in a later release** — needs discussion: whether the suite pins a version or tracks `main`.

---

## Alternatives Considered

None.

---
