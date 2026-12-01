"""Tests for the code-less guard (scripts/modules/codeless.py).

The two file listings are faked, so neither vsce nor git is needed.

Run from the repository root:
    python -m unittest discover -s scripts/tests -t .
"""

import unittest
from pathlib import Path
from subprocess import CompletedProcess
from unittest import mock

from scripts.modules import codeless

# Only used as the working directory handed to the faked runner.
ROOT = Path(__file__).resolve().parents[2]
# A manifest and file list that the guard must accept.
CLEAN_PKG = {"name": "saropa-suite", "extensionPack": ["saropa.example"]}
CLEAN_FILES = ["package.json", "README.md"]


class CodelessGuardTests(unittest.TestCase):
    """Each forbidden thing aborts; a clean pack passes."""

    def check(self, pkg=CLEAN_PKG, vsix=CLEAN_FILES, repo=CLEAN_FILES,
              returncode=0) -> None:
        """Run the guard against the given manifest and file listings."""

        def fake_run(cmd, **_kwargs) -> CompletedProcess:
            # vsce prints one name per line; git -z separates with NUL.
            out = "\n".join(vsix) if cmd[0] == "vsce" else "\0".join(repo)
            return CompletedProcess(cmd, returncode, stdout=out, stderr="")

        # print is silenced to keep the test output readable.
        with mock.patch.object(codeless, "run", side_effect=fake_run), \
                mock.patch("builtins.print"):
            codeless.check_codeless(pkg, ROOT)

    def test_clean_pack_passes(self) -> None:
        """No exception for a manifest and files without code."""
        self.check()

    def test_six_member_pack_passes(self) -> None:
        """Adding a member only adds an id string to extensionPack; it is not
        code and must not trip the guard."""
        ids = [f"saropa.example{n}" for n in range(6)]
        self.check(pkg={**CLEAN_PKG, "extensionPack": ids})

    def test_each_manifest_key_fails(self) -> None:
        """Presence is what is forbidden, so an empty value still fails."""
        for key in codeless.FORBIDDEN_MANIFEST_KEYS:
            with self.subTest(key=key), self.assertRaises(SystemExit):
                self.check(pkg={**CLEAN_PKG, key: ""})

    def test_each_script_type_fails_in_either_list(self) -> None:
        """Suffix matching ignores case and covers both listings."""
        for suffix in codeless.FORBIDDEN_SUFFIXES:
            files = [*CLEAN_FILES, "src/Extension" + suffix.upper()]
            for listing in ("vsix", "repo"):
                with self.subTest(suffix=suffix, listing=listing), \
                        self.assertRaises(SystemExit):
                    self.check(**{listing: files})

    def test_unreadable_list_fails(self) -> None:
        """A failed listing command must not count as a pass."""
        with self.assertRaises(SystemExit):
            self.check(returncode=1)


if __name__ == "__main__":
    unittest.main()
