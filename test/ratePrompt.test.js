'use strict';

/**
 * Tests for `src/ratePrompt.js`, run with the built-in runner: `node --test test/`.
 * No `vscode` module is loaded; every VS Code API is a stub passed through `deps`.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const rp = require('../src/ratePrompt');

/** Fixed "today" so day-based counting is deterministic. */
const DAY1 = new Date(2026, 10, 30, 9, 0, 0);
const DAY2 = new Date(2026, 11, 1, 9, 0, 0);

/**
 * In-memory stand-in for `ExtensionContext.globalState`.
 * @param {Record<string, unknown>} [initial]
 * @param {(key: string) => boolean} [failOn] keys whose update rejects
 */
function fakeGlobalState(initial = {}, failOn = () => false) {
    const store = new Map(Object.entries(initial));
    return {
        store,
        get: (key) => store.get(key),
        update: async (key, value) => {
            // Simulates a storage failure for the selected keys.
            if (failOn(key)) {
                throw new Error(`write failed: ${key}`);
            }
            store.set(key, value);
        },
    };
}

/**
 * Build a full `deps` object with recording stubs; any field can be overridden.
 * @param {object} overrides
 */
function makeDeps(overrides = {}) {
    const calls = { info: [], warn: [], status: [], open: [], errors: [] };
    const deps = {
        globalState: fakeGlobalState(),
        showInformationMessage: async (message, ...items) => {
            calls.info.push({ message, items });
            return undefined;
        },
        showWarningMessage: async (message) => { calls.warn.push(message); },
        setStatusBarMessage: (message, ms) => { calls.status.push({ message, ms }); },
        openExternal: async (url) => { calls.open.push(url); return true; },
        isMemberInstalled: () => true,
        now: () => DAY1,
        sleep: async () => {},
        randomToken: () => 'token-a',
        logError: (message, error) => { calls.errors.push({ message, error }); },
        ...overrides,
    };
    return { deps, calls };
}

/** Deps whose toast answers with the given label. */
function answering(choice, overrides = {}) {
    const made = makeDeps(overrides);
    made.deps.showInformationMessage = async (message, ...items) => {
        made.calls.info.push({ message, items });
        return choice;
    };
    return made;
}

test('copy matches the spec exactly', () => {
    assert.equal(
        rp.PROMPT_MESSAGE,
        'Finding Saropa Suite helpful? A quick rating or review helps other developers find it, and it really motivates the people building it. Every one counts! If it could be more helpful, please raise an issue report. [View the store page](https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite) · [Report an issue](https://github.com/saropa/saropa-suite/issues)',
    );
    assert.deepEqual(Object.values(rp.LABELS), ['Rate on Marketplace', 'Rate on Open VSX', 'Not now', 'Don’t ask again']);
    assert.equal(rp.MARKETPLACE_REVIEW_URL, 'https://marketplace.visualstudio.com/items?itemName=saropa.saropa-suite&ssr=false#review-details');
    assert.equal(rp.OPEN_VSX_REVIEW_URL, 'https://open-vsx.org/extension/saropa/saropa-suite/reviews');
});

test('sanitizeState coerces bad stored values', () => {
    assert.deepEqual(rp.sanitizeState({ dismissed: 'yes', useCount: -3, deferred: NaN, lastUseDay: 5 }), {
        dismissed: false, useCount: 0, deferred: 0, lastUseDay: undefined, openToast: undefined,
    });
    assert.deepEqual(rp.sanitizeState({ dismissed: true, useCount: 2.7, deferred: 1, lastUseDay: '2026-11-30' }), {
        dismissed: true, useCount: 2, deferred: 1, lastUseDay: '2026-11-30', openToast: undefined,
    });
});

