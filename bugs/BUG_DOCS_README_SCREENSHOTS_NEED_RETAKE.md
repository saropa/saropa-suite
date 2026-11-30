# BUG: README screenshots need retaking

**Status: Open**

Created: 2026-11-30
Component: Documentation
File: `README.md` (Saropa Capture, Saropa Lints, Saropa Drift and Saropa Workspace sections), `images/screenshots/`
Severity: Low

---

## Summary

The README has no screenshot in the Capture, Lints and Workspace sections: the old images showed retired product names and private `contacts` project content. `health.png` is still shown and contains private `contacts` content. All four need retakes.

Related: [interim fix](../plans/history/2026.11/2026.11.30/readme-screenshots-old-product-names.md)

---

## Attribution Evidence

The README and the images under `images/screenshots/` are committed files in this repo.

```bash
git ls-files images/screenshots
grep -o 'images/screenshots/[A-Za-z0-9_]*\.png' README.md
# images/screenshots/health.png
# images/screenshots/chats_session_manager_and_activity.png
```

---

## Root Cause

The images were copied from the member repos before those repos retook them after the renames, and were not checked for old names or private project content.

---

## Remaining Work

| Image in `images/screenshots/` | Source file | Stale text visible | Private `contacts` project content visible |
|---|---|---|---|
| `20260414_project_log_view.png` | `D:\src\saropa-log-capture\images\screenshots\20260414_project_log_view.png` | "SAROPA LOG CAPTURE" panel tab | Project name and log file path |
| `20260401_problems_tab.png` | `D:\src\saropa_lints\assets\20260401_problems_tab.png` | "SAROPA LOG CAPTURE" panel tab | Dart file names and paths |
| `workspace_sidebar_schedule.png` | `D:\src\saropa_workspace\images\screenshot.png` | "SAROPA LOG CAPTURE" panel tab; "Saropa Drift Advisor: no server found" in the status bar | Project name and script file names |
| `health.png` | None recorded | None | `contacts` table and column name (`superhero_dc_characters.image_url_vertical_offset_percent`) |

1. Create a neutral demo project and demo database. Capture every retake from them, so no private project names, paths, file names, table names or column names are visible.
2. Retake the Capture, Lints and Workspace screenshots with the renamed extensions installed ("Saropa Capture", "Saropa Drift", "Saropa Chats").
3. Retake `health.png` against the demo database.
4. Replace the files in `images/screenshots/` under the same names.
5. Restore each `<img>` line in `README.md`, directly above the next section heading:
   - Capture: `<img src="images/screenshots/20260414_project_log_view.png" alt="Log viewer with colored severity markers" width="450">`
   - Lints: `<img src="images/screenshots/20260401_problems_tab.png" alt="Flutter memory leak detection in VS Code" width="450">`
   - Workspace: `<img src="images/screenshots/workspace_sidebar_schedule.png" alt="Saropa Workspace sidebar with shortcuts, recipes and a schedule editor" width="450">`
6. Add a CHANGELOG line.

No usable substitute existed on 2026-11-30: `D:\src\saropa_workspace\images\customize.png` shows a "Saropa Log Capture" panel tab, and `D:\src\saropa-log-capture\images\screenshots\20260401_log_viewer_sql.png` shows a "SAROPA LOG CAPTURE" tab and `contacts` project content.

---

## Notes

- Do not delete the old PNGs before the next publish. The published 1.1.0 listing loads its screenshots from `https://github.com/saropa/saropa-suite/raw/HEAD/images/screenshots/`, so deleting a file breaks the live listing. That listing keeps showing the three stale images until the next publish.
- Six PNGs in `images/screenshots/` are not referenced by the README: `20260414_project_log_view.png`, `20260401_problems_tab.png`, `workspace_sidebar_schedule.png`, `20260401_AI_solver_tab.png`, `20260401_log_viewer_sql.png` and `perf.png`.
- `.vscodeignore` already excludes `images/screenshots/`, so no screenshot ships in the `.vsix`.
- `chats_session_manager_and_activity.png` (current image) shows grey placeholder bars in its Account & Usage panel and real session titles from the Chats project.

---

## Impact

Cosmetic. Three README sections have no screenshot, and `health.png` shows private project content. No functional effect.
