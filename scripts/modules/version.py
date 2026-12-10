"""
Version management for package.json using CHANGELOG.md as the source of truth.

The latest ## [x.y.z] heading in CHANGELOG.md determines the version.
If package.json disagrees, it is updated to match.  Only the "version"
field is touched — the rest of package.json is preserved byte-for-byte
to avoid reformatting.  package-lock.json repeats the version and engines,
so sync_lockfile() copies both from package.json.

Every released changelog section also opens with one line: a plain-language
summary, a space, then a link back to its entry on saropa.com.  The summary
leads so readers see what the release is about first; the link makes mirrored
copies of the text (GitHub, Marketplace, Open VSX) point search engines at
the original.  promote_unreleased() appends the link to the summary and
check_release_link() verifies both before anything is committed.
plan_promotion() computes a promotion without writing it, for dry runs.
"""

import json
import re
from pathlib import Path
from typing import NamedTuple

from scripts.modules.log import fatal, info, success

from scripts.modules.color import bold, yellow

# The one place the tooling spells the public changelog URL; per-release
# links are this page plus a version anchor.
CHANGELOG_PAGE_URL = "https://saropa.com/developers/saropa-suite/changelog/"


def release_link(version: str) -> str:
    """Return the link that ends a released section's summary line.

    The anchor must match the ids saropa.com generates: "v" plus the
    version with every dot replaced by a hyphen (1.1.0 -> #v1-1-0).
    The summary line it ends is deliberately not a bullet, so it never
    counts as a release entry when deciding whether there is anything to ship.
    """
    anchor = "v" + version.replace(".", "-")
    return f"[saropa.com]({CHANGELOG_PAGE_URL}#{anchor})"


# A release link with any anchor, so a hand-written link naming the wrong
# version is found too.
_ANY_LINK = r"\[saropa\.com\]\(" + re.escape(CHANGELOG_PAGE_URL) + r"#v[^)\s]*\)"

# A whole line holding only a release link.  Links inside a bullet or sentence
# do not match.  The blank lines that follow are consumed with it so removing
# one leaves no double gap.
_STANDALONE_LINK_RE = re.compile(
    r"^[ \t]*" + _ANY_LINK + r"[ \t]*$\n?(?:[ \t]*\n)*", re.MULTILINE
)

# A link already ending a summary line; stripped before the right one is added.
_TRAILING_LINK_RE = re.compile(r"[ \t]*" + _ANY_LINK + r"[ \t]*$")

# A line of prose: not blank, and not a heading, list item, quote, comment or
# bare release link, so none of those can pass for a summary.
_PROSE = (
    r"(?![ \t]*(?:#|[-*+][ \t]|\d+\.[ \t]|>|<!--|\[saropa\.com\]\())"
    r"[^\n]*\S[^\n]*"
)

# The run of prose lines at the start of a section.
_SUMMARY_RE = re.compile(rf"(?:{_PROSE}(?:\n|$))+")


def read_changelog_version(changelog_path: Path) -> str:
    """Parse the latest version from CHANGELOG.md.

    Looks for the first heading matching ``## [x.y.z]`` and returns the
    version string.  Fatals if no valid version heading is found or if
    the version is not valid semver.

    Args:
        changelog_path: Absolute path to CHANGELOG.md.

    Returns:
        The version string from the first version heading, e.g. "1.0.1".
    """
    if not changelog_path.is_file():
        fatal(f"CHANGELOG.md not found at {changelog_path}")

    with open(changelog_path, encoding="utf-8") as fh:
        for line in fh:
            # Match lines like "## [1.0.1]" or "## [1.0.1] - 2026-04-14"
            match = re.match(r"^##\s+\[(\d+\.\d+\.\d+)\]", line)
            if match:
                version = match.group(1)
                # Validate it's proper semver (X.Y.Z, no extras)
                if not re.match(r"^\d+\.\d+\.\d+$", version):
                    fatal(
                        f"CHANGELOG.md version '{version}' is not valid "
                        "semver (expected X.Y.Z)."
                    )
                return version

    fatal(
        "No version heading found in CHANGELOG.md.\n"
        "  Expected a heading like: ## [1.0.1]\n"
        "  The first ## [x.y.z] heading is used as the publish version."
    )


def _bump(version: str, level: str) -> str:
    """Return *version* incremented at the given semver *level*.

    level is one of "major", "minor", "patch". A higher-level bump zeroes
    the lower components (1.2.3 --minor--> 1.3.0) per semver.
    """
    major, minor, patch = (int(part) for part in version.split("."))
    if level == "major":
        return f"{major + 1}.0.0"
    if level == "minor":
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


