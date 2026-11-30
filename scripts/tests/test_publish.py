"""Tests for scripts/publish.py: --dry-run must not release anything.

publish.main() runs against a temporary project with every external command
mocked, so nothing is installed, committed, pushed, packaged or published.

Run from the repository root:
    python -m unittest discover -s scripts/tests -t .
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from subprocess import CompletedProcess
from unittest import mock

from scripts import publish
from scripts.modules import checks, codeless, color, git, version

# CRLF on purpose: a rewrite that normalized endings would show up as a change.
RELEASED = (
    "# Changelog\r\n\r\n## [1.1.0]\r\n\r\nOld summary. "
    + version.release_link("1.1.0")
    + "\r\n\r\n- Old.\r\n"
)
UNRELEASED = RELEASED.replace(
    "## [1.1.0]", "## [Unreleased]\r\n\r\nNew summary.\r\n\r\n- New.\r\n\r\n## [1.1.0]"
)

# Every publish.py name that would reach outside the process.  Replaced with
# mocks so a regression fails an assertion instead of doing the real thing.
EXTERNAL = (
    "check_node_version",
    "ensure_vsce",
    "ensure_ovsx",
    "check_vsce_pat",
    "check_ovsx_pat",
    "check_marketplace_listings",
    "package_extension",
    "publish_to_marketplace",
    "publish_to_openvsx",
    "poll_until_live",
    "confirm",
    "_open_in_browser",
    "_reveal_in_explorer",
)

# Static package.json checks; they need real files and are not under test.
STATIC_CHECKS = (
    "check_required_fields",
    "check_engines",
    "check_categories",
    "check_license",
    "check_repository",
    "check_readme",
    "check_icon",
    "check_vscodeignore",
)


class PublishTestCase(unittest.TestCase):
    """Temporary project plus mocks around every side effect."""

    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        # In a TTY, color.py wraps values in ANSI codes, which would split the
        # plain substrings the assertions look for.
        self.patch(color, "_COLOR_ENABLED", False)
        self.package_json = self.root / "package.json"
        self.changelog = self.root / "CHANGELOG.md"

        # Redirect every path publish.py uses away from the real repository.
        self.patch(publish, "ROOT", self.root)
        self.patch(publish, "PACKAGE_JSON", self.package_json)
        self.patch(publish, "CHANGELOG_PATH", self.changelog)
        self.patch(publish, "README_PATH", self.root / "README.md")
        # The log file is replaced too, so no reports/ folder is created.
        self.patch(publish, "init_log_file", return_value=self.root / "x.log")
        self.patch(publish, "close_log_file")

        self.mocks = {n: self.patch(publish, n) for n in EXTERNAL}
        for name in STATIC_CHECKS:
            self.patch(publish, name)
        self.mocks["package_extension"].return_value = self.root / "a.vsix"

        # git.py and checks.py keep their real logic; only the runner is fake,
        # so the exact commands that would have run are recorded.
        self.commands: list[list[str]] = []
        self.patch(git, "run", side_effect=self.fake_run)
        self.patch(checks, "run", side_effect=self.fake_run)
        # The code-less guard stays real too; only its listings are faked.
        self.patch(codeless, "run", side_effect=self.fake_run)
        # Last line of defense against any unmocked subprocess.
        self.patch(publish.subprocess, "run", side_effect=AssertionError)
        self.patch(publish.subprocess, "Popen", side_effect=AssertionError)
        # Captured rather than shown, so tests can assert on the messages.
        self.printed = self.patch(sys.modules["builtins"], "print")

    def patch(self, target, name, *args, **kwargs):
        """Patch an attribute for the duration of one test."""
        patcher = mock.patch.object(target, name, *args, **kwargs)
        patched = patcher.start()
        self.addCleanup(patcher.stop)
        return patched

    def fake_run(self, cmd, **_kwargs) -> CompletedProcess:
        """Record a command and report success with a dirty working tree."""
        self.commands.append(cmd)
        # A dirty tree makes a real commit path issue add/commit, not skip it.
        out = " M file" if cmd[:2] == ["git", "status"] else ""
        # The code-less guard rejects an empty listing, so name one file.
        if cmd[:2] in (["vsce", "ls"], ["git", "ls-files"]):
            out = "package.json"
        return CompletedProcess(cmd, 0, stdout=out, stderr="")

    def project(self, changelog: str, pkg_version: str = "1.1.0") -> None:
        """Write the temporary project's two version files."""
        self.changelog.write_bytes(changelog.encode("utf-8"))
        self.package_json.write_text(
            json.dumps(
                {
                    "name": "saropa-suite",
                    "publisher": "saropa",
                    "version": pkg_version,
                    "extensionPack": ["saropa.example"],
                }
            ),
            encoding="utf-8",
        )

    def snapshot(self) -> dict[str, bytes]:
        """Every file in the temporary project, byte for byte."""
        return {p.name: p.read_bytes() for p in self.root.iterdir()}

    def main(self, *argv: str) -> None:
        """Run publish.main() with the given command-line arguments."""
        with mock.patch.object(sys, "argv", ["publish.py", *argv]):
            publish.main()

    def output(self) -> str:
        """Everything the run printed."""
        return "\n".join(str(c.args[0]) for c in self.printed.call_args_list)