test('sanitizeState rejects unexpected types and shapes', () => {
    const state = rp.sanitizeState({
        dismissed: 1,
        useCount: '5',
        deferred: Infinity,
        lastUseDay: '2026-02-31',
        openToast: { token: 7, since: 'now' },
    });
    assert.deepEqual(state, { dismissed: false, useCount: 0, deferred: 0, lastUseDay: undefined, openToast: undefined });
    // Objects, arrays and malformed day strings.
    assert.equal(rp.sanitizeState({ lastUseDay: { y: 2026 } }).lastUseDay, undefined);
    assert.equal(rp.sanitizeState({ lastUseDay: '2026-1-5' }).lastUseDay, undefined);
    assert.equal(rp.sanitizeState({ openToast: ['t', 1] }).openToast, undefined);
    assert.equal(rp.sanitizeState({ useCount: [3] }).useCount, 0);
    // Huge counts are clamped so `+ 1` stays exact.
    assert.equal(rp.sanitizeState({ useCount: 1e300 }).useCount, rp.MAX_STORED_COUNT);
    assert.deepEqual(rp.sanitizeState({ openToast: { token: 't', since: 5 } }).openToast, { token: 't', since: 5 });
});

test('corrupted stored state still counts and prompts instead of throwing', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({
            [rp.KEYS.useCount]: 'lots',
            [rp.KEYS.deferred]: null,
            [rp.KEYS.lastUseDay]: 12345,
            [rp.KEYS.dismissed]: 'true',
            [rp.KEYS.openToast]: 'garbage',
        }),
    });
    assert.equal(await rp.maybePromptForRating(deps), 'counted');
    assert.equal(deps.globalState.store.get(rp.KEYS.useCount), 1);
    assert.equal(calls.errors.length, 0);
});

test('dayIndex parses valid keys and rejects impossible dates', () => {
    assert.equal(rp.dayIndex('2026-12-01') - rp.dayIndex('2026-11-30'), 1);
    assert.equal(rp.dayIndex('2026-02-31'), undefined);
    assert.equal(rp.dayIndex(undefined), undefined);
});

test('decideActivation: clock one day behind the last counted day skips', () => {
    const state = rp.sanitizeState({ useCount: 1, lastUseDay: '2026-12-01' });
    assert.equal(rp.decideActivation(state, '2026-11-30', true).reason, 'clock-behind-last-use');
});

test('decideActivation: a stored day far in the future is ignored, so counting resumes', () => {
    // Written once under a clock set years ahead; must not freeze counting until then.
    const state = rp.sanitizeState({ useCount: 1, lastUseDay: '2031-01-01' });
    assert.deepEqual(rp.decideActivation(state, '2026-11-30', true), { kind: 'prompt', useCount: 2, threshold: 2 });
});

test('decideActivation: clock far behind (stored day 2+ days ahead) counts', () => {
    const state = rp.sanitizeState({ useCount: 0, lastUseDay: '2026-12-02' });
    assert.equal(rp.decideActivation(state, '2026-11-30', true).kind, 'count');
});