class Promotion(NamedTuple):
    """A computed [Unreleased] promotion that has not been written yet."""

    version: str  # the version the section would be released as
    previous: str  # the latest released version it was bumped from
    content: str  # the whole promoted changelog, with "\n" endings
    newline: str  # the file's own line ending, for writing it back


def _version_key(version: str) -> tuple[int, int, int]:
    """Return *version* as a comparable (major, minor, patch) tuple."""
    major, minor, patch = (int(part) for part in version.split("."))
    return (major, minor, patch)


def plan_promotion(
    changelog_path: Path, bump: str = "patch", minimum: str | None = None
) -> Promotion | None:
    """Compute what promote_unreleased() would write, without writing it.

    Shared by the real promotion and the dry run, so the two cannot
    disagree about the next version or the promoted text.

    *minimum* is the version package.json already declares.  When the owner
    has pre-set package.json above the last released heading (e.g. 1.3.0
    over a 1.2.3 changelog), the release must be exactly that version, not
    the patch bump of the last heading (1.2.4), which would silently
    downgrade package.json.  The result is the larger of the bumped version
    and *minimum*, so a package.json equal to the last release (the normal
    case) changes nothing.

    Returns None when there is nothing to promote (no Unreleased heading,
    or it has no entries).
    """
    # newline="" returns the endings untranslated so they can be detected and
    # written back unchanged; read_text() would silently convert them to the
    # platform default on write, rewriting every line of the file.
    with open(changelog_path, encoding="utf-8", newline="") as fh:
        raw = fh.read()
    newline = "\r\n" if "\r\n" in raw else "\n"
    # All matching below works on "\n" only.
    content = raw.replace("\r\n", "\n")

    # Locate the Unreleased heading. Case-insensitive so "[unreleased]"
    # written by hand still matches.
    heading_match = re.search(
        r"^##\s+\[Unreleased\].*$", content, re.MULTILINE | re.IGNORECASE
    )
    if heading_match is None:
        return None

    # The section body runs from the end of the heading line to the next
    # "## " heading (or end of file). A release needs real entries — a
    # body with no "- " bullet is empty and must not trigger a bump.
    body_start = heading_match.end()
    next_heading = re.search(r"^##\s+", content[body_start:], re.MULTILINE)
    body = (
        content[body_start : body_start + next_heading.start()]
        if next_heading
        else content[body_start:]
    )
    if re.search(r"^\s*-\s+\S", body, re.MULTILINE) is None:
        return None  # Unreleased section is empty — nothing to release

    latest = read_changelog_version(changelog_path)
    new_version = _bump(latest, bump)
    # Never release below what package.json already declares (see docstring).
    if minimum and _version_key(minimum) > _version_key(new_version):
        new_version = minimum

    # The anchor depends on the version, which is only known now, so the link
    # is written at promotion time.  Any link already in the section is dropped
    # first: a hand-written one can name the wrong version, and a correct one
    # elsewhere would end up duplicated.
    section = _STANDALONE_LINK_RE.sub("", body).lstrip("\n")

    # The link is a suffix of the summary line, so a wrapped summary is joined
    # into one line first.  Without a summary the section is left as it is and
    # check_release_link() rejects it.
    summary = _SUMMARY_RE.match(section)
    if summary:
        sentence = " ".join(part.strip() for part in summary.group(0).splitlines())
        sentence = _TRAILING_LINK_RE.sub("", sentence)
        rest = section[summary.end() :].lstrip("\n")
        section = f"{sentence} {release_link(new_version)}\n\n{rest}"

    # Rename the Unreleased heading to the new version in place.  No empty
    # placeholder is seeded — the next release writes its own heading.
    content = (
        content[: heading_match.start()]
        + f"## [{new_version}]\n\n"
        + section
        # Everything from the next "## " heading on is left untouched.
        + content[body_start + len(body) :]
    )
    return Promotion(new_version, latest, content, newline)


