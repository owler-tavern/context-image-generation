import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenePersistenceRetries } from '../lib/scene-generation/persistence-retries.js';

function clock() {
    let time = 0, id = 0;
    const tasks = new Map();
    return {
        now: () => time,
        setTimer(fn, ms) { const key = ++id; tasks.set(key, { fn, due: time + ms }); return key; },
        clearTimer(key) { tasks.delete(key); },
        async advance(ms) {
            const end = time + ms;
            while (true) {
                const next = [...tasks.entries()].sort((a, b) => a[1].due - b[1].due)[0];
                if (!next || next[1].due > end) break;
                time = next[1].due; tasks.delete(next[0]); next[1].fn();
                await Promise.resolve(); await Promise.resolve();
            }
            time = end;
            await Promise.resolve(); await Promise.resolve();
        },
        get size() { return tasks.size; },
    };
}

test('retries are bounded, coalesced, and exhaustion is reported once until reset', async () => {
    const c = clock(), calls = [], exhausted = [];
    const retry = createScenePersistenceRetries({ ...c, attempt: async (key) => { calls.push([key, c.now()]); return { status: 'indeterminate' }; }, onExhausted: (key) => exhausted.push(key) });
    retry.schedule('chat'); retry.schedule('chat');
    await c.advance(100000);
    assert.deepEqual(calls.map((call) => call[1]), [1500, 4500, 10500, 22500, 46500]);
    assert.deepEqual(exhausted, ['chat']);
    assert.equal(retry.schedule('chat'), false);
    await c.advance(100000);
    assert.equal(calls.length, 5);
    retry.reset('chat'); await c.advance(1500);
    assert.equal(calls.length, 6);
});

test('unsettled writes block all attempts; cancelled work cannot reschedule', async () => {
    const c = clock(), calls = [];
    let resolve;
    const retry = createScenePersistenceRetries({ ...c, attempt: (key) => { calls.push(key); return new Promise((done) => { resolve = done; }); } });
    retry.schedule('old'); await c.advance(1500);
    retry.schedule('new'); retry.cancel('old');
    await c.advance(100000);
    assert.deepEqual(calls, ['old']); assert.equal(c.size, 0);
    resolve({ status: 'indeterminate' }); await Promise.resolve(); await Promise.resolve();
    await c.advance(0);
    assert.deepEqual(calls, ['old', 'new']);
    retry.dispose(); resolve({ status: 'indeterminate' }); await Promise.resolve(); await Promise.resolve();
    assert.equal(c.size, 0);
});

test('success, stale results, and missing work stop retries; exceptions retry', async () => {
    const c = clock(); let count = 0;
    const retry = createScenePersistenceRetries({ ...c, attempt: async () => { count++; if (count === 1) throw new Error('save failed'); return { status: 'confirmed' }; } });
    retry.schedule('chat'); await c.advance(100000);
    assert.equal(count, 2); assert.equal(c.size, 0);
    for (const status of ['stale', 'nothing-to-do']) {
        const r = createScenePersistenceRetries({ ...c, attempt: async () => ({ status }) });
        r.schedule(status); await c.advance(100000); assert.equal(c.size, 0);
    }
});

test('reset while an old attempt is in flight does not let its result change the new budget', async () => {
    const c = clock(); let resolve, calls = 0;
    const retry = createScenePersistenceRetries({ ...c, attempt: () => { calls++; return new Promise((done) => { resolve = done; }); } });
    retry.schedule('chat'); await c.advance(1500); retry.reset('chat');
    resolve({ status: 'confirmed' }); await Promise.resolve(); await Promise.resolve();
    await c.advance(1500); assert.equal(calls, 2);
    retry.dispose(); resolve({ status: 'indeterminate' });
});

test('cancelAll retains budgets and requires an explicit reset before retrying', async () => {
    const c = clock(), notices = [];
    const retry = createScenePersistenceRetries({ ...c, delays: [1, 1], attempt: async () => ({ status: 'indeterminate', error: new Error('secret') }), onExhausted: (...args) => notices.push(args) });
    retry.schedule('chat'); await c.advance(1);
    retry.cancelAll(); assert.equal(retry.schedule('chat'), false);
    await c.advance(100); assert.deepEqual(notices, []);
    retry.reset('chat'); await c.advance(2);
    assert.deepEqual(notices, [['chat', { status: 'indeterminate' }]]);
});

test('a throwing exhaustion observer does not log or block other pending work', async () => {
    const c = clock(), calls = [];
    const originalError = console.error;
    let logs = 0;
    console.error = () => { logs++; };
    try {
        const retry = createScenePersistenceRetries({ ...c, delays: [1], attempt: async (key) => { calls.push(key); return { status: key === 'first' ? 'indeterminate' : 'confirmed' }; }, onExhausted: () => { throw new Error('private details'); } });
        retry.schedule('first'); retry.schedule('second');
        await c.advance(2);
        assert.deepEqual(calls, ['first', 'second']);
        assert.equal(logs, 0);
        assert.equal(c.size, 0);
    } finally { console.error = originalError; }
});

test('capacity preserves cancelled and exhausted budgets without evicting for new keys', async () => {
    const c = clock(); let count = 0;
    const retry = createScenePersistenceRetries({ ...c, maxEntries: 2, delays: [1], attempt: async () => { count++; return { status: 'indeterminate' }; } });
    retry.schedule('cancelled'); retry.cancel('cancelled'); retry.schedule('exhausted');
    await c.advance(1);
    assert.equal(retry.schedule('new'), false);
    assert.equal(retry.reset('new'), true);
    retry.cancel('new');
    assert.equal(retry.schedule('cancelled'), false);
    assert.equal(retry.schedule('exhausted'), false);
    assert.equal(retry.reset('exhausted'), true);
    await c.advance(1);
    assert.equal(count, 2);
    assert.throws(() => createScenePersistenceRetries({ attempt() {}, maxEntries: Infinity }), TypeError);
});


test('manual retry reclaims only an inactive tombstone and reports capacity once', async () => {
    const c = clock(); let notices = 0;
    const retry = createScenePersistenceRetries({ ...c, maxEntries: 2, delays: [10], attempt: async () => ({ status: 'indeterminate' }), onCapacity: () => { notices++; throw new Error('private'); } });
    retry.schedule('a'); retry.schedule('b');
    assert.equal(retry.schedule('c'), false);
    assert.equal(retry.reset('c'), false);
    assert.equal(notices, 1);
    retry.cancel('a');
    assert.equal(retry.schedule('c'), false);
    assert.equal(retry.reset('c'), true);
    assert.equal(retry.schedule('d'), false);
    assert.equal(notices, 2);
    await c.advance(10);
    assert.equal(retry.reset('d'), true);
});
