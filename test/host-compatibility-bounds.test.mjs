import test from 'node:test';
import assert from 'node:assert/strict';
import { readHostImageModelCompatibility } from '../lib/providers/host-compatibility.js';

const input = { modelId: 'old-model', transportId: 'host-chat-image' };
const script = "{oldValue: 'old-model', newValue: 'new-model'}";

test('reads bounded normal host scripts without following redirects', async () => {
    let options;
    const result = await readHostImageModelCompatibility({ ...input, fetchImpl: async (_, init) => { options = init; return new Response(script); } });
    assert.equal(result.state, 'advisory');
    assert.equal(result.alternativeModelId, 'new-model');
    assert.equal(options.redirect, 'error');
});

test('oversized and invalid UTF-8 scripts return unavailable without exposing content', async () => {
    let cancelled = false;
    const oversized = new Response(new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(4 * 1024 * 1024 + 1)); }, cancel() { cancelled = true; } }));
    for (const response of [oversized, new Response(new Uint8Array([0xff]))]) {
        const result = await readHostImageModelCompatibility({ ...input, fetchImpl: async () => response });
        assert.deepEqual(result, { state: 'unknown', reason: 'Host frontend assets are unavailable.' });
    }
    assert.equal(cancelled, true);
});

test('redirected and opaque redirects remain unavailable', async () => {
    for (const response of [{ ok: true, redirected: true }, { ok: false, type: 'opaqueredirect' }]) {
        assert.equal((await readHostImageModelCompatibility({ ...input, fetchImpl: async () => response })).state, 'unknown');
    }
});

test('caller abort interrupts a stalled script stream', async () => {
    const controller = new AbortController();
    let started;
    const streamStarted = new Promise(resolve => { started = resolve; });
    const response = new Response(new ReadableStream({ pull() { started(); return new Promise(() => {}); } }));
    const pending = readHostImageModelCompatibility({ ...input, signal: controller.signal, fetchImpl: async () => response });
    await streamStarted;
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
});
