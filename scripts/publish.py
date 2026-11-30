#!/usr/bin/env python3
"""
Publish script for the Saropa Suite VS Code extension pack.

Validates all prerequisites, packages the extension, and publishes
to the VS Code Marketplace and (optionally) Open VSX Registry.
All output is colored in the terminal and a full plain-text log is
written to reports/<yyyymmdd>/<datetime>_publish.log.

If VSCE_PAT is missing or invalid the script automatically falls back
to browser-based upload: it opens the Marketplace management page and
the .vsix file in Explorer so you can drag-and-drop.

This is the entry point.  All logic lives in scripts/modules/:
    color.py               — ANSI terminal colors
    log.py                 — dual terminal + log-file output, subprocess runner
    npm_tools.py           — auto-install/update of vsce and ovsx
    auth.py                — PAT validation for Marketplace and Open VSX
    checks.py              — pre-flight validation (package.json, icon, etc.)
    version.py             — version sync from CHANGELOG.md
    git.py                 — commit, push, and tag releases
    packaging.py           — vsce package
    publish_marketplace.py — vsce publish
    publish_openvsx.py     — ovsx publish
    verify_publish.py      — poll registries until version is live

Usage:
    python scripts/publish.py              # full publish (auto-detects method)
    python scripts/publish.py --dry-run    # validate + package only, no publish
    python scripts/publish.py --skip-ovsx  # skip Open VSX, Marketplace only

Version is determined by the first ## [x.y.z] heading in CHANGELOG.md.
If package.json has a different version, it is updated automatically.
"""

# cspell:disable

import argparse
import subprocess
import sys
import webbrowser
from pathlib import Path

# Ensure the project root is on sys.path so "scripts.modules.*" imports
# resolve regardless of where the script is invoked from.
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.modules.auth import check_ovsx_pat, check_vsce_pat
from scripts.modules.checks import (
    check_categories,
    check_duplicate_version,
    check_engines,
    check_extension_pack_ids,
    check_git_tag_conflict,
    check_icon,
    check_license,
    check_marketplace_listings,
    check_node_version,
    check_publisher,
    check_readme,
    check_repository,
    check_required_fields,
    check_version,
    check_vscodeignore,
    load_package_json,
)
from scripts.modules.color import bold, dim
from scripts.modules.git import commit_all_and_push, tag_version
from scripts.modules.log import (
    close_log_file,
    confirm,
    heading,
    info,
    init_log_file,
    success,
)
from scripts.modules.npm_tools import ensure_ovsx, ensure_vsce
from scripts.modules.packaging import package_extension
from scripts.modules.publish_marketplace import publish as publish_to_marketplace
from scripts.modules.publish_openvsx import publish as publish_to_openvsx
from scripts.modules.verify_publish import poll_until_live
from scripts.modules.version import (
    check_release_link,
    promote_unreleased,
    sync_version_from_changelog,
)


# --------------------------------------------------------------------------- #
# Paths
# --------------------------------------------------------------------------- #

PACKAGE_JSON = ROOT / "package.json"
CHANGELOG_PATH = ROOT / "CHANGELOG.md"
README_PATH = ROOT / "README.md"
REPORTS_DIR = ROOT / "reports"


# --------------------------------------------------------------------------- #
# Browser / Explorer helpers
# --------------------------------------------------------------------------- #

def _open_in_browser(url: str) -> None:
    """Open *url* in the default browser.  Non-fatal on failure."""
    try:
        webbrowser.open(url)
    except Exception:
        pass  # Best-effort — the URL is also printed to the terminal


def _reveal_in_explorer(path: Path) -> None:
    """Open Explorer with *path* selected.  Windows-only, non-fatal."""
    try:
        # /select, highlights the file instead of opening its parent
        subprocess.Popen(
            ["explorer", "/select,", str(path)],
            shell=False,
        )
    except Exception:
        pass  # Best-effort — the path is also printed to the terminal


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #

