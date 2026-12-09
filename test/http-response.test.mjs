import test from 'node:test';
import assert from 'node:assert/strict';
import { readProviderResponseBytes } from '../lib/providers/http-response.js';

const bytes = text => new TextEncoder().encode(text);
function responseFrom(chunks, { cancel = () => {}, headers = {} } = {}) {
    return new Response(new ReadableStream({
        pull(controller) { if (chunks.length) controller.enqueue(chunks.shift()); else controller.close(); },
        cancel,
    }), { headers });
}

test('enforces the byte cap across chunks despite a misleading content length', async () => {
    let cancelled = false;
    const response = responseFrom([bytes('12'), bytes('345')], { headers: { 'content-length': '1' }, cancel() { cancelled = true; } });
    await assert.rejects(readProviderResponseBytes(response, 4), /size limit/);
    assert.equal(cancelled, true);
    assert.equal(new TextDecoder().decode(await readProviderResponseBytes(responseFrom([bytes('12'), bytes('34')]), 4)), '1234');
});

test('abort interrupts a pending read and requests cancellation without waiting for it', async () => {
    const controller = new AbortController();
    let cancelled = false;
    const pendingResponse = new Response(new ReadableStream({ pull() {}, cancel() { cancelled = true; return new Promise(() => {}); } }));
    const pending = readProviderResponseBytes(pendingResponse, 20, controller.signal);
    await Promise.resolve();
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.equal(cancelled, true);
});

test('preserves the original stream error even when cancellation fails', async () => {
    const original = new Error('stream failure');
    const response = { body: { getReader: () => ({ read: () => Promise.reject(original), cancel: () => Promise.reject(new Error('cancel failure')), releaseLock() {} }) } };
    await assert.rejects(readProviderResponseBytes(response, 10), error => error === original);
});

test('rejects invalid limits, missing streams, and malformed chunks', async () => {
    await assert.rejects(readProviderResponseBytes(new Response('a'), NaN), /size limit/);
    await assert.rejects(readProviderResponseBytes({}, 2), /stream is required/);
    const response = { body: { getReader: () => ({ read: async () => ({ value: 'abc', done: false }), cancel() {}, releaseLock() {} }) } };
    await assert.rejects(readProviderResponseBytes(response, 10), /invalid provider response stream chunk/i);
});

test('copies small and aliased chunks and skips empty views', async () => {
    const backing = new Uint8Array(1024 * 1024);
    const view = backing.subarray(500, 501);
    let index = 0;
    const response = { body: { getReader: () => ({
        async read() {
            if (index === 3000) return { done: true };
            index++;
            if (index % 3 === 0) return { done: false, value: backing.subarray(0, 0) };
            view[0] = index % 251;
            return { done: false, value: view };
        },
        releaseLock() {},
    }) } };
    const result = await readProviderResponseBytes(response, 2000);
    assert.equal(result.length, 2000);
    let offset = 0;
    for (let i = 1; i <= 3000; i++) if (i % 3) assert.equal(result[offset++], i % 251);
    assert.ok(result.buffer.byteLength <= 2000);
    assert.notEqual(result.buffer, backing.buffer);
});
