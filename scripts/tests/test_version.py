"""Tests for CHANGELOG handling in the publish toolchain.

Run from the repository root:
    python -m unittest discover -s scripts/tests -t .
"""

import json
import re
import tempfile
import unittest
from pathlib import Path
from subprocess import CompletedProcess
from unittest import mock

from scripts.modules import checks, version

# Repository root, used to check the real CHANGELOG.md against the convention.
ROOT = Path(__file__).resolve().parents[2]

# Mirrors the real header: blockquote plus a maintenance comment that mentions
# the heading names, none of which may be mistaken for a heading.
HEADER = (
    "# Changelog\n\n"
    f"> Full release history: <{version.CHANGELOG_PAGE_URL}>\n\n"
    "<!--\n"
    "[Unreleased] has no link. Headings look like [9.9.9].\n"
    "-->\n\n"
)


def _released(number: str) -> str:
    """Build a released section in the shape the convention requires."""
    return (
        f"## [{number}]\n\nSummary. {version.release_link(number)}\n\n"
        "### Changed\n\n- Something.\n"
    )


class ChangelogTestCase(unittest.TestCase):
    """Shared temp-file setup; silences the toolchain's console output."""

    def setUp(self) -> None:
        # A throwaway directory so no test ever touches the real changelog.
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "CHANGELOG.md"
        # The log helpers print to the terminal; keep test output readable.
        patcher = mock.patch("builtins.print")
        patcher.start()
        self.addCleanup(patcher.stop)

    def write(self, text: str) -> None:
        """Write the changelog under test."""
        self.path.write_text(text, encoding="utf-8")

    def read(self) -> str:
        """Read the changelog back after the code under test ran."""
        return self.path.read_text(encoding="utf-8")


class LinkLineTests(unittest.TestCase):
    """The anchor format must match what saropa.com generates."""

    def test_anchor_replaces_every_dot(self) -> None:
        """Spelled out in full so a typo in the URL constant is caught."""
        self.assertEqual(
            version.release_link("9.8.3"),
            "[saropa.com](https://saropa.com/developers/saropa-suite/"
            "changelog/#v9-8-3)",
        )


class ReadVersionTests(ChangelogTestCase):
    """The header note and link lines must not disturb version parsing."""

    def test_skips_header_note_and_unreleased(self) -> None:
        """Neither the header note nor [Unreleased] is the version."""
        self.write(HEADER + "## [Unreleased]\n\n- New.\n\n" + _released("1.1.0"))
        self.assertEqual(version.read_changelog_version(self.path), "1.1.0")

    def test_accepts_dated_heading(self) -> None:
        """A date suffix on a heading must not hide its version."""
        self.write(HEADER + "## [2.0.1] - 2026-04-14\n")
        self.assertEqual(version.read_changelog_version(self.path), "2.0.1")

    def test_no_version_heading_exits(self) -> None:
        """Publishing with no numbered release must stop, not guess."""
        # fatal() ends the process, which surfaces here as SystemExit.
        self.write(HEADER + "## [Unreleased]\n\n- New.\n")
        with self.assertRaises(SystemExit):
            version.read_changelog_version(self.path)


