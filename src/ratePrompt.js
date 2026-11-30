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
 * Across windows: a day counts once (`lastUseDay`), two windows counting the
 * same day resolve to one toast (`claim`), and a toast left open in one window
 * blocks a new one in windows started on later days (`openToast`, with a TTL
 * because a closing window cannot always clear it).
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
    /**
     * `{ token, since }` while some window has the toast open, so a window started
     * on a later day does not stack a second toast while the first one still sits
     * unanswered (toasts can wait in the notification center for days).
     */
    openToast: 'saropaSuite.rate.openToast',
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
 * How long an open-toast marker written by another window blocks a new toast.
 * The marker cannot always be cleared (a window can close or crash with the
 * toast unanswered), so it must expire. A week errs toward one toast too few
 * rather than two at once; the spec already treats an unanswered toast as a
 * 10-day deferral, so the extra wait is within what the user agreed to.
 */
const OPEN_TOAST_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Largest count kept from storage. Counts only ever grow by one per day, so a
 * bigger value is corruption; capping keeps `+ 1` and the threshold arithmetic
 * exact instead of silently stalling at float precision limits.
 */
const MAX_STORED_COUNT = 1000000;

/** Shape of a stored day key; anything else is treated as corrupted. */
const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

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
    // Clamped so a corrupted huge value cannot break integer arithmetic.
    return Math.min(Math.floor(value), MAX_STORED_COUNT);
}

/**
 * Days since the epoch for a `YYYY-MM-DD` key, or undefined when the key is
 * malformed or names an impossible date (e.g. `2026-02-31`). Computed in UTC
 * only to get a stable day index; the key itself is already a local day.
 * @param {unknown} key
 * @returns {number | undefined}
 */
function dayIndex(key) {
    // Non-strings and other formats come from corruption or hand edits.
    if (typeof key !== 'string') {
        return undefined;
    }
    const match = DAY_KEY_PATTERN.exec(key);
    if (!match) {
        return undefined;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const ms = Date.UTC(year, month - 1, day);
    const check = new Date(ms);
    // `Date.UTC` rolls overflow into the next month, so a round trip rejects impossible dates.
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
        return undefined;
    }
    return Math.round(ms / 86400000);
}

/**
 * Normalize the stored open-toast marker, dropping anything malformed so a
 * corrupted value cannot block the prompt.
 * @param {unknown} value
 * @returns {{token: string, since: number} | undefined}
 */
function sanitizeOpenToast(value) {
    // Only a plain object with a string token and a finite timestamp is a real marker.
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return undefined;
    }
    const { token, since } = /** @type {{token?: unknown, since?: unknown}} */ (value);
    if (typeof token !== 'string' || typeof since !== 'number' || !Number.isFinite(since)) {
        return undefined;
    }
    return { token, since };
}

/**
 * Normalize raw stored values into a typed state object.
 * @param {{dismissed?: unknown, useCount?: unknown, deferred?: unknown, lastUseDay?: unknown, openToast?: unknown}} raw
 * @returns {{dismissed: boolean, useCount: number, deferred: number, lastUseDay: string | undefined, openToast: {token: string, since: number} | undefined}}
 */
function sanitizeState(raw) {
    return {
        // Only an explicit `true` stops the prompt; any other value keeps it eligible.
        dismissed: raw.dismissed === true,
        useCount: toCount(raw.useCount),
        deferred: toCount(raw.deferred),
        // A malformed day can never be compared with today, so it reads as "not counted yet".
        lastUseDay: dayIndex(raw.lastUseDay) === undefined ? undefined : /** @type {string} */ (raw.lastUseDay),
        openToast: sanitizeOpenToast(raw.openToast),
    };
}

/**
 * True when another window's toast is still open per the stored marker.
 * The age is taken as an absolute value: a clock set back a few hours keeps the
 * marker valid (no duplicate toast), while a marker far in the past or the
 * future (stale, or written under a badly wrong clock) expires instead of
 * blocking the prompt forever.
 * @param {{token: string, since: number} | undefined} marker
 * @param {number} nowMs
 * @returns {boolean}
 */
