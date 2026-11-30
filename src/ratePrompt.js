'use strict';

/**
 * "Please rate" prompt for the Saropa Suite extension pack.
 *
 * Mirrors the shared Saropa rate-prompt spec (reference implementation:
 * saropa_lints `extension/src/ratePrompt.ts`; rules restated in Capture bug 129,
 * the Drift and Chats rate-prompt reports): first prompt on the 2nd successful
 * use, `Not now` / closing the toast defers by 10 more uses, either rate button or
 * `Don’t ask again` stops the prompt forever, one toast at a time.
 *
 * The pack has no feature of its own, so a "successful use" is adapted to: one
 * local calendar day on which VS Code started with the pack enabled and at least
 * one bundled member extension installed. Counting days (not activations) keeps a
 * user who opens many windows from being asked sooner, and lets every window share
 * one counter through `globalState`.
 *
 * The decision logic (`decideActivation`, `resolveChoice`, `sanitizeState`) is
 * pure and has no `vscode` import, so `node --test` can drive it. The glue
 * (`maybePromptForRating`) takes every VS Code API it uses through a `deps`
 * object, so tests can stub it.
 *
 * English only by owner decision: no l10n bundles, no `vscode.l10n.t`.
 */

/** Extension id segment shared by every store and repository URL below. */
const EXTENSION_ID = 'saropa.saropa-suite';

/** Marketplace listing page (not the review tab), linked from the toast text. */
const MARKETPLACE_LISTING_URL = `https://marketplace.visualstudio.com/items?itemName=${EXTENSION_ID}`;

/** Marketplace review tab, opened by the `Rate on Marketplace` button. */
const MARKETPLACE_REVIEW_URL = `${MARKETPLACE_LISTING_URL}&ssr=false#review-details`;

/** Open VSX review page, opened by the `Rate on Open VSX` button. */
const OPEN_VSX_REVIEW_URL = 'https://open-vsx.org/extension/saropa/saropa-suite/reviews';

/** This repository's issue tracker, linked from the toast text. */
const ISSUES_URL = 'https://github.com/saropa/saropa-suite/issues';

/**
 * Toast text, verbatim from the spec. VS Code notifications render Markdown links
 * (but no other Markdown), so the two inline links are clickable. Clicking them
 * does not resolve the toast and cannot be detected, so they change no state.
 */
const PROMPT_MESSAGE =
    'Finding Saropa Suite helpful? A quick rating or review helps other developers find it, ' +
    'and it really motivates the people building it. Every one counts! ' +
    'If it could be more helpful, please raise an issue report. ' +
    `[View the store page](${MARKETPLACE_LISTING_URL}) · [Report an issue](${ISSUES_URL})`;

/** Button labels, in display order. The apostrophe in `Don’t` is U+2019 by spec. */
const LABELS = Object.freeze({
    marketplace: 'Rate on Marketplace',
    openVsx: 'Rate on Open VSX',
    notNow: 'Not now',
    never: 'Don’t ask again',
});

/** Status-bar confirmation after `Not now`, so the click has a visible outcome. */
const STATUS_SNOOZED = 'Saropa Suite: the rating reminder will return later.';

/** Status-bar confirmation after `Don’t ask again`, so the click has a visible outcome. */
const STATUS_NEVER = 'Saropa Suite: the rating reminder is turned off.';

/** How long the status-bar confirmations stay visible. */
const STATUS_TIMEOUT_MS = 5000;

/** Shown when a state write fails after a button click, since the choice may be lost. */
const WARNING_SAVE_FAILED =
    'Saropa Suite could not save this choice, so the rating reminder may appear again.';

/**
 * Shown when no review page opened for a rate button (OS failure, or the user
 * cancelled VS Code's "open external website" confirmation). The review URL is
 * included as a link so the user still has a way to reach the page.
 * @param {string} url review page that failed to open
 * @returns {string}
 */
function openFailedMessage(url) {
    return `Saropa Suite: the review page was not opened. [Open the review page](${url})`;
}

