'use strict';

/**
 * Tests for `src/extension.js` with a stub `vscode` module injected into the
 * require cache, since the real module only exists inside the extension host.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

/** Calls recorded by the stub, reset per test. */
let recorded;

/** Minimal stand-in for the `vscode` API surface used by `extension.js`. */
const vscodeStub = {
    window: {
        showInformationMessage: async (...args) => { recorded.info.push(args); return undefined; },
        showWarningMessage: async (...args) => { recorded.warn.push(args); },
        setStatusBarMessage: () => {},
    },
    env: { openExternal: async () => true },
    Uri: { parse: (value) => ({ value }) },
    extensions: { getExtension: (id) => (recorded.installed.includes(id) ? { id } : undefined) },
};

// Resolve `require('vscode')` to the stub for every module loaded after this point.
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolve(request, ...rest) {
    // Only the `vscode` request is redirected; everything else resolves normally.
    if (request === 'vscode') {
        return 'vscode';
    }
    return originalResolve.call(this, request, ...rest);
};
require.cache.vscode = { id: 'vscode', filename: 'vscode', loaded: true, exports: vscodeStub };

const extension = require(path.join(__dirname, '..', 'src', 'extension.js'));
const { KEYS } = require('../src/ratePrompt');

/** Fake ExtensionContext with the manifest's real member list. */
function fakeContext() {
    const store = new Map();
    return {
        subscriptions: [],
        extension: { packageJSON: require('../package.json') },
        globalState: { get: (k) => store.get(k), update: async (k, v) => { store.set(k, v); } },
        store,
    };
}

/** Let the fire-and-forget promise chain settle. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('activate counts a day when a member from extensionPack is installed', async () => {
    recorded = { info: [], warn: [], installed: ['saropa.saropa-lints'] };
    const context = fakeContext();
    extension.activate(context);
    await settle();
    assert.equal(context.store.get(KEYS.useCount), 1);
    assert.equal(context.subscriptions.length, 1);
    assert.equal(recorded.info.length, 0);
});

test('activate counts nothing when no member is installed', async () => {
    recorded = { info: [], warn: [], installed: [] };
    const context = fakeContext();
    extension.activate(context);
    await settle();
    assert.equal(context.store.size, 0);
});

test('manifest declares the runtime entry points the extension needs', () => {
    const pkg = require('../package.json');
    assert.equal(pkg.main, './src/extension.js');
    assert.deepEqual(pkg.activationEvents, ['onStartupFinished']);
    assert.ok(Array.isArray(pkg.extensionPack) && pkg.extensionPack.length > 0);
});