function isOpenToastActive(marker, nowMs) {
    // No marker: no toast is known to be open anywhere.
    if (!marker) {
        return false;
    }
    return Math.abs(nowMs - marker.since) < OPEN_TOAST_TTL_MS;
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
 * - `skip`: nothing to write (dismissed, already counted today, clock just
 *   behind the last counted day, or no member installed).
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
    // Clock moved back by one day (westward timezone change, DST edge, manual
    // correction): that day was in effect already counted, so counting it again
    // would ask sooner than the spec allows. A gap of two or more days back means
    // the stored day itself is wrong (written under a clock set into the future),
    // so it is ignored; otherwise counting would freeze until that future date.
    const todayIndex = dayIndex(today);
    const lastIndex = dayIndex(state.lastUseDay);
    if (todayIndex !== undefined && lastIndex !== undefined && lastIndex - todayIndex === 1) {
        return { kind: 'skip', reason: 'clock-behind-last-use' };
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
 * the per-day counter, the claim token and the open-toast marker instead.
 */
let promptInFlight = false;

/**
 * Token of the open-toast marker this window wrote, while its toast is open.
 * Lets `releaseOpenToast` clear only this window's own marker on deactivate.
 * @type {string | undefined}
 */
let ownOpenToastToken;

/**
 * Cancellable sleep for the settle delay. Deactivation cancels it, which clears
 * the pending timer (no timer outlives the extension) and resolves the wait at
 * once so the caller can see `isCancelled()` and stop.
 * @param {(fn: () => void, ms: number) => unknown} [setTimer]
 * @param {(handle: unknown) => void} [clearTimer]
 * @returns {{sleep(ms: number): Promise<void>, cancel(): void, isCancelled(): boolean}}
 */
function createCancellation(setTimer = setTimeout, clearTimer = clearTimeout) {
    let cancelled = false;
    /** Pending timers and the resolver each one would call. */
    const pending = new Map();
    return {
        sleep(ms) {
            return new Promise((resolve) => {
                // Already cancelled: no timer is started at all.
                if (cancelled) {
                    resolve();
                    return;
                }
                const handle = setTimer(() => {
                    pending.delete(handle);
                    resolve();
                }, ms);
                pending.set(handle, resolve);
            });
        },
        cancel() {
            cancelled = true;
            // Clear every timer and release its waiter so nothing is left hanging.
            for (const [handle, resolve] of pending) {
                clearTimer(handle);
                resolve();
            }
            pending.clear();
        },
        isCancelled: () => cancelled,
    };
}

/**
 * Best-effort removal of this window's open-toast marker, for deactivation with
 * the toast still unanswered. The write may not finish while the window closes;
 * the marker's TTL is the backstop. Never throws or rejects.
 * @param {{get(key: string): unknown, update(key: string, value: unknown): Thenable<void>}} gs
 * @param {(message: string, error?: unknown) => void} [logError]
 */
function releaseOpenToast(gs, logError = defaultLogError) {
    try {
        const marker = sanitizeOpenToast(gs.get(KEYS.openToast));
        // Only this window's own marker is cleared; another window's toast stays protected.
        if (ownOpenToastToken === undefined || !marker || marker.token !== ownOpenToastToken) {
            return;
        }
        ownOpenToastToken = undefined;
        Promise.resolve(gs.update(KEYS.openToast, undefined))
            .catch((error) => logError('could not clear the open-toast marker', error));
    } catch (error) {
        logError('could not clear the open-toast marker', error);
    }
}

/**
 * Default error sink: the extension host log, prefixed so the source is clear.
 * @param {string} message
 * @param {unknown} [error]
 */
function defaultLogError(message, error) {
    console.error(`[saropa-suite] ${message}`, error);
}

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
    const logError = deps.logError || defaultLogError;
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
    // A toast from an earlier day may still be open, unanswered, in another
    // window. The day stays counted; only a second, stacked toast is avoided.
    const nowMs = now().getTime();
    if (isOpenToastActive(after.openToast, nowMs)) {
        return 'open-in-other-window';
    }

    // Mark the toast open before showing it, so windows started while it waits
    // for an answer do not show their own.
    try {
        await gs.update(KEYS.openToast, { token, since: nowMs });
        ownOpenToastToken = token;
    } catch (error) {
        // The marker only prevents stacking; a failed write must not cost the toast.
        logError('could not mark the toast open', error);
    }

    let choice;
    try {
        choice = await deps.showInformationMessage(
            PROMPT_MESSAGE,
            LABELS.marketplace,
            LABELS.openVsx,
            LABELS.notNow,
            LABELS.never,
        );
    } finally {
        // Cleared whether the toast was answered or threw, so a failed toast does
        // not block other windows for the whole TTL.
        await clearOwnOpenToast(gs, logError, token);
    }
    // Re-read at answer time: the toast can stay open for days, and another
    // window may have deferred meanwhile; building on the stale value would lose
    // that deferral.
    await applyChoice(deps, logError, resolveChoice(choice, readState(gs).deferred));
    return `choice:${choice === undefined ? 'closed' : choice}`;
}

/**
 * Remove the open-toast marker if it is still the one this call wrote. Another
 * window may have replaced it after this marker expired, and that one must stay.
 * @param {{get(key: string): unknown, update(key: string, value: unknown): Thenable<void>}} gs
 * @param {(message: string, error?: unknown) => void} logError
 * @param {string} token
 * @returns {Promise<void>}
 */
async function clearOwnOpenToast(gs, logError, token) {
    // This window no longer has a toast open, whatever happens to the write.
    if (ownOpenToastToken === token) {
        ownOpenToastToken = undefined;
    }
    try {
        const marker = sanitizeOpenToast(gs.get(KEYS.openToast));
        // Only this call's own marker is removed.
        if (marker && marker.token === token) {
            await gs.update(KEYS.openToast, undefined);
        }
    } catch (error) {
        // Left behind, the marker expires after its TTL; nothing else depends on it.
        logError('could not clear the open-toast marker', error);
    }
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
        openToast: gs.get(KEYS.openToast),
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
    MAX_STORED_COUNT,
    OPEN_TOAST_TTL_MS,
    OPEN_VSX_REVIEW_URL,
    PROMPT_MESSAGE,
    SETTLE_DELAY_MS,
    STATUS_NEVER,
    STATUS_SNOOZED,
    STATUS_TIMEOUT_MS,
    WARNING_SAVE_FAILED,
    createCancellation,
    dayIndex,
    decideActivation,
    isOpenToastActive,
    localDayKey,
    maybePromptForRating,
    openFailedMessage,
    releaseOpenToast,
    resolveChoice,
    sanitizeState,
    thresholdFor,
};