test('localDayKey uses local date with zero padding', () => {
    assert.equal(rp.localDayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('decideActivation: first day counts, second day prompts', () => {
    const fresh = rp.sanitizeState({});
    assert.deepEqual(rp.decideActivation(fresh, '2026-11-30', true), { kind: 'count', useCount: 1, threshold: 2 });
    const oneDay = rp.sanitizeState({ useCount: 1, lastUseDay: '2026-11-30' });
    assert.deepEqual(rp.decideActivation(oneDay, '2026-12-01', true), { kind: 'prompt', useCount: 2, threshold: 2 });
});

test('decideActivation: same day, dismissed and no member all skip', () => {
    const counted = rp.sanitizeState({ useCount: 1, lastUseDay: '2026-11-30' });
    assert.equal(rp.decideActivation(counted, '2026-11-30', true).reason, 'already-counted-today');
    assert.equal(rp.decideActivation(rp.sanitizeState({ dismissed: true }), '2026-11-30', true).reason, 'dismissed');
    assert.equal(rp.decideActivation(rp.sanitizeState({}), '2026-11-30', false).reason, 'no-member-installed');
});

test('decideActivation: one deferral needs 10 more uses', () => {
    // Deferred once at use 2: uses 3..11 count silently, use 12 prompts.
    for (let use = 3; use <= 11; use++) {
        const state = rp.sanitizeState({ useCount: use - 1, deferred: 1, lastUseDay: 'x' });
        assert.equal(rp.decideActivation(state, 'y', true).kind, 'count', `use ${use}`);
    }
    const state = rp.sanitizeState({ useCount: 11, deferred: 1, lastUseDay: 'x' });
    assert.equal(rp.decideActivation(state, 'y', true).kind, 'prompt');
    assert.equal(rp.thresholdFor(2), 22);
});

test('resolveChoice maps every outcome', () => {
    assert.deepEqual(rp.resolveChoice(rp.LABELS.marketplace, 0),
        { updates: [[rp.KEYS.dismissed, true]], openUrl: rp.MARKETPLACE_REVIEW_URL, userClicked: true });
    assert.deepEqual(rp.resolveChoice(rp.LABELS.openVsx, 0),
        { updates: [[rp.KEYS.dismissed, true]], openUrl: rp.OPEN_VSX_REVIEW_URL, userClicked: true });
    assert.deepEqual(rp.resolveChoice(rp.LABELS.never, 0),
        { updates: [[rp.KEYS.dismissed, true]], statusMessage: rp.STATUS_NEVER, userClicked: true });
    assert.deepEqual(rp.resolveChoice(rp.LABELS.notNow, 2),
        { updates: [[rp.KEYS.deferred, 3]], statusMessage: rp.STATUS_SNOOZED, userClicked: true });
    assert.deepEqual(rp.resolveChoice(undefined, 0),
        { updates: [[rp.KEYS.deferred, 1]], userClicked: false });
});

test('first day only counts; no toast', async () => {
    const { deps, calls } = makeDeps();
    assert.equal(await rp.maybePromptForRating(deps), 'counted');
    assert.equal(calls.info.length, 0);
    assert.equal(deps.globalState.store.get(rp.KEYS.useCount), 1);
    assert.equal(deps.globalState.store.get(rp.KEYS.lastUseDay), '2026-11-30');
});

test('second window on the same day does not count or prompt', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
    });
    assert.equal(await rp.maybePromptForRating(deps), 'already-counted-today');
    assert.equal(calls.info.length, 0);
    assert.equal(deps.globalState.store.get(rp.KEYS.useCount), 1);
});

test('second day shows the toast with the spec message and buttons in order', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
    });
    assert.equal(await rp.maybePromptForRating(deps), 'choice:closed');
    assert.equal(calls.info.length, 1);
    assert.equal(calls.info[0].message, rp.PROMPT_MESSAGE);
    assert.deepEqual(calls.info[0].items, Object.values(rp.LABELS));
    // Closing the toast defers silently.
    assert.equal(deps.globalState.store.get(rp.KEYS.deferred), 1);
    assert.equal(calls.status.length, 0);
    assert.equal(calls.warn.length, 0);
});

test('Rate on Marketplace stores dismissed and opens the review page', async () => {
    const { deps, calls } = answering(rp.LABELS.marketplace, {
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
    });
    await rp.maybePromptForRating(deps);
    assert.equal(deps.globalState.store.get(rp.KEYS.dismissed), true);
    assert.deepEqual(calls.open, [rp.MARKETPLACE_REVIEW_URL]);
    assert.equal(calls.warn.length, 0);
});

test('Rate on Open VSX stores dismissed and opens the Open VSX page', async () => {
    const { deps, calls } = answering(rp.LABELS.openVsx, {
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
    });
    await rp.maybePromptForRating(deps);
    assert.equal(deps.globalState.store.get(rp.KEYS.dismissed), true);
    assert.deepEqual(calls.open, [rp.OPEN_VSX_REVIEW_URL]);
});