def promote_unreleased(
    changelog_path: Path, bump: str = "patch", minimum: str | None = None
) -> str | None:
    """Promote a non-empty ``## [Unreleased]`` section to a new version.

    The Marketplace rejects re-uploading an existing version, so changes
    accumulated under ``## [Unreleased]`` must become a fresh numbered
    release before publishing. This:

      1. Confirms an ``## [Unreleased]`` heading exists and has at least
         one bullet entry under it (an empty section is nothing to ship).
      2. Computes the next version by bumping the latest released version
         (the first ``## [x.y.z]`` heading) at *bump* level.
      3. Renames the Unreleased heading to ``## [x.y.z]`` in place.
      4. Removes any release link on its own line or ending the summary
         (wrong version, or misplaced) and appends the correct one to the
         summary line.
      5. Aborts without writing anything if the section has no summary.

    The file's line endings (LF or CRLF) are preserved.

    No empty ``## [Unreleased]`` placeholder is left behind — an empty
    heading sitting directly above the new version is noise. The next
    release's changes get a fresh ``## [Unreleased]`` heading when they
    are written.

    Returns the new version string, or None when there is nothing to
    promote (no Unreleased heading, or it has no entries) — in which case
    the caller falls back to the existing latest version.
    """
    # All parsing and rewriting lives in plan_promotion(); only the write is here.
    plan = plan_promotion(changelog_path, bump, minimum)
    if plan is None:
        return None

    # Checked before writing: a section with no summary would otherwise be
    # renamed on disk and only then rejected, leaving a half-made release.
    check_release_link(changelog_path, plan.version, content=plan.content)

    # newline= translates each "\n" back to the file's original ending.
    with open(changelog_path, "w", encoding="utf-8", newline=plan.newline) as fh:
        fh.write(plan.content)

    success(
        f"Promoted CHANGELOG [Unreleased] -> [{plan.version}] "
        f"({bump} bump from {plan.previous})"
    )
    return plan.version


def check_release_link(
    changelog_path: Path, version: str, *, content: str | None = None
) -> None:
    """Abort unless *version*'s section opens with "summary link" on one line.

    The first line of text under the heading must be the summary, a single
    space, then the release link.  A numbered heading written by hand can omit
    either part, split them or point at another version.  This runs before
    anything is committed or pushed, so the mistake never reaches a published
    copy.
    It reads the file only, so it passes for an already-linked release when
    nothing was promoted.

    Args:
        changelog_path: Absolute path to CHANGELOG.md.
        version: The version about to be published, e.g. "1.0.1".
        content: Changelog text to check instead of the file, with "\\n"
            endings.  A dry run passes the unwritten promotion here, because
            the file on disk has no ## [version] heading yet.
    """
    if content is None:
        # Universal newlines make CRLF and LF files read the same here.
        content = changelog_path.read_text(encoding="utf-8")

    # The heading may carry a suffix such as " - 2026-04-14".
    heading_match = re.search(
        rf"^##[ \t]+\[{re.escape(version)}\].*$", content, re.MULTILINE
    )
    if heading_match is None:
        fatal(f"CHANGELOG.md has no ## [{version}] heading.")

    # Blank lines after the heading are allowed; the first line with text is
    # what the section opens with.
    link = release_link(version)
    after = content[heading_match.end() :].lstrip()
    first_line = after.split("\n", 1)[0].rstrip()
    # Everything before " <link>" is the summary.  It must be real prose with
    # no trailing space (exactly one separates it) and no second release link.
    suffix = " " + link
    summary = first_line[: -len(suffix)] if first_line.endswith(suffix) else ""
    if (
        not re.fullmatch(_PROSE, summary)
        or summary != summary.rstrip()
        or re.search(_ANY_LINK, summary)
    ):
        fatal(
            f"CHANGELOG.md section [{version}] does not open with a summary "
            "ending in its release link.\n"
            f"  The first line under the ## [{version}] heading must be a "
            "summary sentence,\n"
            "  a single space, then the link:\n"
            f"    <summary sentence> {link}"
        )
    success(f"CHANGELOG.md [{version}] has its summary and saropa.com link.")


def sync_version_from_changelog(
    package_json: Path, changelog_path: Path, pkg_version: str
) -> str:
    """Compare CHANGELOG.md version to package.json and sync if needed.

    If the versions differ, package.json is updated to match the changelog
    version.  In both cases package-lock.json is then brought in line with
    package.json.

    Args:
        package_json:   Path to package.json.
        changelog_path: Path to CHANGELOG.md.
        pkg_version:    Current version string from package.json.

    Returns:
        The version that will be published (always the changelog version).
    """
    changelog_version = read_changelog_version(changelog_path)
    # Validated before package.json is written, so a damaged lockfile cannot
    # leave the two files half-synced.
    read_lockfile(package_json)

    if changelog_version == pkg_version:
        success(
            f"CHANGELOG.md and package.json versions match: {changelog_version}"
        )
        # Still sync: a version or engines value edited by hand in
        # package.json leaves the lockfile behind even though these match.
        sync_lockfile(package_json)
        return changelog_version

    # Versions differ — update package.json to match the changelog
    info(
        f"Version sync: package.json has {bold(pkg_version)}, "
        f"CHANGELOG.md has {bold(changelog_version)}"
    )
    info(
        f"Updating package.json: {pkg_version} {yellow('->')} "
        f"{bold(changelog_version)}"
    )
    write_version(package_json, changelog_version)
    # After the write, so the lockfile copies the new version.
    sync_lockfile(package_json)
    return changelog_version


