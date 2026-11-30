# BUG: CHANGELOG has no backlink to saropa.com

**Status: Open**

<!-- Status values: Open → Investigating → Fix Ready → Closed -->

Created: 2026-11-26
Component: Documentation / Manifest
File: `CHANGELOG.md`, `package.json` (line 40)
Severity: Low

---

## Summary

The changelog and package metadata of saropa-suite (the Saropa Suite extension pack) carry no link to saropa.com. saropa.com will publish each tool's full changelog as web pages at `https://saropa.com/developers/<slug>/changelog/` (current major) and `https://saropa.com/developers/<slug>/changelog/<N>.x/` (older majors), with per-release anchors such as `#v9-8-3`. The same text also lives on GitHub, pub.dev and the VS Code Marketplace, and those sites do not allow a canonical pointing elsewhere. With no link back, every mirror copy competes with the saropa.com page instead of pointing at it, so Google has no signal that saropa.com is the original. Background: `D:\src\saropa.com\plans\PLAN_DEVELOPER_CHANGELOGS.md`, section "Being treated as the original source".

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

## Blocked on

Do not ship any saropa.com link until that URL returns HTTP 200. The pages are not live yet as of 2026-11-26. Check before merging:

```bash
curl -sI https://saropa.com/developers/saropa-suite/changelog/
curl -sI https://saropa.com/developers/
```

Every URL must answer `HTTP/... 200`. A 404 means the link is not shippable.

---

## Fix

### a. Header line

Add one line to `CHANGELOG.md` (headings are `## [x.y.z]`, newest `## [1.1.0]`; the file has no maintenance comment) directly under the title/intro, above the first version heading and outside the HTML maintenance comment:

> Full release history: <https://saropa.com/developers/saropa-suite/changelog/>

### b. Per-release link

No `[log](...)` convention exists in this repo (no match in `CHANGELOG.md`). Add one fresh: each release's opening line ends with `[saropa.com](https://saropa.com/developers/saropa-suite/changelog/#vX-Y-Z)`, with the version taken from the heading (`## [1.1.0]` becomes `#v1-1-0`). Document the convention in the changelog header (a short note above the first release; there is no maintenance comment to extend). Back-fill the existing releases or apply the convention from the next release only; owner decision.

Anchor rule: take the version, replace every dot with a hyphen, prefix `v` (`9.8.3` becomes `#v9-8-3`). This repo has no archive, so every release uses `/changelog/#vX-Y-Z`.

Update the maintenance-comment instructions (or the header note, where no maintenance comment exists) AND the tooling and its tests:

- scripts/modules/version.py (reads the latest `## [x.y.z]` heading as the version source of truth)
- scripts/modules/checks.py (lines 343 and 414 validate the heading format; confirm the new link line does not break the heading parser)
- `tests for both, if present under scripts/`

### c. Package metadata

- `package.json` line 40: `"homepage": "https://github.com/saropa/saropa-suite#readme"` becomes `"homepage": "https://saropa.com/developers/"`.
- Keep `repository` as it is.

---

## Acceptance

- The header link and the per-release links resolve (HTTP 200).
- The `package.json` homepage shows on the Marketplace after the next publish.
- The tooling tests pass: the tests for `scripts/modules/version.py` and `scripts/modules/checks.py`.
