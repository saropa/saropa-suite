# Add Saropa Translate to the extension pack

**Status: Closed**

Saropa Translate (`saropa.saropa-translate`) was published on the VS Code Marketplace and Open VSX but was not part of Saropa Suite. Installing the suite therefore did not install it.

## Changes

Pack version 1.4.0:

- `package.json`: `saropa.saropa-translate` added to `extensionPack` as the seventh member; version raised to 1.4.0; description updated; `translate` and `localization` keywords added; `engines.vscode` raised from `^1.85.0` to `^1.101.0`.
- `README.md`: What's Included entry and member icon (`images/icon_saropa_translate.png`) added, extension counts changed to seven, Python and Ollama requirements stated.
- `bugs/ISSUE_REPORT_GUIDE.md`: member ID and repository row added, counts updated.
- `CHANGELOG.md`: 1.4.0 entry; the 1.3.0 note corrected to say that VS Code 1.74 to 1.84 stays on 1.2.3.
- `package-lock.json`: version and engines brought in line with `package.json` (previously 1.2.3 and `^1.74.0`).
- `scripts/modules/version.py`: `sync_lockfile` added and called from `sync_version_from_changelog`, so a release keeps the lockfile current.
- `scripts/tests/test_pack_manifest.py`: expected engine minimum raised to 1.101; membership assertion for Saropa Translate added; lockfile version and engines assertion added.
- `scripts/tests/test_version.py`: tests for the lockfile sync added.

## Engine minimum consequence

The pack takes the minimum VS Code version of its most demanding member, Saropa Translate (1.101). VS Code 1.85 to 1.100 does not receive 1.4.0 or later and stays on the last compatible release, 1.3.0.

## Editor behavior, from source

Read from the VS Code source at tag 1.90.0, with the pack-member and fallback functions also compared on `main`. Nothing was run in an editor.

**An older editor is offered the last compatible version, on install and on update.**

- Install: `getCompatibleVersion` in [abstractExtensionManagementService.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/platform/extensionManagement/common/abstractExtensionManagementService.ts) falls back to `getCompatibleExtension`, which queries all versions.
- Update: `checkForUpdates` in [extensionsWorkbenchService.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/workbench/contrib/extensions/browser/extensionsWorkbenchService.ts) asks for `compatible: true`; when the latest version fails the engine check, `queryGalleryExtensions` in [extensionGalleryService.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/platform/extensionManagement/common/extensionGalleryService.ts) queries all versions and takes the newest that passes.
- The [publishing documentation](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) says a release requiring a newer editor is only available on that editor or later; it does not describe the fallback.

**A pack with a lower minimum than one of its members still installs, without that member.** In `getAllDepsAndPackExtensions`, a pack member with no compatible version is logged as "Skipping the packed extension as it cannot be installed" and the loop continues; only an `extensionDependencies` entry fails the install. For a pack declaring `^1.85.0` on VS Code 1.90, Saropa Translate would be skipped: its release tags from v0.2.1 to v0.6.6 all declare `^1.101.0`. The same function installs only members absent from the installed pack's manifest, so by this logic a later pack update does not retry the skipped member, even after the editor is upgraded.

**Open VSX.** The server's [LocalVSCodeService.java](https://github.com/eclipse/openvsx/blob/master/server/src/main/java/org/eclipse/openvsx/adapter/LocalVSCodeService.java) answers the same gallery query, honors the include-all-versions flag and returns each version's engine, which is what the client-side fallback needs. A [Cursor forum reply](https://forum.cursor.com/t/cursor-marketplace-installs-offers-outdated-version-of-open-vsx-extension-despite-latest-version-being-available-upstream/159718), apparently from Cursor staff, says Cursor installs the last compatible version. Behavior in VSCodium, Theia and other editors is unverified.

`engines.vscode` stays at `^1.101.0`; lowering it is an owner decision.

## Saropa Translate 0.6.6 readiness

From the v0.6.6 tag of the Saropa Translate repository: translation features are switched on (`TRANSLATION_FEATURES = true` in `extension/src/features.ts`), and the extension offers setup checks, audit, translation runs through a local Ollama model, and review. The repository README still says "In development", lists runs on real projects and the model benchmark as open, and describes the package as limited to audit reports; the last statement contradicts the feature flag, while the 0.6.6 changelog mentions a review run on a real project. Translation quality is unverified.

## Review findings and resolution

| Finding | Resolution |
|---------|------------|
| No test asserted that Saropa Translate is a member, although the engine minimum depends on it. | Added `test_saropa_translate_is_a_member`. |
| README Getting Started said "No configuration required" and then listed requirements. | Reworded: most extensions need no setup; Saropa Translate needs Python 3, plus Ollama and a translation model for translation runs. |
| CHANGELOG said VS Code 1.85 to 1.100 "can no longer install the pack", which overstated the effect. | Reworded in both places: those versions do not receive 1.4.0 or later and stay on 1.3.0. |

A search of `scripts/tests` for the changed file names, symbols and literals found no assertion broken by the change.

## Tests

Run from the repository root:

```
D:\Tools\Python\Python314\python.exe -m unittest scripts/tests/test_pack_manifest.py scripts/tests/test_version.py scripts/tests/test_publish.py
```

Result: 68 tests, all passed.

## Not verified

- Installing a 1.4.0 build in VS Code.
- Behavior on VS Code versions older than 1.101 in a running editor; the section above rests on source reading.

## Follow-up review: lockfile handling

- `package-lock.json` is validated (parses as JSON, has `packages[""]`) before `CHANGELOG.md` or `package.json` is written. A damaged lockfile stops the run with regeneration instructions.
- `--dry-run` reports a pending lockfile update without writing it.
- `CONTRIBUTING.md` lists `package-lock.json` among the publish files, and the add-a-member steps run `npm install --package-lock-only` before the tests.
- The release commit already stages `package-lock.json`: the file is tracked and `commit_all_and_push` runs `git add -A`. No change was needed.
- The 1.3.0 "Minimum VS Code version" bullet in `CHANGELOG.md` now says older editors stay on 1.2.3.
- The minimum VS Code version stays at `^1.101.0`.

The test command above then ran 72 tests, all passed.
