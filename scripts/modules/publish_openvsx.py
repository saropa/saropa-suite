"""
Publish to the Open VSX Registry.

Open VSX (https://open-vsx.org/) is the open-source alternative to the
VS Code Marketplace, used by VS Codium, Gitpod, Eclipse Theia, and others.

Normal path: pushing the vX.Y.Z tag starts .github/workflows/release.yml,
which publishes with Open VSX trusted publishing (OIDC, no stored token).
Fallback: --openvsx-local publishes from this machine with OVSX_PAT, a
personal access token from https://open-vsx.org/.

The constants here are the single source of truth for both paths.
"""

import os
from pathlib import Path

from scripts.modules.log import heading, run, success, warn

# The trusted publisher registered on open-vsx.org names this exact workflow
# file, so renaming the file breaks publishing until the registration is
# recreated.
CI_WORKFLOW = "release.yml"

# Pinned so a new ovsx release cannot change what a release run does. Trusted
# publishing needs 1.1.0 or later; ovsx itself needs Node 22 or later
# (release.yml sets the Node version).
OVSX_PACKAGE = "ovsx@1.4.0"

# --skip-duplicate makes a retried workflow, or a run after --openvsx-local,
# succeed instead of failing on a version that is already there.
OVSX_PUBLISH = ["npx", "--yes", OVSX_PACKAGE, "publish", "--skip-duplicate"]

# Lines of output shown in CI, where the log is all there is to diagnose a
# failed run.
CI_LOG_LINES = 200


def publish(vsix_path: Path, *, cwd: Path) -> None:
    """Publish a .vsix file to Open VSX from this machine with OVSX_PAT.

    This step is intentionally non-fatal.  If the OVSX_PAT token is
    missing or the upload fails, the script warns and continues — the
    primary Marketplace publish has already succeeded by this point.

    Args:
        vsix_path: Path to the .vsix file to upload.
        cwd:       Working directory for subprocess calls.
    """
    heading("Publishing to Open VSX Registry (local, OVSX_PAT)")

    if not os.environ.get("OVSX_PAT", "").strip():
        warn(
            "OVSX_PAT environment variable is not set — skipping Open VSX.\n"
            "  To publish to Open VSX, create a token at https://open-vsx.org/\n"
            "  and set it:  export OVSX_PAT=<your-token>"
        )
        return

    # The token travels in the inherited OVSX_PAT variable, not on the command
    # line: run() echoes the command into the terminal and the log file.
    result = run(
        [*OVSX_PUBLISH, str(vsix_path)],
        cwd=cwd,
        capture=True,
        check=False,
    )

    if result.returncode != 0:
        # Not fatal — the Marketplace publish already succeeded
        warn(
            "Open VSX publish failed. Check the log for details.\n"
            "  You can retry from the workflow page, or run again with "
            "--openvsx-local."
        )
    else:
        success("Published to Open VSX Registry.")