class DryRunTests(PublishTestCase):
    """--dry-run validates and packages without releasing anything."""

    def assert_no_side_effects(self, before: dict[str, bytes]) -> None:
        """No file change, no mutating git command, no publish step."""
        self.assertEqual(self.snapshot(), before)
        # An allow-list: any other command is a failure.
        for cmd in self.commands:
            if cmd[0] == "git":
                self.assertIn(
                    cmd[1:3],
                    (
                        ["rev-parse", "--is-inside-work-tree"],
                        ["tag", "--list"],
                        ["ls-files", "-z"],  # code-less guard, read-only
                    ),
                )
            else:
                # Both vsce commands only read.
                self.assertIn(cmd[:2], (["vsce", "show"], ["vsce", "ls"]))
        for name in (
            "ensure_ovsx",
            "check_vsce_pat",
            "check_ovsx_pat",
            "publish_to_marketplace",
            "publish_to_openvsx",
            "poll_until_live",
            "confirm",
            "_open_in_browser",
            "_reveal_in_explorer",
        ):
            self.mocks[name].assert_not_called()
        self.mocks["package_extension"].assert_called_once_with(self.root)

    def test_pending_unreleased(self) -> None:
        """The next version is reported and checked, but never written."""
        self.project(UNRELEASED)
        before = self.snapshot()
        self.main("--dry-run")
        self.assert_no_side_effects(before)
        self.assertIn("Next release version: 1.1.1", self.output())
        self.assertIn("[1.1.1] has its summary and saropa.com link", self.output())
        self.assertIn("This .vsix is version 1.1.0", self.output())
        # The tag check targets the version a real run would publish.
        self.assertIn(["git", "tag", "--list", "v1.1.1"], self.commands)

    def test_bump_level(self) -> None:
        """--bump still drives the reported version."""
        self.project(UNRELEASED)
        before = self.snapshot()
        self.main("--dry-run", "--bump", "minor")
        self.assert_no_side_effects(before)
        self.assertIn("Next release version: 1.2.0", self.output())

    def test_package_json_out_of_sync(self) -> None:
        """A needed version sync is reported, not performed."""
        self.project(RELEASED, pkg_version="1.0.0")
        before = self.snapshot()
        self.main("--dry-run")
        self.assert_no_side_effects(before)
        self.assertIn("Would update package.json: 1.0.0 -> 1.1.0", self.output())

    def test_nothing_pending(self) -> None:
        """With versions in step there is no mismatch warning."""
        self.project(RELEASED)
        before = self.snapshot()
        self.main("--dry-run")
        self.assert_no_side_effects(before)
        self.assertNotIn("not the v", self.output())

    def test_unreleased_below_numbered_heading_fails(self) -> None:
        """A real run would publish 1.1.0, so the dry run must not pass."""
        # Move [Unreleased] under the released section.
        self.project(
            RELEASED + "\r\n## [Unreleased]\r\n\r\nNew summary.\r\n\r\n- New.\r\n"
        )
        before = self.snapshot()
        with self.assertRaises(SystemExit):
            self.main("--dry-run")
        self.assertEqual(self.snapshot(), before)
        self.assertIn("[Unreleased] below a numbered heading", self.output())
        self.assertIn("would publish 1.1.0, not the planned 1.1.1", self.output())
        self.mocks["package_extension"].assert_not_called()

    def test_version_matches_but_changelog_unpromoted(self) -> None:
        """A pre-bumped package.json gets the changelog-specific warning."""
        self.project(UNRELEASED, pkg_version="1.1.1")
        before = self.snapshot()
        self.main("--dry-run")
        self.assert_no_side_effects(before)
        self.assertIn("packaged CHANGELOG.md is not promoted", self.output())
        # The version-mismatch wording would be false here.
        self.assertNotIn("not the v", self.output())

    def test_missing_link_still_fails(self) -> None:
        """The link guard must still stop a bad hand-written heading."""
        self.project("## [1.1.0]\n\n- No link.\n")
        before = self.snapshot()
        with self.assertRaises(SystemExit):
            self.main("--dry-run")
        self.assertEqual(self.snapshot(), before)
        self.mocks["package_extension"].assert_not_called()


class CodelessBlockTests(PublishTestCase):
    """Code in the pack stops dry and real runs before any release step."""

    def test_main_entry_stops_both_modes(self) -> None:
        """No file edit, command, package or publish follows the failure."""
        for argv in (["--dry-run"], []):
            with self.subTest(argv=argv):
                self.project(UNRELEASED)
                pkg = json.loads(self.package_json.read_text(encoding="utf-8"))
                pkg["main"] = "./x"
                self.package_json.write_text(json.dumps(pkg), encoding="utf-8")
                before = self.snapshot()
                with self.assertRaises(SystemExit):
                    self.main(*argv)
                self.assertEqual(self.snapshot(), before)
                self.assertEqual(self.commands, [])
                self.mocks["package_extension"].assert_not_called()
                self.mocks["publish_to_marketplace"].assert_not_called()


class FullPublishTests(PublishTestCase):
    """The non-dry-run path still writes, commits, publishes and tags."""

    def test_release_steps_unchanged(self) -> None:
        """Promotion, sync, commit, publish and tag all still happen."""
        self.project(UNRELEASED)
        self.mocks["check_vsce_pat"].return_value = True
        self.mocks["check_ovsx_pat"].return_value = True
        self.mocks["confirm"].return_value = True
        self.main()

        # Promotion wrote the new section, keeping the CRLF endings.
        link = version.release_link("1.1.1")
        self.assertIn(
            f"## [1.1.1]\r\n\r\nNew summary. {link}\r\n".encode(),
            self.changelog.read_bytes(),
        )
        self.assertEqual(
            json.loads(self.package_json.read_text(encoding="utf-8"))["version"],
            "1.1.1",
        )
        self.assertIn(["git", "commit", "-m", "Release v1.1.1"], self.commands)
        self.assertIn(["git", "push"], self.commands)
        self.assertIn(["git", "push", "origin", "v1.1.1"], self.commands)
        self.mocks["publish_to_marketplace"].assert_called_once()
        self.mocks["publish_to_openvsx"].assert_called_once()
        self.mocks["poll_until_live"].assert_called_once()


if __name__ == "__main__":
    unittest.main()