/** globalState keys, scoped under `saropaSuite.rate.` like the members' `<prefix>.rate.*`. */
const KEYS = Object.freeze({
    dismissed: 'saropaSuite.rate.dismissed',
    useCount: 'saropaSuite.rate.useCount',
    deferred: 'saropaSuite.rate.deferred',
    /** Local day (YYYY-MM-DD) last counted, so a day counts once across all windows. */
    lastUseDay: 'saropaSuite.rate.lastUseDay',
    /** Random token of the window that counted the latest day; see `maybePromptForRating`. */
    claim: 'saropaSuite.rate.claim',
});

/** Uses before the first prompt (shared spec rule 2). */
const INITIAL_USE_THRESHOLD = 2;

/** Extra uses required after each deferral (shared spec rule 5). */
const DEFERRED_USE_INCREMENT = 10;

/**
 * Wait between counting a day and showing the toast. It keeps the toast out of
 * the startup burst of notifications, and gives a `globalState` write made by a
 * second window starting at the same moment time to propagate before the claim
 * check, so only one window prompts.
 */
const SETTLE_DELAY_MS = 10000;

/**
 * Coerce a stored value to a non-negative integer. Stored state can be missing,
 * from an older build, or hand-edited, and a NaN count would never reach the
 * threshold, so anything unusable reads as 0.
 * @param {unknown} value
 * @returns {number}
 */
function toCount(value) {
    // Only finite, non-negative numbers are meaningful counts.
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        return 0;
    }
    return Math.floor(value);
}

/**
 * Normalize raw stored values into a typed state object.
 * @param {{dismissed?: unknown, useCount?: unknown, deferred?: unknown, lastUseDay?: unknown}} raw
 * @returns {{dismissed: boolean, useCount: number, deferred: number, lastUseDay: string | undefined}}
 */
function sanitizeState(raw) {
    return {
        // Only an explicit `true` stops the prompt; any other value keeps it eligible.
        dismissed: raw.dismissed === true,
        useCount: toCount(raw.useCount),
        deferred: toCount(raw.deferred),
        // A non-string day can never equal today, so it is treated as "not counted yet".
        lastUseDay: typeof raw.lastUseDay === 'string' ? raw.lastUseDay : undefined,
    };
}

/**
 * Local calendar day as `YYYY-MM-DD`. Local time (not UTC) so "a day of use"
 * matches the user's own day boundary.
 * @param {Date} date
 * @returns {string}
 */
