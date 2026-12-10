"""Tests that the real pack manifest and README agree on the member list.

Unlike the other test files these read the real package.json and README.md:
the drift they guard against (a member added to extensionPack but not to the
README, or a stale "five" left in the intro) only exists in the real files.

Run from the repository root:
    python -m unittest discover -s scripts/tests -t .
"""

import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PKG = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
README = (ROOT / "README.md").read_text(encoding="utf-8")
# Member counts the README intro may spell out; extend when the pack grows.
NUMBER_WORDS = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five",
                6: "six", 7: "seven", 8: "eight"}
ID_FORMAT = re.compile(r"^[a-z0-9_-]+\.[a-z0-9_-]+$")


def included_section() -> str:
    """README text from "What's Included" up to the next top-level rule block."""
    start = README.index("What's Included")
    end = README.index("Foundation Library", start)
    return README[start:end]


class PackManifestTests(unittest.TestCase):
    """The member list, the README entries and the count word stay in step."""

    def test_no_duplicate_members(self) -> None:
        """A repeated id is a copy-paste error and would double-count."""
        pack = PKG["extensionPack"]
        self.assertEqual(len(pack), len(set(pack)))

    def test_ids_are_well_formed(self) -> None:
        """Marketplace ids are publisher.name; anything else cannot install."""
        for ext_id in PKG["extensionPack"]:
            with self.subTest(ext_id=ext_id):
                self.assertRegex(ext_id, ID_FORMAT)

    def test_saropa_utils_is_a_member(self) -> None:
        """Saropa Utils is a pack member as of 1.3.0; removal must be deliberate."""
        self.assertIn("saropa.saropa-utils", PKG["extensionPack"])

    def test_saropa_translate_is_a_member(self) -> None:
        """Saropa Translate is a pack member as of 1.4.0. The ^1.101.0 engine
        minimum exists only because of it, so removing it must be deliberate
        and revisit test_engine_covers_member_minimum."""
        self.assertIn("saropa.saropa-translate", PKG["extensionPack"])

    def test_readme_has_one_entry_per_member(self) -> None:
        """Each member needs exactly one linked heading in What's Included."""
        section = included_section()
        for ext_id in PKG["extensionPack"]:
            link = "https://marketplace.visualstudio.com/items?itemName=" + ext_id
            with self.subTest(ext_id=ext_id):
                # Heading form: "### <img ...> [Name](link)".
                heading = re.findall(r"^### .*\]\(" + re.escape(link) + r"\)",
                                     section, re.M)
                self.assertEqual(len(heading), 1)

    def test_readme_has_no_entry_for_a_non_member(self) -> None:
        """A heading with no extensionPack id means a member was removed from
        the manifest but not the README."""
        found = re.findall(r"^### .*itemName=([\w.-]+)\)", included_section(), re.M)
        self.assertEqual(sorted(found), sorted(PKG["extensionPack"]))

    def test_readme_intro_count_matches_pack(self) -> None:
        """The intro spells the member count as a word; it must equal the list."""
        intro = README.splitlines()[2]
        word = NUMBER_WORDS[len(PKG["extensionPack"])]
        self.assertIn("bundles " + word + " ", intro)
        # No other count word may appear beside "extensions" in the intro.
        for other in NUMBER_WORDS.values():
            if other != word:
                self.assertNotIn("bundles " + other + " ", intro)

    def test_engine_covers_member_minimum(self) -> None:
        """The pack must not declare an older VS Code than its most demanding
        member, Saropa Translate (^1.101.0), needs; otherwise the pack installs
        where that member cannot."""
        match = re.match(r"\^1\.(\d+)\.", PKG["engines"]["vscode"])
        self.assertIsNotNone(match)
        self.assertGreaterEqual(int(match.group(1)), 101)

    def test_lockfile_matches_manifest(self) -> None:
        """package-lock.json repeats the version and engines; a stale copy
        names the wrong release and the wrong minimum editor."""
        lock = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))
        root = lock["packages"][""]
        self.assertEqual(lock["version"], PKG["version"])
        self.assertEqual(root["version"], PKG["version"])
        self.assertEqual(root["engines"], PKG["engines"])

    def test_readme_images_exist(self) -> None:
        """Every images/ path the README references must be a real file.

        A missing file ships a broken image on the Marketplace page and is
        only noticed after publishing; checking the paths here catches a typo
        or an asset left out of the commit.
        """
        paths = re.findall(r'src="(images/[^"]+)"', README)
        self.assertTrue(paths, "README references no images; pattern is stale")
        for rel in paths:
            with self.subTest(path=rel):
                self.assertTrue((ROOT / rel).is_file())

    def test_pack_stays_codeless(self) -> None:
        """Adding a member must not add code fields (see CLAUDE.md)."""
        for key in ("main", "browser", "activationEvents", "contributes"):
            with self.subTest(key=key):
                self.assertNotIn(key, PKG)


if __name__ == "__main__":
    unittest.main()
