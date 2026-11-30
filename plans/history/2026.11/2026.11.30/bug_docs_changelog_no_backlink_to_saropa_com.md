# BUG: CHANGELOG has no backlink to saropa.com

**Status: Fixed**

<!-- Status values: Open → Investigating → Fix Ready → Closed -->

Created: 2026-11-26
Component: Documentation / Manifest
File: `CHANGELOG.md`, `package.json` (line 40)
Severity: Low

---

## Summary

The changelog and package metadata of saropa-suite (the Saropa Suite extension pack) carry no link to saropa.com. saropa.com will publish each tool's full changelog as web pages at `https://saropa.com/developers/<slug>/changelog/` (current major) and `https://saropa.com/developers/<slug>/changelog/<N>.x/` (older majors), with per-release anchors such as `#v9-8-3`. The same text also lives on GitHub, pub.dev and the VS Code Marketplace, and those sites do not allow a canonical pointing elsewhere. With no link back, every mirror copy competes with the saropa.com page instead of pointing at it, so Google has no signal that saropa.com is the original. Background: `D:\src\saropa.com\plans\history\2026.11\2026.11.26\plan_developer_changelogs.md`, section "Being treated as the original source".

---

## Attribution Evidence

```bash
grep -rn "saropa.com/developers" CHANGELOG.md package.json
grep -n '"homepage"' package.json
grep -n '\[log\]' CHANGELOG.md
grep -n "^## \[" CHANGELOG.md | head -3
```

Findings on 2026-11-26: no `saropa.com/developers` match; homepage is `https://github.com/saropa/saropa-suite#readme`; no `[log]` match; newest heading `## [1.1.0]`; no archive file exists.

---

## Link availability

Not blocked. Verified 2026-11-30:

- `https://saropa.com/developers/saropa-suite/changelog/` and `https://saropa.com/developers/` return HTTP 200.
- Anchors `v1-0-0` through `v1-1-0` exist on the changelog page.
- `https://saropa.com/developers/saropa-suite/` returns 403; do not link it. The homepage is `https://saropa.com/developers/`.

---

## Fix

### a. Header line

`CHANGELOG.md` gets a blockquote after the intro, above `## [Unreleased]` (line 10 before the fix, above `## [1.1.0]`):

> Full release history: <https://saropa.com/developers/saropa-suite/changelog/>

An HTML comment below it records the per-release convention. No line in it starts with `## [`.

### b. Per-release link

Each of the 11 released versions (`1.0.0` through `1.1.0`) gets its own non-bulleted line under the heading (releases have no opening line to append to):

`[saropa.com](https://saropa.com/developers/saropa-suite/changelog/#vX-Y-Z)`

`## [Unreleased]` gets no link. Anchor rule: `v` plus the version with every dot replaced by a hyphen. This repo has no archive.

### c. Tooling

- `scripts/modules/version.py`: `promote_unreleased` writes the link line; the URL lives in one constant.
- `scripts/modules/checks.py`: no change. It does not parse `CHANGELOG.md`; lines 343 and 414 are warning strings.
- Tests: none existed. Added under `scripts/tests/` (stdlib `unittest`).

### d. Package, docs, packaging

- `package.json` `homepage`: `https://saropa.com/developers/`. `repository` unchanged.
- `README.md`: changelog link.
- `CONTRIBUTING.md`: link convention.
- `.vscodeignore`: ship `CHANGELOG.md` in the `.vsix` (it was excluded, so the stores did not show it). pub.dev does not apply.

### Owner decisions

Back-fill all 11 releases; add a README changelog link; ship `CHANGELOG.md` in the `.vsix`; add tooling tests.

---

## Acceptance

- The header link and the per-release links resolve (HTTP 200).
- `CHANGELOG.md` is in the `.vsix`; `scripts/` (tests included) is not.
- The `package.json` homepage shows on the Marketplace after the next publish.
- `python -m unittest discover -s scripts/tests -t .` passes.

---

## Finish Report (2026-11-30)

### Defect

Neither the changelog nor the package metadata linked back to saropa.com, so mirrored copies of the changelog gave search engines no pointer to the original.

### Changes

- `CHANGELOG.md`: header link, a per-release link on each of the 11 releases (`1.0.0` through `1.1.0`), and a note recording the convention.
- `README.md`: changelog link.
- `package.json`: `homepage` set to `https://saropa.com/developers/`.
- `.vscodeignore`: `CHANGELOG.md` is no longer excluded from the `.vsix`.
- `scripts/modules/version.py`: inserts the release link on promotion, replaces stale links, and preserves LF or CRLF line endings.
- `check_release_link` guard (in `scripts/modules/version.py`): called by `scripts/publish.py` before commit and push.
- `scripts/modules/checks.py`: warning text mentions the release link line. This supersedes the "no change" note under Fix, section c.
- `CONTRIBUTING.md`: link convention.
- `scripts/tests/test_version.py`: new tests; 24 pass via `python -m unittest discover -s scripts/tests -t .`.

### Verified (2026-11-30)

- Both URLs (`https://saropa.com/developers/saropa-suite/changelog/` and `https://saropa.com/developers/`) return HTTP 200.
- Anchors `v1-0-0` through `v1-1-0` exist on the changelog page.

### Not verified

- The Marketplace homepage and Changelog tab, until the next publish.
- Anchors for releases newer than `1.1.0`.
- `scripts/publish.py` was not executed; the guard's call order was checked by reading the code.

### Pre-existing limits (dry run since fixed; the others unchanged)

- `publish.py --dry-run` returns before the version bump. It writes no source files and runs no git add, commit, push, tag, or publish. It still may install or update global `vsce`, writes a log under `reports/`, and writes a `.vsix` of the current version. It fails if `[Unreleased]` sits below a numbered heading. `plan_promotion()` in `scripts/modules/version.py` computes the promotion without writing it. Tests are in `scripts/tests/test_publish.py`; 32 tests pass.
- `--bump` is ignored when nothing is promoted.
- Only `-` bullets count as entries under `[Unreleased]`.
