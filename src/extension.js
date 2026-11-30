'use strict';

/**
 * Saropa Suite runtime entry point.
 *
 * The pack's only runtime behavior is the shared Saropa "please rate" prompt
 * (`ratePrompt.js`). Everything else the user sees comes from the bundled member
 * extensions listed in `package.json` → `extensionPack`.
 */

const vscode = require('vscode');
const { maybePromptForRating } = require('./ratePrompt');

/**
 * Activated by `onStartupFinished`, so it never delays VS Code startup.
 * @param {import('vscode').ExtensionContext} context
 */
function activate(context) {
    // Set by the disposable below when the extension deactivates, so a toast is
    // not shown after the window or the extension has gone away mid-wait.
    let cancelled = false;
    context.subscriptions.push({ dispose: () => { cancelled = true; } });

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
            isCancelled: () => cancelled,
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