function localDayKey(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Number of uses at which the prompt shows, given how often it was deferred.
 * @param {number} deferred
 * @returns {number}
 */
function thresholdFor(deferred) {
    return INITIAL_USE_THRESHOLD + deferred * DEFERRED_USE_INCREMENT;
}

/**
 * Pure decision for one activation.
 *
 * - `skip`: nothing to write (dismissed, already counted today, or no member installed).
 * - `count`: record today as a use; below threshold, so no toast.
 * - `prompt`: record today as a use and show the toast.
 *
 * @param {ReturnType<typeof sanitizeState>} state
 * @param {string} today result of `localDayKey`
 * @param {boolean} memberInstalled at least one bundled member extension is installed
 * @returns {{kind: 'skip', reason: string} | {kind: 'count' | 'prompt', useCount: number, threshold: number}}
 */
function decideActivation(state, today, memberInstalled) {
    // Spec rule 6: once dismissed, return before counting or showing.
    if (state.dismissed) {
        return { kind: 'skip', reason: 'dismissed' };
    }
    // A pack with none of its members installed is delivering nothing, so the day
    // is not a successful use of the suite.
    if (!memberInstalled) {
        return { kind: 'skip', reason: 'no-member-installed' };
    }
    // One use per local day across every window; also caps the prompt at one per day.
    if (state.lastUseDay === today) {
        return { kind: 'skip', reason: 'already-counted-today' };
    }
    const useCount = state.useCount + 1;
    const threshold = thresholdFor(state.deferred);
    return { kind: useCount >= threshold ? 'prompt' : 'count', useCount, threshold };
}

/**
 * Pure mapping from the clicked button (or `undefined` when the toast was closed)
 * to the state to store and the visible follow-up.
 * @param {string | undefined} choice label returned by `showInformationMessage`
 * @param {number} deferred current deferral count
 * @returns {{updates: Array<[string, unknown]>, openUrl?: string, statusMessage?: string, userClicked: boolean}}
 */
function resolveChoice(choice, deferred) {
    // Spec rule 3: either rate button stops the prompt forever and opens its page.
    if (choice === LABELS.marketplace) {
        return { updates: [[KEYS.dismissed, true]], openUrl: MARKETPLACE_REVIEW_URL, userClicked: true };
    }
    if (choice === LABELS.openVsx) {
        return { updates: [[KEYS.dismissed, true]], openUrl: OPEN_VSX_REVIEW_URL, userClicked: true };
    }
    // Spec rule 4: explicit opt-out.
    if (choice === LABELS.never) {
        return { updates: [[KEYS.dismissed, true]], statusMessage: STATUS_NEVER, userClicked: true };
    }
    // Spec rule 5: `Not now` defers by one step and confirms in the status bar.
    if (choice === LABELS.notNow) {
        return { updates: [[KEYS.deferred, deferred + 1]], statusMessage: STATUS_SNOOZED, userClicked: true };
    }
    // Spec rule 5: toast closed without a choice also defers, silently, because
    // the user did not click anything that needs confirming.
    return { updates: [[KEYS.deferred, deferred + 1]], userClicked: false };
}

/**
 * True while this window is counting or has a toast open (spec rule 8). Each
 * window has its own extension host, so cross-window duplicates are handled by
 * the per-day counter and the claim token instead.
 */
let promptInFlight = false;

/**
 * Count today's use and, at the threshold, show the toast. Fire-and-forget:
 * never throws and never rejects, so activation is never affected (spec rule 9).
 *
 * @param {object} deps every VS Code API used, injected for tests
 * @param {{get(key: string): unknown, update(key: string, value: unknown): Thenable<void>}} deps.globalState
 * @param {(message: string, ...items: string[]) => Thenable<string | undefined>} deps.showInformationMessage
 * @param {(message: string) => Thenable<unknown>} deps.showWarningMessage
 * @param {(message: string, timeoutMs: number) => unknown} deps.setStatusBarMessage
 * @param {(url: string) => Thenable<boolean>} deps.openExternal
 * @param {() => boolean} deps.isMemberInstalled
 * @param {() => Date} [deps.now]
 * @param {(ms: number) => Promise<void>} [deps.sleep]
 * @param {() => string} [deps.randomToken]
 * @param {() => boolean} [deps.isCancelled] true once the extension is deactivating
 * @param {(message: string, error?: unknown) => void} [deps.logError]
 * @returns {Promise<string>} short outcome code, for tests and diagnostics
 */
async function maybePromptForRating(deps) {
    const logError = deps.logError || ((message, error) => console.error(`[saropa-suite] ${message}`, error));
    // Spec rule 8: never stack a second toast in this window.
    if (promptInFlight) {
        return 'in-flight';
    }
    // Set before the first await so two calls cannot both pass the check.
    promptInFlight = true;
    try {
        return await countAndPrompt(deps, logError);
    } catch (error) {
        // Spec rule 9: a failure here must never surface as an activation error.
        logError('rate prompt failed', error);
        return 'error';
    } finally {
        // Released even on failure, or one error would silence the prompt until reload.
        promptInFlight = false;
    }
}

/**
 * Body of `maybePromptForRating`; call only through it, for the in-flight guard.
 * @param {Parameters<typeof maybePromptForRating>[0]} deps
 * @param {(message: string, error?: unknown) => void} logError
 * @returns {Promise<string>}
 */
async function countAndPrompt(deps, logError) {
    const now = deps.now || (() => new Date());
    const sleep = deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    const randomToken = deps.randomToken || (() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const isCancelled = deps.isCancelled || (() => false);
    const gs = deps.globalState;

    // Computed once so the decision and the stored day cannot straddle midnight.
    const today = localDayKey(now());
    const state = readState(gs);
    const decision = decideActivation(state, today, deps.isMemberInstalled());
    // Nothing to record: dismissed, no member installed, or today already counted.
    if (decision.kind === 'skip') {
        return decision.reason;
    }

    // Record the use before deciding to show, so another window starting later
    // today sees the day as counted. The claim token marks which window wrote last.
    const token = randomToken();
    try {
        await gs.update(KEYS.useCount, decision.useCount);
        await gs.update(KEYS.lastUseDay, today);
        await gs.update(KEYS.claim, token);
    } catch (error) {
        // Without a stored count the threshold cannot be trusted; skip the toast
        // rather than risk asking on every startup.
        logError('could not record the day of use', error);
        return 'count-write-failed';
    }
    if (decision.kind === 'count') {
        return 'counted';
    }

    await sleep(SETTLE_DELAY_MS);
    // The window may have been closed or the extension disabled during the wait.
    if (isCancelled()) {
        return 'cancelled';
    }
    // Two windows starting together can both count the same day. Both write a
    // claim; after the wait only the window whose token survived (the last
    // writer) shows the toast. Dismissal from another window is re-checked too.
    const after = readState(gs);
    if (gs.get(KEYS.claim) !== token) {
        return 'claimed-by-other-window';
    }
    if (after.dismissed) {
        return 'dismissed';
    }

    const choice = await deps.showInformationMessage(
        PROMPT_MESSAGE,
        LABELS.marketplace,
        LABELS.openVsx,
        LABELS.notNow,
        LABELS.never,
    );
    await applyChoice(deps, logError, resolveChoice(choice, after.deferred));
    return `choice:${choice === undefined ? 'closed' : choice}`;
}

/**
 * Store the outcome of the toast and show its visible follow-up. Each failure is
 * handled locally so one failing step does not skip the others.
 * @param {Parameters<typeof maybePromptForRating>[0]} deps
 * @param {(message: string, error?: unknown) => void} logError
 * @param {ReturnType<typeof resolveChoice>} result
 * @returns {Promise<void>}
 */
async function applyChoice(deps, logError, result) {
    let saveFailed = false;
    for (const [key, value] of result.updates) {
        try {
            await deps.globalState.update(key, value);
        } catch (error) {
            logError(`could not store ${key}`, error);
            saveFailed = true;
        }
    }

    // A rate button: open the review page; on failure, offer the link instead.
    if (result.openUrl) {
        let opened = false;
        try {
            opened = await deps.openExternal(result.openUrl);
        } catch (error) {
            logError('openExternal failed', error);
        }
        // `openExternal` resolves false when the OS refused or the user cancelled
        // the "open external website" confirmation; either way no page opened.
        if (!opened) {
            safeWarn(deps, logError, openFailedMessage(result.openUrl));
        }
    }

    // `Not now` / `Don’t ask again`: closing the toast alone would look like nothing happened.
    if (result.statusMessage) {
        try {
            deps.setStatusBarMessage(result.statusMessage, STATUS_TIMEOUT_MS);
        } catch (error) {
            logError('setStatusBarMessage failed', error);
        }
    }

    // Only a deliberate click needs to hear that its choice may be lost; a closed
    // toast is logged but not announced.
    if (saveFailed && result.userClicked) {
        safeWarn(deps, logError, WARNING_SAVE_FAILED);
    }
}

/**
 * Show a warning toast without letting its promise reject unhandled.
 * @param {Parameters<typeof maybePromptForRating>[0]} deps
 * @param {(message: string, error?: unknown) => void} logError
 * @param {string} message
 */
function safeWarn(deps, logError, message) {
    try {
        Promise.resolve(deps.showWarningMessage(message)).catch((error) => logError('showWarningMessage failed', error));
    } catch (error) {
        logError('showWarningMessage failed', error);
    }
}

/**
 * Read and sanitize the stored state.
 * @param {{get(key: string): unknown}} gs
 */
function readState(gs) {
    return sanitizeState({
        dismissed: gs.get(KEYS.dismissed),
        useCount: gs.get(KEYS.useCount),
        deferred: gs.get(KEYS.deferred),
        lastUseDay: gs.get(KEYS.lastUseDay),
    });
}

module.exports = {
    DEFERRED_USE_INCREMENT,
    INITIAL_USE_THRESHOLD,
    ISSUES_URL,
    KEYS,
    LABELS,
    MARKETPLACE_LISTING_URL,
    MARKETPLACE_REVIEW_URL,
    OPEN_VSX_REVIEW_URL,
    PROMPT_MESSAGE,
    SETTLE_DELAY_MS,
    STATUS_NEVER,
    STATUS_SNOOZED,
    STATUS_TIMEOUT_MS,
    WARNING_SAVE_FAILED,
    decideActivation,
    localDayKey,
    maybePromptForRating,
    openFailedMessage,
    resolveChoice,
    sanitizeState,
    thresholdFor,
};
