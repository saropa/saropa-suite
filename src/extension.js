'use strict';

// The suite's only runtime code: one request for a store rating, shown once ever.
const vscode = require('vscode');

// Button label -> review page, so each label and URL is written in one place.
const STORES = {
    'Rate on Marketplace': 'https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite&ssr=false#review-details',
    'Rate on Open VSX': 'https://open-vsx.org/extension/saropa/saropa-suite/reviews',
};

async function askForRating({ globalState }) {
    // The second key was written by 1.2.0 when a user ended its reminder; honor that choice.
    if (globalState.get('saropaSuite.rate.shown') || globalState.get('saropaSuite.rate.dismissed') === true) {
        return;
    }
    // Saved before showing, so ignoring or closing the message never brings it back.
    await globalState.update('saropaSuite.rate.shown', true);
    // The wording is owner-approved: change it only on request, character for character.
    const choice = await vscode.window.showInformationMessage(
        'Finding Saropa Suite helpful? A quick rating or review helps other developers find it, and it really motivates the people building it. Every one counts!',
        ...Object.keys(STORES),
    );
    // No choice means the message was closed.
    if (choice) {
        await vscode.env.openExternal(vscode.Uri.parse(STORES[choice]));
    }
}

function activate(context) {
    // Not awaited: activation must not wait for an answer. A failure is only logged.
    askForRating(context).catch((error) => console.error('[saropa-suite] rating prompt failed', error));
}

module.exports = { activate };
