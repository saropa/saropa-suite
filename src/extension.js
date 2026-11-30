'use strict';

// The suite's only runtime code: a request for a store rating.
const vscode = require('vscode');

// Button labels and addresses, each written once. The apostrophe in "Don’t" is typographic on purpose.
const MARKETPLACE = 'Rate on Marketplace';
const OPEN_VSX = 'Rate on Open VSX';
const NOT_NOW = 'Not now';
const NEVER = 'Don’t ask again';
const REVIEW_URLS = {
    [MARKETPLACE]: 'https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite&ssr=false#review-details',
    [OPEN_VSX]: 'https://open-vsx.org/extension/saropa/saropa-suite/reviews',
};

// The wording matches the sibling extensions: change it only on request, character for character.
const MESSAGE = 'Finding Saropa Suite helpful? A quick rating or review helps other developers find it, and it really motivates the people building it. Every one counts! If it could be more helpful, please raise an issue report. [View the store page](https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite) · [Report an issue](https://github.com/saropa/saropa-suite/issues)';

// True means never ask again. 1.2.0 wrote this key, so its users' choice carries over.
const DISMISSED_KEY = 'saropaSuite.rate.dismissed';
// Written by 1.2.1, which did not record the answer, so anyone it asked is never asked again.
const SHOWN_1_2_1_KEY = 'saropaSuite.rate.shown';
// Activations left until the next request.
const WAIT_KEY = 'saropaSuite.rate.wait';
const ACTIVATIONS_BETWEEN_REQUESTS = 10;

async function askForRating({ globalState }) {
    if (globalState.get(DISMISSED_KEY) === true || globalState.get(SHOWN_1_2_1_KEY) === true) {
        return;
    }
    // Unset on first startup, so the first request is immediate.
    const wait = globalState.get(WAIT_KEY, 0);
    if (wait > 1) {
        await globalState.update(WAIT_KEY, wait - 1);
        return;
    }
    // Saved before showing, so an ignored message does not return on the next start.
    await globalState.update(WAIT_KEY, ACTIVATIONS_BETWEEN_REQUESTS);

    const choice = await vscode.window.showInformationMessage(MESSAGE, MARKETPLACE, OPEN_VSX, NOT_NOW, NEVER);
    // Closing the message means the same as "Not now": the stored wait already covers both.
    if (!choice || choice === NOT_NOW) {
        return;
    }
    // Saved before opening, so a page that fails to open cannot lead to asking again.
    await globalState.update(DISMISSED_KEY, true);
    const url = REVIEW_URLS[choice];
    // "Don’t ask again" has no page. openExternal resolves false when nothing was opened.
    if (url && !(await vscode.env.openExternal(vscode.Uri.parse(url)))) {
        console.error('[saropa-suite] review page not opened', url);
    }
}

function activate(context) {
    // Not awaited: activation must not wait for an answer. A failure is only logged.
    askForRating(context).catch((error) => console.error('[saropa-suite] rating prompt failed', error));
}

module.exports = { activate };