test('Don’t ask again stores dismissed and confirms in the status bar; later days skip', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    const { deps, calls } = answering(rp.LABELS.never, { globalState: gs, now: () => DAY2 });
    await rp.maybePromptForRating(deps);
    assert.equal(gs.store.get(rp.KEYS.dismissed), true);
    assert.deepEqual(calls.status, [{ message: rp.STATUS_NEVER, ms: rp.STATUS_TIMEOUT_MS }]);
    assert.equal(calls.open.length, 0);
    // Next day: returns before counting.
    const next = makeDeps({ globalState: gs, now: () => new Date(2026, 11, 2) });
    assert.equal(await rp.maybePromptForRating(next.deps), 'dismissed');
    assert.equal(gs.store.get(rp.KEYS.useCount), 2);
});

test('Not now defers and confirms in the status bar', async () => {
    const { deps, calls } = answering(rp.LABELS.notNow, {
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
    });
    await rp.maybePromptForRating(deps);
    assert.equal(deps.globalState.store.get(rp.KEYS.deferred), 1);
    assert.deepEqual(calls.status, [{ message: rp.STATUS_SNOOZED, ms: rp.STATUS_TIMEOUT_MS }]);
});

test('openExternal returning false or throwing shows a warning with the link', async () => {
    for (const openExternal of [async () => false, async () => { throw new Error('no browser'); }]) {
        const { deps, calls } = answering(rp.LABELS.marketplace, {
            globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
            now: () => DAY2,
            openExternal,
        });
        await rp.maybePromptForRating(deps);
        assert.deepEqual(calls.warn, [rp.openFailedMessage(rp.MARKETPLACE_REVIEW_URL)]);
        // The dismissal is still stored: the user chose to rate.
        assert.equal(deps.globalState.store.get(rp.KEYS.dismissed), true);
    }
});

test('a failed dismissal write after a click warns the user', async () => {
    const { deps, calls } = answering(rp.LABELS.never, {
        globalState: fakeGlobalState(
            { [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' },
            (key) => key === rp.KEYS.dismissed,
        ),
        now: () => DAY2,
    });
    await rp.maybePromptForRating(deps);
    assert.deepEqual(calls.warn, [rp.WARNING_SAVE_FAILED]);
    // The status confirmation still appears; the warning explains the caveat.
    assert.equal(calls.status.length, 1);
});

test('a failed deferral write after closing the toast is logged, not announced', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState(
            { [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' },
            (key) => key === rp.KEYS.deferred,
        ),
        now: () => DAY2,
    });
    await rp.maybePromptForRating(deps);
    assert.equal(calls.warn.length, 0);
    assert.equal(calls.errors.length, 1);
});

test('a failed count write skips the toast and does not reject', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }, () => true),
        now: () => DAY2,
    });
    assert.equal(await rp.maybePromptForRating(deps), 'count-write-failed');
    assert.equal(calls.info.length, 0);
});

test('a throwing VS Code API resolves to "error" instead of rejecting', async () => {
    const { deps } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
        showInformationMessage: () => { throw new Error('boom'); },
    });
    assert.equal(await rp.maybePromptForRating(deps), 'error');
});

test('a second call while the toast is open is ignored, and the guard is released after', async () => {
    let answer;
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
    });
    deps.showInformationMessage = (message, ...items) => {
        calls.info.push({ message, items });
        return new Promise((resolve) => { answer = resolve; });
    };
    const first = rp.maybePromptForRating(deps);
    assert.equal(await rp.maybePromptForRating(deps), 'in-flight');
    // Let the first call reach the toast, then answer it.
    await new Promise((resolve) => setImmediate(resolve));
    answer(rp.LABELS.notNow);
    await first;
    assert.equal(calls.info.length, 1);
    // Guard released: a later call runs normally (today already counted, so it skips).
    assert.equal(await rp.maybePromptForRating(deps), 'already-counted-today');
});

