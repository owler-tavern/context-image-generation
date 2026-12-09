import { MAX_SAVED_MODELS_PER_PROVIDER } from './model-manager.js';
import { isSafeMapKey, ownValue } from './safe-map.js';

export const CATALOG_FRESH_MS = 24 * 60 * 60 * 1000;
const MAX_SAVED_CATALOG_BYTES = 2 * 1024 * 1024;
const INITIAL_RETRY_MS = 5 * 60 * 1000;
const MAX_RETRY_MS = 60 * 60 * 1000;

function normalizeCounter(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function catalogRefreshRevision(routeRevision, credentialRevision) {
    return JSON.stringify([routeRevision, normalizeCounter(credentialRevision)]);
}

export function bumpCatalogAuthRevision(settings, connectionId) {
    if (!isSafeMapKey(connectionId)) throw new TypeError('Invalid catalog connection ID.');
    const revisions = ownValue(settings, 'catalog_auth_revisions');
    const current = normalizeCounter(ownValue(revisions, connectionId));
    const next = current === Number.MAX_SAFE_INTEGER ? 0 : current + 1;
    settings.catalog_auth_revisions = { ...revisions, [connectionId]: next };
    return next;
}

export function assertCatalogAdmission(current, next) {
    if (current === next) return;
    const encodedBytes = (records) => new TextEncoder().encode(JSON.stringify(records)).byteLength;
    const nextBytes = encodedBytes(next);
    if ((next.length > MAX_SAVED_MODELS_PER_PROVIDER && next.length > current.length)
        || (nextBytes > MAX_SAVED_CATALOG_BYTES && nextBytes > encodedBytes(current))) {
        throw Object.assign(new Error('Saved model catalog limit reached.'), { code: 'MODEL_CATALOG_CAPACITY' });
    }
}

function validTime(value, now) {
    return Number.isSafeInteger(value) && value >= 0 && value <= now;
}

function retryDelay(failures, manualOnly) {
    return manualOnly ? CATALOG_FRESH_MS : Math.min(MAX_RETRY_MS, INITIAL_RETRY_MS * 2 ** (failures - 1));
}

function refreshFailure(error) {
    return { models: [], warning: error?.code === 'MODEL_CATALOG_CAPACITY'
        ? { code: 'MODEL_CATALOG_CAPACITY', userMessage: 'Saved model limit reached. Remove models before refreshing.' }
        : { code: 'DISCOVERY_FAILED', userMessage: 'Model discovery failed. Your saved models were kept.' } };
}

/**
 * Commit synchronously admits the merged records, then stores metadata.
 * Failure commits update metadata only. Host persistence is caller-owned.
 */
export function createCatalogRefreshController({ now = Date.now } = {}) {
    const active = new Map();

    function cancel(connectionId) {
        const pending = active.get(connectionId);
        if (!pending) return false;
        active.delete(connectionId);
        pending.controller.abort();
        return true;
    }

    function refresh({ connectionId, revision, state, force = false, discover, commit, isCurrent = () => true }) {
        if (!isSafeMapKey(connectionId) || typeof revision !== 'string' || !revision
            || typeof discover !== 'function' || typeof commit !== 'function') {
            throw new TypeError('A catalog connection, revision, reader and commit callback are required.');
        }
        const pending = active.get(connectionId);
        if (pending?.revision === revision) return pending.promise;
        if (pending) cancel(connectionId);
        const startedAt = now();
        const matches = state?.revision === revision;
        const lastSuccessAt = matches && validTime(state.lastSuccessAt, startedAt) ? state.lastSuccessAt : null;
        const failures = matches ? Math.min(8, normalizeCounter(state.failures)) : 0;
        const lastFailureAt = failures && validTime(state.lastFailureAt, startedAt) ? state.lastFailureAt : null;
        if (!force && lastFailureAt !== null && startedAt - lastFailureAt < retryDelay(failures, state.manualOnly === true)) {
            return Promise.resolve({ status: state.manualOnly === true ? 'manual-only' : 'backoff' });
        }
        if (!force && lastSuccessAt !== null && startedAt - lastSuccessAt < CATALOG_FRESH_MS && lastFailureAt === null) {
            return Promise.resolve({ status: 'fresh' });
        }

        const controller = new AbortController();
        const stillCurrent = () => !controller.signal.aborted && active.get(connectionId)?.controller === controller && isCurrent();
        const promise = (async () => {
            await Promise.resolve();
            if (!stillCurrent()) return { status: 'stale' };
            let result;
            try {
                result = await discover(controller.signal);
                if (!stillCurrent() || result?.stale) return { status: 'stale' };
                if (!result || !Array.isArray(result.models) || (!result.warning && result.models.length === 0)) result = refreshFailure();
                if (!result.warning) {
                    const saved = { revision, lastSuccessAt: now(), failures: 0 };
                    commit({ result, state: saved });
                    return { status: 'refreshed', result, state: saved };
                }
            } catch (error) {
                if (!stillCurrent() || error?.name === 'AbortError') return { status: 'stale' };
                result = refreshFailure(error);
            }
            const manualOnly = result.warning.code === 'DISCOVERY_MANUAL_ONLY';
            const failed = {
                revision,
                ...(lastSuccessAt !== null ? { lastSuccessAt } : {}),
                lastFailureAt: now(),
                failures: Math.min(8, failures + 1),
                ...(manualOnly ? { manualOnly } : {}),
            };
            commit({ result, state: failed });
            return { status: manualOnly ? 'manual-only' : 'failed', result, state: failed };
        })().finally(() => {
            if (active.get(connectionId)?.controller === controller) active.delete(connectionId);
        });
        active.set(connectionId, { revision, controller, promise });
        return promise;
    }

    return { refresh, cancel };
}
