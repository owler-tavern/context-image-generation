import { PNG_BASE64 } from './fixtures/raster-images.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadImageData } from '../lib/providers/safe-image-download.js';

function response(body, headers = { 'content-type': 'image/png' }, status = 200) {
    const bytes = new Uint8Array(body);
    let consumed = false;
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers(headers),
        body: { getReader() { return { async read() { if (consumed) return { done: true }; consumed = true; return { done: false, value: bytes }; }, releaseLock() {} }; } },
        arrayBuffer: async () => body,
        text: async () => String(body),
    };
}

test('safe image download accepts HTTPS images and forwards AbortSignal', async () => {
    let signal;
    const result = await downloadImageData('https://images.example/a.png', {
        signal: (signal = new AbortController().signal),
        fetchImpl: async (_url, options) => { assert.equal(typeof options.signal?.aborted, 'boolean'); assert.equal(options.credentials, 'omit'); assert.equal(options.referrerPolicy, 'no-referrer'); return response(Buffer.from(PNG_BASE64, 'base64')); },
    });
    assert.equal(result.mimeType, 'image/png');
    assert.equal(result.bytes, Buffer.from(PNG_BASE64, 'base64').length);
});

test('safe image download checks abort before decoding a data URL', async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(downloadImageData('data:image/png;base64,aGVsbG8=', { signal: controller.signal }), (error) => error.name === 'AbortError');
});

test('safe image downloader does not independently accept data URLs', async () => {
    await assert.rejects(downloadImageData('data:image/png;base64,aGVsbG8='), /Invalid returned image URL/i);
});

test('safe image download rejects non-HTTPS URLs, non-images, and oversized responses', async () => {
    await assert.rejects(downloadImageData('http://images.example/a.png'), /Invalid returned image URL/);
    await assert.rejects(downloadImageData('https://images.example/a.txt', { fetchImpl: async () => response(new ArrayBuffer(1), { 'content-type': 'text/plain' }) }), /image content/);
    await assert.rejects(downloadImageData('https://images.example/a.png', { maxBytes: 2, fetchImpl: async () => response(new Uint8Array([1, 2, 3]).buffer) }), /size limit/);
});

test('safe image download follows only bounded HTTPS redirects', async () => {
    let calls = 0;
    await assert.rejects(downloadImageData('https://images.example/a.png', {
        maxRedirects: 1,
        fetchImpl: async () => { calls += 1; return { ok: false, status: 302, headers: new Headers({ location: 'https://images.example/b.png' }) }; },
    }), /redirect limit/);
    assert.equal(calls, 2);
});

test('safe image download has no automatic timeout and can cancel a stalled fetch', async () => {
    const originalSetTimeout = globalThis.setTimeout;
    const timers = [];
    const controller = new AbortController();
    globalThis.setTimeout = (...args) => { timers.push(args[1]); return originalSetTimeout(...args); };
    try {
        const pending = downloadImageData('https://images.example/slow.png', { signal: controller.signal, timeoutMs: 5, fetchImpl: () => new Promise(() => {}) });
        await Promise.resolve();
        assert.deepEqual(timers, []);
        controller.abort();
        await assert.rejects(pending, { name: 'AbortError' });
    } finally { globalThis.setTimeout = originalSetTimeout; }
});

test('safe image download enforces the byte cap while reading a streaming body', async () => {
    const chunks = [new Uint8Array([1, 2]), new Uint8Array([3, 4])];
    await assert.rejects(downloadImageData('https://images.example/stream.png', {
        maxBytes: 3,
        fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'image/png' }), body: { getReader() { return { async read() { return chunks.length ? { done: false, value: chunks.shift() } : { done: true }; }, releaseLock() {} }; } } }),
    }), /size limit/i);
});