class PromoteTests(ChangelogTestCase):
    """promote_unreleased: link insertion and bullet detection."""

    def test_inserts_link_line_under_new_heading(self) -> None:
        """A promoted release's summary line ends with the link to its anchor."""
        old = _released("1.1.0")
        self.write(HEADER + "## [Unreleased]\n\nSummary.\n\n### Added\n\n- New.\n\n" + old)
        self.assertEqual(version.promote_unreleased(self.path), "1.1.1")
        # Whole-file comparison: header and older releases stay untouched.
        self.assertEqual(
            self.read(),
            HEADER
            + "## [1.1.1]\n\nSummary. "
            + version.release_link("1.1.1")
            + "\n\n### Added\n\n- New.\n\n"
            + old,
        )

    def test_bump_level_drives_anchor(self) -> None:
        """The anchor must follow --bump, not assume a patch release."""
        self.write(HEADER + "## [Unreleased]\n\nSummary.\n\n- New.\n\n" + _released("1.1.0"))
        self.assertEqual(version.promote_unreleased(self.path, "minor"), "1.2.0")
        self.assertIn("#v1-2-0)", self.read())

    def test_minimum_lifts_patch_bump(self) -> None:
        """A package.json already at 1.3.0 over a 1.2.3 changelog releases 1.3.0.

        Without the floor the patch bump gives 1.2.4 and the sync step then
        rewrites package.json downward.
        """
        self.write(HEADER + "## [Unreleased]\n\nSummary.\n\n- New.\n\n" + _released("1.2.3"))
        self.assertEqual(version.promote_unreleased(self.path, "patch", "1.3.0"), "1.3.0")
        self.assertIn("#v1-3-0)", self.read())

    def test_minimum_at_or_below_bump_is_ignored(self) -> None:
        """The normal case (package.json equals the last release) still bumps."""
        self.write(HEADER + "## [Unreleased]\n\nSummary.\n\n- New.\n\n" + _released("1.2.3"))
        self.assertEqual(version.promote_unreleased(self.path, "patch", "1.2.3"), "1.2.4")

    def test_rerun_changes_nothing(self) -> None:
        """A retried publish must not bump again or add a second link."""
        self.write(HEADER + "## [Unreleased]\n\nSummary.\n\n- New.\n\n" + _released("1.1.0"))
        version.promote_unreleased(self.path)
        first = self.read()
        # Nothing is left to promote, so the second run must be a no-op.
        self.assertIsNone(version.promote_unreleased(self.path))
        self.assertEqual(self.read(), first)
        self.assertEqual(first.count(version.release_link("1.1.1")), 1)

    def test_hand_written_link_is_not_duplicated(self) -> None:
        """A correct link written early must not appear twice."""
        link = version.release_link("1.1.1")
        self.write(
            HEADER + f"## [Unreleased]\n\nSummary.\n\n{link}\n\n- New.\n\n" + _released("1.1.0")
        )
        version.promote_unreleased(self.path)
        self.assertEqual(self.read().count(link), 1)

    def test_link_line_alone_is_not_an_entry(self) -> None:
        """A bare link must not release an otherwise empty section."""
        text = (
            HEADER
            + f"## [Unreleased]\n\n{version.release_link('1.1.1')}\n\n"
            + _released("1.1.0")
        )
        self.write(text)
        self.assertIsNone(version.promote_unreleased(self.path))
        self.assertEqual(self.read(), text)

    def test_wrong_version_link_is_replaced(self) -> None:
        """A guessed version in a hand-written link must not survive."""
        old = _released("1.1.0")
        wrong = version.release_link("2.0.0")
        self.write(HEADER + f"## [Unreleased]\n\nSummary.\n\n{wrong}\n\n- New.\n\n" + old)
        version.promote_unreleased(self.path)
        # Whole-file comparison also proves older releases keep their links.
        link = version.release_link("1.1.1")
        self.assertEqual(
            self.read(), HEADER + f"## [1.1.1]\n\nSummary. {link}\n\n- New.\n\n" + old
        )

    def test_lower_link_is_moved_under_heading(self) -> None:
        """A correct link lower in the section must move to the summary."""
        old = _released("1.1.0")
        link = version.release_link("1.1.1")
        self.write(HEADER + f"## [Unreleased]\n\nSummary.\n\n- New.\n\n{link}\n\n" + old)
        version.promote_unreleased(self.path)
        self.assertEqual(
            self.read(), HEADER + f"## [1.1.1]\n\nSummary. {link}\n\n- New.\n\n" + old
        )

    def test_link_inside_a_bullet_is_kept(self) -> None:
        """Only standalone link lines are removed, never entry text."""
        entry = f"- See {version.release_link('1.1.0')} for details."
        self.write(HEADER + f"## [Unreleased]\n\nSummary.\n\n{entry}\n\n" + _released("1.1.0"))
        version.promote_unreleased(self.path)
        self.assertIn(entry, self.read())

    def test_line_endings_are_preserved(self) -> None:
        """CRLF and LF files must both promote without changing endings."""
        old = _released("1.1.0")
        wrong = version.release_link("2.0.0")
        link = version.release_link("1.1.1")
        source = HEADER + f"## [Unreleased]\n\nSummary.\n\n- New.\n\n{wrong}\n\n" + old
        expected = HEADER + f"## [1.1.1]\n\nSummary. {link}\n\n- New.\n\n" + old
        for ending in ("\r\n", "\n"):
            with self.subTest(ending=repr(ending)):
                # Bytes in and out, so no platform translation hides a change.
                self.path.write_bytes(source.replace("\n", ending).encode("utf-8"))
                self.assertEqual(version.promote_unreleased(self.path), "1.1.1")
                self.assertEqual(
                    self.path.read_bytes(),
                    expected.replace("\n", ending).encode("utf-8"),
                )
                # The pre-commit guard must accept the result as well.
                version.check_release_link(self.path, "1.1.1")

    def test_wrong_link_on_summary_line_is_replaced(self) -> None:
        """A guessed suffix link must be swapped, not followed by another."""
        old = _released("1.1.0")
        wrong = version.release_link("2.0.0")
        self.write(HEADER + f"## [Unreleased]\n\nSummary. {wrong}\n\n- New.\n\n" + old)
        version.promote_unreleased(self.path)
        link = version.release_link("1.1.1")
        self.assertEqual(
            self.read(),
            HEADER + f"## [1.1.1]\n\nSummary. {link}\n\n- New.\n\n" + old,
        )

    def test_wrapped_summary_is_joined(self) -> None:
        """The link suffixes one line, so a wrapped sentence is unwrapped."""
        self.write(
            HEADER + "## [Unreleased]\n\nA wrapped\nsummary.\n### Added\n\n- New.\n\n"
            + _released("1.1.0")
        )
        version.promote_unreleased(self.path)
        link = version.release_link("1.1.1")
        self.assertIn(f"A wrapped summary. {link}\n\n### Added", self.read())

    def test_missing_summary_writes_nothing(self) -> None:
        """A section with no summary must abort before the file changes."""
        for body in ("- New.", "### Added\n\n- New."):
            with self.subTest(body=body):
                text = HEADER + f"## [Unreleased]\n\n{body}\n\n" + _released("1.1.0")
                self.write(text)
                with self.assertRaises(SystemExit):
                    version.promote_unreleased(self.path)
                self.assertEqual(self.read(), text)

    def test_no_unreleased_heading(self) -> None:
        """With nothing to promote, the caller needs None back."""
        self.write(HEADER + _released("1.1.0"))
        self.assertIsNone(version.promote_unreleased(self.path))