test('two windows counting the same day: only the last claim prompts', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    const { deps, calls } = makeDeps({
        globalState: gs,
        now: () => DAY2,
        // Simulates window B writing its claim while window A waits.
        sleep: async () => { gs.store.set(rp.KEYS.claim, 'token-b'); },
    });
    assert.equal(await rp.maybePromptForRating(deps), 'claimed-by-other-window');
    assert.equal(calls.info.length, 0);
});

test('dismissal from another window during the wait suppresses the toast', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    const { deps, calls } = makeDeps({
        globalState: gs,
        now: () => DAY2,
        sleep: async () => { gs.store.set(rp.KEYS.dismissed, true); },
    });
    assert.equal(await rp.maybePromptForRating(deps), 'dismissed');
    assert.equal(calls.info.length, 0);
});

test('deactivation during the wait suppresses the toast', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
        isCancelled: () => true,
    });
    assert.equal(await rp.maybePromptForRating(deps), 'cancelled');
    assert.equal(calls.info.length, 0);
});

test('a toast left open in another window blocks a new toast, but the day still counts', async () => {
    const openSince = DAY2.getTime() - 24 * 60 * 60 * 1000;
    const gs = fakeGlobalState({
        [rp.KEYS.useCount]: 2,
        [rp.KEYS.lastUseDay]: '2026-11-30',
        [rp.KEYS.openToast]: { token: 'other-window', since: openSince },
    });
    const { deps, calls } = makeDeps({ globalState: gs, now: () => DAY2 });
    assert.equal(await rp.maybePromptForRating(deps), 'open-in-other-window');
    assert.equal(calls.info.length, 0);
    assert.equal(gs.store.get(rp.KEYS.useCount), 3);
    // The other window's marker is left intact.
    assert.equal(gs.store.get(rp.KEYS.openToast).token, 'other-window');
});

test('an expired open-toast marker (stale, or far in the future) does not block the toast', async () => {
    for (const since of [DAY2.getTime() - rp.OPEN_TOAST_TTL_MS - 1, DAY2.getTime() + rp.OPEN_TOAST_TTL_MS + 1]) {
        const gs = fakeGlobalState({
            [rp.KEYS.useCount]: 1,
            [rp.KEYS.lastUseDay]: '2026-11-30',
            [rp.KEYS.openToast]: { token: 'crashed-window', since },
        });
        const { deps, calls } = makeDeps({ globalState: gs, now: () => DAY2 });
        assert.equal(await rp.maybePromptForRating(deps), 'choice:closed');
        assert.equal(calls.info.length, 1);
    }
});

test('a marker a few hours in the future (clock set back) still blocks the toast', () => {
    const now = DAY2.getTime();
    assert.equal(rp.isOpenToastActive({ token: 't', since: now + 3 * 60 * 60 * 1000 }, now), true);
    assert.equal(rp.isOpenToastActive(undefined, now), false);
});

test('the open-toast marker is written while the toast is open and cleared after the answer', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    let markerWhileOpen;
    const { deps } = makeDeps({ globalState: gs, now: () => DAY2 });
    deps.showInformationMessage = async () => {
        markerWhileOpen = gs.store.get(rp.KEYS.openToast);
        return rp.LABELS.notNow;
    };
    await rp.maybePromptForRating(deps);
    assert.deepEqual(markerWhileOpen, { token: 'token-a', since: DAY2.getTime() });
    assert.equal(gs.store.get(rp.KEYS.openToast), undefined);
});

test('the open-toast marker is cleared even when the toast throws', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    const { deps } = makeDeps({
        globalState: gs,
        now: () => DAY2,
        showInformationMessage: async () => { throw new Error('boom'); },
    });
    assert.equal(await rp.maybePromptForRating(deps), 'error');
    assert.equal(gs.store.get(rp.KEYS.openToast), undefined);
});

