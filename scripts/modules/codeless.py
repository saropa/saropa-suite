"""
Permanent guard: the Saropa Suite ships no code.

WHY: the suite is an extension pack. When a release added code, VS Code asked
users to confirm that the update "introduces executable code" and held back
the automatic update. This guard stops such a release before anything is
packaged, committed or published.

There is deliberately no flag, environment variable or prompt to skip it.
"""

from pathlib import Path

from scripts.modules.log import fatal, run, success

# package.json keys that make the extension run, or declare features that need
# code. The mere presence of a key fails, even with an empty value, so a stub
# cannot be filled in later without anyone noticing.
FORBIDDEN_MANIFEST_KEYS = ("main", "browser", "activationEvents", "contributes")

# JavaScript file types VS Code could load. Compared in lower case.
FORBIDDEN_SUFFIXES = (".js", ".cjs", ".mjs")

# The two views of what the repo ships, as (label, command, name separator).
FILE_LISTINGS = (
    # Exactly what vsce would put in the .vsix, without building one.
    ("the .vsix file list", ["vsce", "ls"], "\n"),
    # Everything a release commit would carry, including new unignored files.
    # -z stops git quoting odd file names, which would hide their suffix.
    (
        "the repository files",
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        "\0",
    ),
)

# Shared by every failure so the reason is worded in one place.
WHY = (
    "The Saropa Suite must stay a code-less extension pack: with code in it, "
    "VS Code warns\n"
    '  that the update "introduces executable code" and blocks the automatic '
    "update.\n"
    "  Remove it. This check cannot be skipped."
)


def _check_manifest(pkg: dict) -> None:
    """Fail if package.json declares anything that needs code."""
    found = [key for key in FORBIDDEN_MANIFEST_KEYS if key in pkg]
    if found:
        fatal(f"package.json contains: {', '.join(found)}\n  {WHY}")


def _check_files(root: Path) -> None:
    """Fail if a JavaScript file would be packaged or committed."""
    for label, command, separator in FILE_LISTINGS:
        result = run(command, cwd=root, capture=True, check=False)
        # Fail closed: a list that cannot be read proves nothing about it.
        if result.returncode != 0 or not result.stdout.strip():
            fatal(
                f"Could not read {label} ({' '.join(command)}), so the "
                f"code-less rule cannot be verified.\n  {result.stderr.strip()}"
            )
        found = [
            name.strip()
            for name in result.stdout.split(separator)
            if name.strip().lower().endswith(FORBIDDEN_SUFFIXES)
        ]
        if found:
            fatal(
                f"JavaScript found in {label}:\n"
                + "".join(f"    - {name}\n" for name in found)
                + f"  {WHY}"
            )


def check_codeless(pkg: dict, root: Path) -> None:
    """Abort unless both the manifest and the shipped files are free of code."""
    # Manifest first: it needs no external command.
    _check_manifest(pkg)
    _check_files(root)
    success("Code-less: no code entries in package.json, no JavaScript files.")