class CheckReleaseLinkTests(ChangelogTestCase):
    """check_release_link: the guard that runs before commit and push."""

    def assert_rejected(self, body: str) -> None:
        """Write *body* and require the guard to abort for 1.1.0."""
        self.write(HEADER + body)
        with self.assertRaises(SystemExit):
            version.check_release_link(self.path, "1.1.0")

    def test_accepts_already_linked_release(self) -> None:
        """A republish with nothing promoted must not false-fail."""
        self.write(HEADER + _released("1.1.0"))
        self.assertIsNone(version.promote_unreleased(self.path))
        version.check_release_link(self.path, "1.1.0")

    def test_accepts_dated_heading_and_crlf(self) -> None:
        """A date suffix or Windows endings must not cause a false abort."""
        link = version.release_link("1.1.0")
        text = HEADER + f"## [1.1.0] - 2026-04-14\n\nSummary. {link}\n"
        self.path.write_bytes(text.replace("\n", "\r\n").encode("utf-8"))
        version.check_release_link(self.path, "1.1.0")

    def test_rejects_missing_link(self) -> None:
        """A hand-written heading without a link must stop the publish."""
        self.assert_rejected("## [1.1.0]\n\n- New.\n\n" + _released("1.0.0"))

    def test_rejects_wrong_version_link(self) -> None:
        """A link copied from another release must stop the publish."""
        wrong = version.release_link("1.0.0")
        self.assert_rejected(f"## [1.1.0]\n\nSummary. {wrong}\n\n- New.\n")

    def test_rejects_link_lower_in_section(self) -> None:
        """The link has to end the summary line, not merely appear."""
        link = version.release_link("1.1.0")
        self.assert_rejected(f"## [1.1.0]\n\nSummary.\n\n- New. {link}\n")

    def test_rejects_other_layouts(self) -> None:
        """Only "summary, one space, link" on a single line passes."""
        link = version.release_link("1.1.0")
        for opening in (
            link,  # no summary
            f"{link} Summary.",  # link first
            f"Summary.\n{link}",  # link on the next line
            f"Summary.\n\n{link}",  # link in its own paragraph
            f"{link}\n\nSummary.",  # link above the summary
            f"Summary.{link}",  # no space
            f"Summary.  {link}",  # two spaces
            f"- New. {link}",  # a bullet is not a summary
            f"Summary. {link} {link}",  # duplicated link
        ):
            with self.subTest(opening=opening):
                self.assert_rejected(f"## [1.1.0]\n\n{opening}\n")

    def test_rejects_empty_section_before_linked_one(self) -> None:
        """The next release's content must not satisfy an empty section."""
        self.assert_rejected("## [1.1.0]\n\nSummary.\n\n" + _released("1.0.0"))

    def test_rejects_missing_heading(self) -> None:
        """A version with no section at all has no link to publish."""
        self.assert_rejected(_released("1.0.0"))


