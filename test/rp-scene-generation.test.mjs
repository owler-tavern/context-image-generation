import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneStatePending, sceneStatePendingKey, persistAcceptedSceneState } from '../lib/scene-generation/scene-persistence.js';

test('scene state pending entries are chat-scoped and clone inputs', () => {
    const state = { schema: 1, sceneFacts: { location: 'library' } };
    const entry = createSceneStatePending({ chatId: 'chat-a', epoch: 2, state, target: { messageId: 4 } });
    state.sceneFacts.location = 'mutated';
    assert.equal(sceneStatePendingKey(entry), 'chat-a');
    assert.equal(entry.state.sceneFacts.location, 'library');
    assert.equal(entry.target.messageId, 4);
});

test('accepted scene state is read back before pending state is cleared', async () => {
    const calls = [];
    const pending = createSceneStatePending({ chatId: 'chat-a', epoch: 1, state: { sceneFacts: { location: 'library' } } });
    let current = { sceneFacts: { location: 'station' } };
    const result = await persistAcceptedSceneState({
        pending,
        isCurrent: () => true,
        getState: () => current,
        setState: (value) => { current = value; calls.push('set'); },
        savePending: async () => calls.push('pending'),
        saveChat: async () => { calls.push('chat'); return { saved: true }; },
        readback: async () => { calls.push('readback'); return { status: 'confirmed' }; },
        removePending: async () => calls.push('remove'),
    });

    assert.equal(result.status, 'confirmed');
    assert.deepEqual(calls, ['pending', 'set', 'chat', 'readback', 'remove']);
    assert.deepEqual(current, { sceneFacts: { location: 'library' } });
});
