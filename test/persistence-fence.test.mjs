import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersistenceFence } from '../lib/scene-generation/persistence-fence.js';

test('a second whole-state write waits through write acknowledgement and readback', async () => {
    const enqueue = createPersistenceFence();
    let release, began;
    const ready = new Promise(resolve => { began = resolve; });
    const readback = new Promise(resolve => { release = resolve; });
    const calls = [];
    const first = enqueue(async () => { calls.push('write'); began(); await readback; calls.push('readback'); });
    await ready;
    const second = enqueue(async () => { calls.push('second write'); });
    await Promise.resolve();
    assert.deepEqual(calls, ['write']);
    release();
    await Promise.all([first, second]);
    assert.deepEqual(calls, ['write', 'readback', 'second write']);
});

test('a failed write permits the next explicit persistence attempt', async () => {
    const enqueue = createPersistenceFence();
    const first = enqueue(async () => { throw new Error('write failed'); });
    const second = enqueue(async () => 'saved');
    await assert.rejects(first, /write failed/);
    assert.equal(await second, 'saved');
});
