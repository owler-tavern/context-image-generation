import test from 'node:test';
import assert from 'node:assert/strict';
import { persistAcceptedSceneState } from '../lib/scene-generation/scene-persistence.js';

function deferred() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

for (const phase of ['savePending', 'readPending', 'saveChat', 'readback']) {
    for (const reject of [false, true]) {
        test(`chat change during ${phase} ${reject ? 'failure' : 'completion'} causes no later operations`, async () => {
            const gate = deferred();
            const reached = deferred();
            let current = true;
            const afterChange = [];
            const oldPending = { target: { chatId: 'old' }, state: { sceneFacts: { location: 'library' } } };
            let storedPending;
            const call = (name, value) => {
                if (!current) afterChange.push(name);
                if (name === 'savePending') storedPending = value;
                if (name === phase) { reached.resolve(); return gate.promise; }
                if (name === 'removePending') storedPending = undefined;
                if (name === 'readPending' || name === 'readback') return { status: 'confirmed' };
                if (name === 'saveChat') return { saved: true };
                if (name === 'getState') return { sceneFacts: { location: 'station' } };
            };
            const result = persistAcceptedSceneState({
                pending: oldPending, isCurrent: () => current,
                getState: () => call('getState'), setState: v => call('setState', v),
                savePending: p => call('savePending', p), readPending: p => call('readPending', p),
                saveChat: () => call('saveChat'), readback: () => call('readback'),
                removePending: () => call('removePending'), scheduleRetry: () => call('scheduleRetry'),
            });
            await reached.promise;
            current = false;
            if (reject) gate.reject(new Error('failed after chat change'));
            else gate.resolve(phase === 'saveChat' ? { saved: true } : { status: 'confirmed' });
            assert.deepEqual(await result, { status: 'stale', reason: 'chat-changed' });
            assert.deepEqual(afterChange, []);
            assert.deepEqual(storedPending, oldPending);
        });
    }
}
