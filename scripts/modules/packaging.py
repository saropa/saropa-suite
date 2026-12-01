"""
Extension packaging — runs 'vsce package' and locates the output .vsix.
"""

import os
import zipfile
from pathlib import Path

from scripts.modules.log import fatal, heading, run, success

# Local output folders that must never be inside the .vsix. vsce packages the
# working tree, not git, so an untracked .saropa/ (log capture), reports/
# (publish logs) or .github/ (CI workflow) on a machine would otherwise ship.
# Matched as .vsix entry prefixes; vsce puts every file under "extension/".
FORBIDDEN_IN_VSIX = ("extension/.saropa/", "extension/reports/", "extension/.github/")


def check_vsix_contents(vsix_path: Path) -> None:
    """Fail if the .vsix holds a local-output folder.

    .vscodeignore should already exclude these; this catches a missing or
    broken ignore rule before the file reaches a store.
    """
    with zipfile.ZipFile(vsix_path) as vsix:
        # Lower case: a case-insensitive file system could spell them oddly.
        found = sorted(
            name
            for name in vsix.namelist()
            if name.lower().startswith(FORBIDDEN_IN_VSIX)
        )
    if found:
        fatal(
            f"{vsix_path.name} contains local-only files:\n"
            + "".join(f"    - {name}\n" for name in found[:10])
            + "  Exclude them in .vscodeignore."
        )


def package_extension(root: Path) -> Path:
    """Run 'vsce package' and return the path to the generated .vsix file.

    The .vsix is created in the project root by vsce.  After packaging,
    this function locates the most recently modified .vsix to handle
    cases where old .vsix files exist from previous runs.
    """
    heading("Packaging extension")
    run(["vsce", "package"], cwd=root)

    # Find the .vsix file that was just created (most recent by mtime)
    vsix_files = sorted(root.glob("*.vsix"), key=os.path.getmtime, reverse=True)
    if not vsix_files:
        fatal("vsce package succeeded but no .vsix file was found.")

    vsix_path = vsix_files[0]
    # Runs for every packaging (local release, dry run and CI build) so the
    # same guard protects each path.
    check_vsix_contents(vsix_path)
    size = vsix_path.stat().st_size
    success(f"Package created: {vsix_path.name} ({size:,} bytes)")
    return vsix_path