def main() -> None:
    parser = argparse.ArgumentParser(
        description="Validate, package, and publish the Saropa Suite extension pack."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run all checks and package the .vsix, but do NOT publish.",
    )
    parser.add_argument(
        "--skip-ovsx",
        action="store_true",
        help="Skip publishing to Open VSX Registry (Marketplace only).",
    )
    parser.add_argument(
        "--bump",
        choices=["major", "minor", "patch"],
        default="patch",
        help=(
            "Semver level to bump when promoting CHANGELOG [Unreleased] "
            "to a new version (default: patch)."
        ),
    )
    args = parser.parse_args()

    # ---- Initialize log file ---------------------------------------------- #
    log_path = init_log_file(REPORTS_DIR)
    info(f"Log file: {dim(str(log_path))}")

    try:
        # ---- Tool setup --------------------------------------------------- #
        # Install or update vsce (and ovsx if needed) before anything else,
        # so we never hit "outdated vsce" warnings mid-publish.
        heading("Tool setup")
        check_node_version(cwd=ROOT)
        ensure_vsce(cwd=ROOT)

        # ---- Authenticate ------------------------------------------------- #
        # Check PATs early.  If VSCE_PAT is missing or invalid the script
        # will automatically fall back to browser-based upload later —
        # no need for the user to re-run with a different flag.
        can_cli_publish = True
        can_ovsx_publish = True

        if not args.dry_run:
            pkg_early = load_package_json(PACKAGE_JSON)
            publisher_early = pkg_early.get("publisher", "")
            can_cli_publish = check_vsce_pat(publisher_early, cwd=ROOT)

            if can_cli_publish and not args.skip_ovsx:
                ensure_ovsx(cwd=ROOT)
                can_ovsx_publish = check_ovsx_pat()
            else:
                # No point checking OVSX if Marketplace itself is manual
                can_ovsx_publish = False

        # ---- Pre-flight checks -------------------------------------------- #
        heading("Pre-flight checks")

        pkg = load_package_json(PACKAGE_JSON)
        check_required_fields(pkg)
        publisher = check_publisher(pkg)
        current_version = check_version(pkg)
        check_engines(pkg)
        check_categories(pkg)
        check_license(pkg, ROOT)
        check_repository(pkg)
        check_readme(README_PATH)
        check_icon(pkg, ROOT)
        check_vscodeignore(ROOT)
        pack_ids = check_extension_pack_ids(pkg)

        # ---- Network checks (slower) ------------------------------------- #
        heading("Verifying pack extensions exist on Marketplace")
        check_marketplace_listings(pack_ids, cwd=ROOT)

        # ---- Promote [Unreleased] → new version --------------------------- #
        # The Marketplace rejects re-uploading an existing version, so any
        # changes sitting under ## [Unreleased] must first become a fresh
        # numbered release. If Unreleased is empty this is a no-op and we
        # publish the existing latest version.
        heading("Version bump (CHANGELOG.md [Unreleased])")
        promoted = promote_unreleased(CHANGELOG_PATH, bump=args.bump)
        if promoted is None:
            info("No [Unreleased] entries to promote — using existing version.")

        # ---- Sync version from CHANGELOG.md --------------------------------- #
        # CHANGELOG.md is the source of truth for the version.  If
        # package.json disagrees, it is updated to match automatically.
        heading("Version sync (CHANGELOG.md → package.json)")
        current_version = sync_version_from_changelog(
            PACKAGE_JSON, CHANGELOG_PATH, current_version
        )

        # Abort here, before anything is committed or pushed, if the section
        # being published lacks its saropa.com link (a hand-written heading).
        check_release_link(CHANGELOG_PATH, current_version)

        # ---- Commit & push ------------------------------------------------ #
        # Commit all outstanding changes (version sync, CHANGELOG, README,
        # etc.) and push so the published version matches the remote.
        commit_all_and_push(current_version, cwd=ROOT)

        heading("Version and git checks")
        name = pkg.get("name", "saropa-suite")
        check_duplicate_version(publisher, name, current_version, cwd=ROOT)
        check_git_tag_conflict(current_version, cwd=ROOT)

        # ---- Package ------------------------------------------------------ #
        vsix_path = package_extension(ROOT)

        # ---- Publish (unless dry-run) ------------------------------------- #
        if args.dry_run:
            heading("Dry run complete")
            info(f"Package ready at: {bold(str(vsix_path))}")
            info("Skipping publish (--dry-run).")
            info(f"Full log: {dim(str(log_path))}")
            return

        heading("Ready to publish")
        info(f"Publisher:  {bold(publisher)}")
        info(f"Version:    {bold(current_version)}")
        info(f"Package:    {bold(vsix_path.name)}")
        info(f"Extensions: {', '.join(pack_ids)}")

        manage_url = (
            f"https://marketplace.visualstudio.com/"
            f"manage/publishers/{publisher}"
        )

        if can_cli_publish:
            # ---- Automated CLI publish ----------------------------------- #
            targets = "VS Code Marketplace"
            if can_ovsx_publish and not args.skip_ovsx:
                targets += " + Open VSX"
            info(f"Targets:    {bold(targets)}")

            if not confirm(f"Publish to {targets}?"):
                info(
                    "Aborted. The .vsix file is still available "
                    "for manual publishing."
                )
                return

            # Publish to VS Code Marketplace first (primary target)
            publish_to_marketplace(ROOT)

            # Publish to Open VSX (secondary, non-fatal if it fails)
            if can_ovsx_publish and not args.skip_ovsx:
                publish_to_openvsx(vsix_path, cwd=ROOT)
        else:
            # ---- Browser-based upload ------------------------------------ #
            # VSCE_PAT is missing or invalid.  Open the Marketplace
            # management page and highlight the .vsix in Explorer so the
            # user can update via the web portal with minimal friction.
            heading("Browser upload — VS Code Marketplace")
            info("Opening Marketplace management page …")
            _open_in_browser(manage_url)

            info(f"Opening .vsix in Explorer …")
            _reveal_in_explorer(vsix_path)

            info("")
            info(f"  Upload steps:")
            info(f"    1. Find {bold(name)} in the Marketplace page")
            info(f"    2. Click the {bold('⋮')} menu → {bold('Update')}")
            info(f"    3. Upload {bold(vsix_path.name)}")
            info("")

            if not confirm(
                "Press y after uploading to verify and tag, or n to skip"
            ):
                info("Skipped. The .vsix is still available for later.")
                info(f"Full log: {dim(str(log_path))}")
                return

        # Tag the commit after successful publish so the tag points to
        # the exact commit that was published.
        tag_version(current_version, cwd=ROOT)

        # ---- Verify live ------------------------------------------------- #
        # Poll the Marketplace (and optionally Open VSX) until the new
        # version is visible.  In browser-upload mode we only check the
        # Marketplace since Open VSX requires CLI-based publish.
        do_check_ovsx = can_ovsx_publish and not args.skip_ovsx
        poll_until_live(
            publisher,
            name,
            current_version,
            check_ovsx=do_check_ovsx,
            cwd=ROOT,
        )

        # ---- Final safety commit ----------------------------------------- #
        # The publish has succeeded. Commit and push anything still in the
        # working tree (e.g. edits made during browser-upload, or files a
        # later step wrote) so no released code is left unsaved. Non-fatal:
        # the version is already live, so a straggler must not abort here.
        commit_all_and_push(
            current_version,
            cwd=ROOT,
            message=f"Save remaining changes after publishing v{current_version}",
            fatal_on_error=False,
        )

        # ---- Summary ----------------------------------------------------- #
        heading("Done")
        success(f"Saropa Suite v{current_version} is live.")
        info(
            f"  Marketplace: https://marketplace.visualstudio.com/items?"
            f"itemName={publisher}.{name}"
        )
        if do_check_ovsx:
            info(
                f"  Open VSX:    https://open-vsx.org/extension/"
                f"{publisher}/{name}"
            )
        info(f"Full log: {dim(str(log_path))}")

    finally:
        close_log_file()


if __name__ == "__main__":
    main()