class Lockfile(NamedTuple):
    """A parsed and validated package-lock.json."""

    path: Path
    data: dict  # the whole parsed lockfile
    newline: str  # the file's own line ending, for writing it back


def read_lockfile(package_json: Path) -> Lockfile | None:
    """Load the lockfile next to package.json, aborting if it is damaged.

    The publish script calls this before it rewrites anything: failing only at
    the sync step would leave CHANGELOG.md and package.json already edited.

    Returns None when there is no lockfile.
    """
    lock_path = package_json.with_name("package-lock.json")
    if not lock_path.is_file():
        return None

    # One message for every kind of damage, because the remedy is the same.
    remedy = (
        "  To regenerate it, delete package-lock.json and run:\n"
        "    npm install --package-lock-only"
    )
    try:
        # newline="" keeps the endings visible so they can be written back.
        with open(lock_path, encoding="utf-8", newline="") as fh:
            raw = fh.read()
        data = json.loads(raw)
    except ValueError as exc:  # bad JSON or bad UTF-8, e.g. merge leftovers
        fatal(f"package-lock.json is not valid JSON: {exc}\n{remedy}")

    # Valid JSON can still have the wrong shape, so each level is type-checked
    # before it is indexed.  lockfileVersion 3 keeps the root package at "".
    packages = data.get("packages") if isinstance(data, dict) else None
    root = packages.get("") if isinstance(packages, dict) else None
    if not isinstance(root, dict):
        fatal(f'package-lock.json has no packages[""] entry.\n{remedy}')

    return Lockfile(lock_path, data, "\r\n" if "\r\n" in raw else "\n")


def plan_lockfile(
    package_json: Path, new_version: str | None = None
) -> Lockfile | None:
    """Compute the lockfile a sync would write, without writing it.

    Shared by the real sync and the dry run, so the two cannot disagree.
    *new_version* stands in for the package.json version, which a dry run has
    not updated yet.

    Returns None when there is no lockfile or it is already up to date.
    """
    lock = read_lockfile(package_json)
    if lock is None:
        return None

    pkg = json.loads(package_json.read_text(encoding="utf-8"))
    # Snapshot before editing, to tell whether anything actually changes.
    before = json.dumps(lock.data, sort_keys=True)
    # lockfileVersion 3 repeats the version at the top level and in the root
    # package entry (key ""); engines appears only in the root entry.
    root = lock.data["packages"][""]
    lock.data["version"] = root["version"] = new_version or pkg["version"]
    root["engines"] = pkg["engines"]
    if json.dumps(lock.data, sort_keys=True) == before:
        return None
    return lock


def sync_lockfile(package_json: Path) -> None:
    """Copy version and engines from package.json into package-lock.json.

    npm keeps these copies current only when npm itself edits the manifest.
    This pipeline edits package.json directly, so without this step the
    lockfile keeps naming an old release and an old minimum editor.

    A missing lockfile is left missing, and an up-to-date one is not rewritten.
    """
    lock = plan_lockfile(package_json)
    if lock is None:
        return

    # Four spaces and a final newline match the committed file, so the diff
    # shows only the values that changed.
    with open(lock.path, "w", encoding="utf-8", newline=lock.newline) as fh:
        fh.write(json.dumps(lock.data, indent=4, ensure_ascii=False) + "\n")
    success(f"Updated package-lock.json to version {lock.data['version']}")


def write_version(package_json: Path, new_version: str) -> None:
    """Update the version field in package.json on disk.

    Uses a targeted regex replacement so only the "version" value changes.
    The rest of the file (formatting, field order, comments) is untouched.
    """
    with open(package_json, encoding="utf-8") as fh:
        content = fh.read()

    updated, count = re.subn(
        r'("version"\s*:\s*)"[^"]+"',
        rf'\1"{new_version}"',
        content,
        count=1,
    )

    if count != 1:
        fatal("Failed to update version in package.json — regex did not match.")

    with open(package_json, "w", encoding="utf-8") as fh:
        fh.write(updated)

    success(f"Updated package.json version to {new_version}")