class LockfileSyncTests(ChangelogTestCase):
    """The release step must carry package.json's values into the lockfile."""

    def setUp(self) -> None:
        super().setUp()
        # Siblings of the temp changelog, like the real repository layout.
        self.package_json = self.path.with_name("package.json")
        self.lock = self.path.with_name("package-lock.json")
        self.engines = {"vscode": "^1.101.0"}
        stale = {"version": "1.0.0", "engines": {"vscode": "^1.74.0"}}
        self.lock.write_text(
            json.dumps({"version": "1.0.0", "packages": {"": stale}}),
            encoding="utf-8",
        )

    def assert_synced(self, pkg_version: str) -> None:
        """Run the sync for a 1.1.0 changelog and check all lockfile copies."""
        self.package_json.write_text(
            json.dumps({"version": pkg_version, "engines": self.engines}),
            encoding="utf-8",
        )
        self.write(HEADER + _released("1.1.0"))
        version.sync_version_from_changelog(self.package_json, self.path, pkg_version)
        lock = json.loads(self.lock.read_text(encoding="utf-8"))
        self.assertEqual(lock["version"], "1.1.0")
        self.assertEqual(
            lock["packages"][""], {"version": "1.1.0", "engines": self.engines}
        )

    def test_bumped_version_reaches_lockfile(self) -> None:
        """The normal release: package.json is behind the changelog."""
        self.assert_synced("1.0.0")

    def test_pre_set_version_reaches_lockfile(self) -> None:
        """package.json edited by hand already matches the changelog."""
        self.assert_synced("1.1.0")

    def test_missing_lockfile_is_not_created(self) -> None:
        """A checkout without a lockfile must not gain a partial one."""
        self.lock.unlink()
        self.package_json.write_text('{"version": "1.1.0"}', encoding="utf-8")
        version.sync_lockfile(self.package_json)
        self.assertFalse(self.lock.exists())

    def test_damaged_lockfile_stops_before_any_write(self) -> None:
        """package.json must not be bumped when the lockfile cannot follow."""
        package = json.dumps({"version": "1.0.0", "engines": self.engines})
        self.package_json.write_text(package, encoding="utf-8")
        self.write(HEADER + _released("1.1.0"))
        # Unparseable text, then valid JSON of each wrong shape.
        for damaged in (
            "<<<<<<< HEAD",
            "[]",
            "{}",
            '{"packages": []}',
            '{"packages": {}}',
            '{"packages": {"": null}}',
        ):
            with self.subTest(damaged=damaged):
                self.lock.write_text(damaged, encoding="utf-8")
                with self.assertRaises(SystemExit):
                    version.sync_version_from_changelog(
                        self.package_json, self.path, "1.0.0"
                    )
                self.assertEqual(
                    self.package_json.read_text(encoding="utf-8"), package
                )
                self.assertEqual(self.lock.read_text(encoding="utf-8"), damaged)


class ChecksUnaffectedTests(ChangelogTestCase):
    """checks.py never parses the changelog; it only receives the version."""

    def test_tag_check_gets_the_parsed_version(self) -> None:
        """Link lines must not change which tag is looked up."""
        self.write(HEADER + _released("1.1.0"))
        parsed = version.read_changelog_version(self.path)
        # Fake git: succeed and report no existing tag.
        fake = CompletedProcess(args=[], returncode=0, stdout="", stderr="")
        with mock.patch.object(checks, "run", return_value=fake) as run:
            checks.check_git_tag_conflict(parsed, cwd=ROOT)
        # The last call is the tag lookup built from the parsed version.
        self.assertEqual(run.call_args.args[0], ["git", "tag", "--list", "v1.1.0"])


class RepositoryChangelogTests(unittest.TestCase):
    """Guards the committed file, including headings written by hand."""

    def setUp(self) -> None:
        self.text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")

    def test_every_release_has_summary_and_link(self) -> None:
        """A hand-written heading in the real file needs both on one line."""
        releases = list(
            re.finditer(r"^## \[(\d+\.\d+\.\d+)\].*$", self.text, re.MULTILINE)
        )
        # Guard against the loop passing vacuously.
        self.assertGreater(len(releases), 0)
        for match in releases:
            number = match.group(1)
            with self.subTest(version=number):
                # Spelled out independently of the checker: prose (not a
                # heading, bullet or link), one space, then the link.
                link = re.escape(version.release_link(number))
                expected = re.compile(rf"\n\n(?![#\-\[<])[^\n]*[^ \n] {link}\n")
                self.assertIsNotNone(expected.match(self.text, match.end()))

    def test_header_links_full_history(self) -> None:
        """Mirrored copies need the header link outside any release."""
        # Everything before the first level-2 heading is the header.
        header = self.text.split("\n## [", 1)[0]
        self.assertIn(
            f"> Full release history: <{version.CHANGELOG_PAGE_URL}>", header
        )


if __name__ == "__main__":
    unittest.main()