test('a failed marker write still shows the toast', async () => {
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState(
            { [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' },
            (key) => key === rp.KEYS.openToast,
        ),
        now: () => DAY2,
    });
    assert.equal(await rp.maybePromptForRating(deps), 'choice:closed');
    assert.equal(calls.info.length, 1);
    assert.equal(calls.errors.length, 1);
});

test('Not now builds on a deferral another window stored while the toast was open', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    const { deps } = makeDeps({ globalState: gs, now: () => DAY2 });
    deps.showInformationMessage = async () => {
        // Another window deferred while this toast waited.
        gs.store.set(rp.KEYS.deferred, 1);
        return rp.LABELS.notNow;
    };
    await rp.maybePromptForRating(deps);
    assert.equal(gs.store.get(rp.KEYS.deferred), 2);
});

test('releaseOpenToast clears only this window\'s own marker', async () => {
    const gs = fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' });
    let release;
    const { deps } = makeDeps({ globalState: gs, now: () => DAY2 });
    deps.showInformationMessage = () => new Promise((resolve) => { release = resolve; });
    const pending = rp.maybePromptForRating(deps);
    // Let the call reach the open toast.
    for (let i = 0; i < 10 && !release; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
    // Deactivation while the toast is open removes the marker.
    rp.releaseOpenToast(gs);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(gs.store.get(rp.KEYS.openToast), undefined);
    release(undefined);
    await pending;

    // Another window's marker is never touched.
    const other = fakeGlobalState({ [rp.KEYS.openToast]: { token: 'other', since: 1 } });
    rp.releaseOpenToast(other);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(other.store.get(rp.KEYS.openToast), { token: 'other', since: 1 });
});

test('releaseOpenToast never throws when storage fails', async () => {
    const throwing = { get: () => { throw new Error('gone'); }, update: async () => {} };
    const errors = [];
    rp.releaseOpenToast(throwing, (message) => errors.push(message));
    assert.equal(errors.length, 1);
});

test('createCancellation: cancel clears the pending timer and releases the wait', async () => {
    const timers = new Map();
    let nextId = 1;
    const cleared = [];
    const c = rp.createCancellation(
        (fn) => { const id = nextId++; timers.set(id, fn); return id; },
        (id) => { cleared.push(id); timers.delete(id); },
    );
    const wait = c.sleep(rp.SETTLE_DELAY_MS);
    assert.equal(c.isCancelled(), false);
    c.cancel();
    await wait;
    assert.equal(c.isCancelled(), true);
    assert.deepEqual(cleared, [1]);
    assert.equal(timers.size, 0);
    // After cancel, no new timer is started.
    await c.sleep(rp.SETTLE_DELAY_MS);
    assert.equal(nextId, 2);
});

test('createCancellation: an uncancelled sleep resolves when its timer fires', async () => {
    const c = rp.createCancellation();
    await c.sleep(1);
    assert.equal(c.isCancelled(), false);
});

test('cancel during the settle delay suppresses the toast (real cancellation)', async () => {
    const c = rp.createCancellation();
    const { deps, calls } = makeDeps({
        globalState: fakeGlobalState({ [rp.KEYS.useCount]: 1, [rp.KEYS.lastUseDay]: '2026-11-30' }),
        now: () => DAY2,
        sleep: c.sleep,
        isCancelled: c.isCancelled,
    });
    const pending = rp.maybePromptForRating(deps);
    await new Promise((resolve) => setImmediate(resolve));
    c.cancel();
    assert.equal(await pending, 'cancelled');
    assert.equal(calls.info.length, 0);
});

test('no member installed: nothing counted', async () => {
    const { deps } = makeDeps({ isMemberInstalled: () => false });
    assert.equal(await rp.maybePromptForRating(deps), 'no-member-installed');
    assert.equal(deps.globalState.store.size, 0);
});
