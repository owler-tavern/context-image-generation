const SAVE_ERROR_MESSAGE = 'The image could not be saved. It is available for recovery.';

function pendingSaveError() {
    return Object.assign(new Error(SAVE_ERROR_MESSAGE), { code: 'PENDING_IMAGE_SAVE' });
}

// Observers are advisory; they cannot alter the outcome of a paid image save.
function notify(observer, ...args) {
    if (typeof observer !== 'function') return;
    try {
        const result = observer(...args);
        if (result && typeof result.then === 'function') Promise.resolve(result).catch(() => {});
    } catch { /* An observer must not affect persistence or ownership. */ }
}

export function createSaveRecoveryController({ store, saveWaitMs = 15000, onIndeterminate, onFailure, onSaved, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    if (!store || !Number.isFinite(saveWaitMs) || saveWaitMs < 0 || typeof setTimer !== 'function' || typeof clearTimer !== 'function') {
        throw new TypeError('Invalid save recovery configuration.');
    }

    function start(id, perform, { markIndeterminate, earlyResult } = {}) {
        if (typeof perform !== 'function') throw new TypeError('Invalid save operation.');
        const entry = store.list().find(item => item.id === id);
        if (!entry) throw new Error('Unknown pending artifact.');
        if (entry.state === 'saving' || entry.state === 'save-indeterminate') return Promise.resolve({ status: 'busy' });
        if (entry.state !== 'ready' && entry.state !== 'failed') throw new Error('Pending artifact is not ready to save.');

        // This synchronous transition prevents a reentrant retry from starting a second write.
        store.setState(id, 'saving');
        let settled = false;
        let indeterminate = false;
        const timer = setTimer(() => {
            if (settled || indeterminate || !store.list().some(entry => entry.id === id)) return;
            indeterminate = true;
            store.setState(id, 'save-indeterminate');
            notify(markIndeterminate, earlyResult);
            notify(onIndeterminate, id);
        }, saveWaitMs);

        return Promise.resolve().then(perform).then(result => {
            settled = true;
            clearTimer(timer);
            store.release(id);
            notify(onSaved, id, result);
            return result;
        }, () => {
            settled = true;
            clearTimer(timer);
            if (store.list().some(entry => entry.id === id)) store.setState(id, 'failed');
            const error = pendingSaveError();
            notify(onFailure, id, pendingSaveError());
            throw error;
        });
    }

    return {
        deliver(id, perform, options) { return start(id, perform, options); },
        retry(id, perform) { return start(id, perform); },
    };
}
