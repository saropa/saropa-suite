'use strict';

/**
 * Saropa Suite runtime entry point.
 *
 * The pack's only runtime behavior is the shared Saropa "please rate" prompt
 * (`ratePrompt.js`). Everything else the user sees comes from the bundled member
 * extensions listed in `package.json` → `extensionPack`.
 */

const vscode = require('vscode');
const { createCancellation, maybePromptForRating, releaseOpenToast } = require('./ratePrompt');

/**
 * Activated by `onStartupFinished`, so it never delays VS Code startup.
 * @param {import('vscode').ExtensionContext} context
 */
function activate(context) {
    // Owns the settle-delay timer. Disposed with the extension so the timer is
    // cleared (not left running after deactivate) and a pending toast is not
    // shown after the window or the extension has gone away mid-wait.
    const cancellation = createCancellation();
    context.subscriptions.push({
        dispose: () => {
            cancellation.cancel();
            // A toast still open in this window would otherwise block other
            // windows until its marker expires; clearing it is best-effort.
            releaseOpenToast(context.globalState);
        },
    });

    // Member ids come from this extension's own manifest, so `extensionPack` stays
    // the single source of the member list.
    const memberIds = readMemberIds(context);

    // Fire-and-forget: `maybePromptForRating` never rejects, and the extra catch
    // guards against an unexpected synchronous throw turning into an unhandled rejection.
    Promise.resolve()
        .then(() => maybePromptForRating({
            globalState: context.globalState,
            showInformationMessage: (message, ...items) => vscode.window.showInformationMessage(message, ...items),
            showWarningMessage: (message) => vscode.window.showWarningMessage(message),
            setStatusBarMessage: (message, timeoutMs) => vscode.window.setStatusBarMessage(message, timeoutMs),
            openExternal: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
            isMemberInstalled: () => memberIds.some((id) => vscode.extensions.getExtension(id) !== undefined),
            sleep: cancellation.sleep,
            isCancelled: cancellation.isCancelled,
        }))
        .catch((error) => console.error('[saropa-suite] rate prompt failed', error));
}

/**
 * Read `extensionPack` from the running extension's manifest.
 * @param {import('vscode').ExtensionContext} context
 * @returns {string[]}
 */
function readMemberIds(context) {
    const pack = context.extension && context.extension.packageJSON && context.extension.packageJSON.extensionPack;
    // A malformed or missing list means no member can be confirmed, so no day counts.
    return Array.isArray(pack) ? pack.filter((id) => typeof id === 'string') : [];
}

/** Nothing to clean up beyond `context.subscriptions`, which VS Code disposes. */
function deactivate() {}

module.exports = { activate, deactivate };
