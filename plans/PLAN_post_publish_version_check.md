# Plan: post-publish version check for both stores

**Type:** Tool plan
**Priority:** Low
**Status:** Not started. Not scheduled for implementation.

## Goal

After a release, confirm that the VS Code Marketplace and Open VSX both serve the new version of this extension pack. The check must also be runnable on its own, without publishing anything.

## Background

- `scripts/publish.py` publishes to the Marketplace from the local machine.
- Open VSX is published by `.github/workflows/release.yml`, which the tag push starts. It therefore lags the local publish. `--openvsx-local` is the fallback that uploads from the local machine.
- The Marketplace takes minutes to validate an upload before serving it.

## What already exists

Extend this code; do not add a second checker.

| Where | What it does |
|---|---|
| `scripts/modules/verify_publish.py`, `poll_until_live(publisher, name, version, *, check_ovsx, cwd)` | Polls every `POLL_INTERVAL_SECONDS` (20) up to `MAX_WAIT_SECONDS` (1800). Prints elapsed time. Warns on timeout without failing. Returns `None`. |
| Same file, `_check_marketplace` | Runs `vsce show <id> --json` through `log.run`. |
| Same file, `_check_openvsx` | Runs `curl` against `https://open-vsx.org/api/<publisher>/<name>`. |
| Same file, `_elapsed_str`, `_pending_names` | Progress formatting. |
| `scripts/publish.py`, `main()` | Computes `do_check_ovsx` and calls `poll_until_live` after `tag_version`, before the final `commit_all_and_push`. |
| `scripts/publish.py`, `workflow_url(pkg)` | URL of the release workflow page. |

## Gaps

- No way to run the check on its own.
- No attempt number in the progress output.
- The timeout warning gives no store URL and no re-check command.
- `main()` prints "Saropa Suite v... is live." even when polling timed out.
- A network error and "old version still served" look the same.
- `_check_openvsx` depends on `curl`.
- No tests cover `verify_publish.py`; `scripts/tests/test_publish.py` only mocks `poll_until_live`.

## Design

1. **Bounded polling.** Keep the interval and overall timeout constants. Each request also needs its own timeout, so one hung call cannot exceed the bound.
2. **Visible progress.** Every wait line shows the attempt number, elapsed time, and the stores still pending.
3. **Per-store result.** Report the Marketplace and Open VSX separately: live, timed out, or skipped. Have `poll_until_live` return these results so the final summary in `main()` claims "live" only for confirmed stores.
4. **Network errors are retried.** A connection error, timeout, HTTP error, or unreadable response is logged and retried on the next attempt, within the same overall bound. It never raises out of the poll loop.
5. **Timeout is a warning.** For each unconfirmed store, print its URL and the re-check command. Never fail, roll back, delete a tag, or skip the final commit: the release has already happened.
   - Marketplace: `https://marketplace.visualstudio.com/items?itemName=<publisher>.<name>`
   - Open VSX: `https://open-vsx.org/extension/<publisher>/<name>`, plus `workflow_url(pkg)`, since a failed workflow run is a likely cause.
6. **Standalone flag.** Add `--verify-only` to `publish.py`. It reads publisher, name, and version from `package.json` (`load_package_json`), runs the check for both stores, and returns. Like the `--ci-*` branch, it returns before the release flow: no PAT checks, tool installs, file edits, git commands, or publishing. `--skip-openvsx` limits it to the Marketplace without requiring `--skip-tag`, so that guard in `main()` must come after this branch. The re-check command is `python scripts/publish.py --verify-only`.
7. **Dry run.** `--verify-only --dry-run` prints the expected version and the URLs it would check, and makes no network calls. (A plain `--dry-run` already returns before `poll_until_live`; its other pre-flight network checks are outside this plan.)
8. **Standard library only.** Replace `curl` with `urllib.request`. Keep `vsce show` for the Marketplace, since `vsce` is already required for releasing. In `--verify-only` mode, a missing `vsce` is reported as a Marketplace check failure rather than installed.

## Tests

Mock all network and subprocess calls and `time.sleep` / `time.monotonic`; no test touches a real store or waits in real time.

- Both stores live on the first attempt.
- Open VSX live several attempts after the Marketplace; each reported separately.
- A network error followed by success.
- Timeout: warning contains the URL and re-check command, exit status stays zero.
- Summary does not claim "live" for an unconfirmed store.
- `--verify-only` calls no publish, git, or file-writing function.
- `--verify-only --dry-run` makes no network or subprocess calls.

## Also update when implemented

The usage section of the `publish.py` module docstring, `CONTRIBUTING.md` if it lists the flags, and `CHANGELOG.md`.
