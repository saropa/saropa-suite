# BUG: README screenshots show retired product names

**Status: Open**

Interim fix applied 2026-11-30. Three screenshots need to be retaken, plus `health.png` for private content.

Created: 2026-11-20
Component: Documentation
File: `README.md` (Saropa Capture, Saropa Lints and Saropa Workspace sections), `images/screenshots/20260414_project_log_view.png`, `images/screenshots/20260401_problems_tab.png`, `images/screenshots/workspace_sidebar_schedule.png`
Severity: Low

---

## Summary

README screenshots showed names the README text no longer uses ("Saropa Chat Explorer", "Saropa Log Capture", "Saropa Drift Advisor"; now "Saropa Chats", "Saropa Capture", "Saropa Drift"). The Chats screenshot is replaced. The Capture, Lints and Workspace sections have no screenshot until new ones exist.

---

## Attribution Evidence

The README and the images under `images/screenshots/` are committed files in this repo. Each stale image is byte-identical to its source in the member repo.

```bash
git ls-files images/screenshots
grep -o 'images/screenshots/[A-Za-z0-9_]*\.png' README.md
# images/screenshots/health.png
# images/screenshots/chats_session_manager_and_activity.png
```

---

## Root Cause

The images were copied from the member repos as they stood, before those repos retook them after the renames, and were not checked for old names or private project content.

---

## Remaining Work

| Image in `images/screenshots/` | Source file | Stale text visible | Private `contacts` project content visible |
|---|---|---|---|
| `20260414_project_log_view.png` | `D:\src\saropa-log-capture\images\screenshots\20260414_project_log_view.png` | "SAROPA LOG CAPTURE" panel tab | Project name and log file path |
| `20260401_problems_tab.png` | `D:\src\saropa_lints\assets\20260401_problems_tab.png` | "SAROPA LOG CAPTURE" panel tab | Dart file names and paths |
| `workspace_sidebar_schedule.png` | `D:\src\saropa_workspace\images\screenshot.png` | "SAROPA LOG CAPTURE" panel tab; "Saropa Drift Advisor: no server found" in the status bar | Project name and script file names |

1. Retake the three screenshots with the renamed extensions installed, using a neutral demo project.
2. Replace the files in `images/screenshots/` under the same names.
3. Restore the `<img>` line directly above the next section heading:
   - Capture: `<img src="images/screenshots/20260414_project_log_view.png" alt="Log viewer with colored severity markers" width="450">`
   - Lints: `<img src="images/screenshots/20260401_problems_tab.png" alt="Flutter memory leak detection in VS Code" width="450">`
   - Workspace: `<img src="images/screenshots/workspace_sidebar_schedule.png" alt="Saropa Workspace sidebar with shortcuts, recipes and a schedule editor" width="450">`
4. Retake `health.png` against a demo database. It shows no retired name, but does show a `contacts` table and column name (`superhero_dc_characters.image_url_vertical_offset_percent`), and it is still in the README.
5. Add a CHANGELOG line.

No usable substitute existed on 2026-11-30: `D:\src\saropa_workspace\images\customize.png` shows a "Saropa Log Capture" panel tab, and `D:\src\saropa-log-capture\images\screenshots\20260401_log_viewer_sql.png` shows a "SAROPA LOG CAPTURE" tab and `contacts` project content.

---

## Changes Made

- `images/screenshots/chats_session_manager_and_activity.png`: replaced with the retaken `D:\src\claude-chat-explorer\images\sidebar_session_manager_and_activity_panel.png` ("Saropa Chats" header). `README.md` line for it is unchanged.
- `README.md`: removed the Capture, Lints and Workspace screenshot `<img>` lines.
- `CHANGELOG.md`: entry under `[Unreleased]`.

---

## Notes

- The three stale PNG files stay in the repo. The published 1.1.0 README loads its screenshots from `https://github.com/saropa/saropa-suite/raw/HEAD/images/screenshots/`, so deleting a file breaks the live listing. That listing keeps showing the three stale images until the next publish.
- `.vscodeignore` excludes `images/screenshots/`, so no screenshot ships in the `.vsix`. Six PNGs there are not referenced by the README: the three above, `20260401_AI_solver_tab.png`, `20260401_log_viewer_sql.png` and `perf.png`.

---

## Impact

Cosmetic. Marketplace and GitHub readers of the published 1.1.0 page see mismatched names. No functional effect.
