import { JPEG_BASE64, PNG_BASE64 } from './fixtures/raster-images.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeGenerationArtifact } from '../lib/providers/artifact-decoder.js';
import { downloadImageData } from '../lib/providers/safe-image-download.js';

const png = Buffer.from(PNG_BASE64, 'base64');
const image = () => new Response(png, { headers: { 'content-type': 'image/png' } });

test('returned private URLs are rejected before any fetch and without leaking signed URLs', async () => {
    for (const url of ['https://127.0.0.1/a?key=private', 'https://[::ffff:127.0.0.1]/a', 'https://user:secret@cdn.example.com/a', 'https://localhost../a', 'https://cdn.example.com/' + 'x'.repeat(16384)]) {
        let calls = 0;
        await assert.rejects(downloadImageData(url, { fetchImpl: async () => { calls++; return image(); } }), error => {
            assert.doesNotMatch(error.message, /key=|secret|127\.0/);
            return error instanceof TypeError;
        });
        assert.equal(calls, 0);
    }
});

test('each visible redirect is validated before another fetch and its body is discarded', async () => {
    let calls = 0, cancelled = false;
    await assert.rejects(downloadImageData('https://cdn.example.com/image', {
        fetchImpl: async (_url, options) => {
            calls++;
            assert.equal(options.credentials, 'omit');
            assert.equal(options.referrerPolicy, 'no-referrer');
            assert.equal(options.redirect, 'manual');
            return new Response(new ReadableStream({ cancel() { cancelled = true; } }), { status: 302, headers: { location: 'https://169.254.169.254/private' } });
        },
    }), /Invalid returned image URL/);
    assert.equal(calls, 1);
    assert.equal(cancelled, true);
});

test('relative public redirects retain the same no-credentials policy', async () => {
    const calls = [];
    const result = await downloadImageData('https://cdn.example.com/a/image', {
        fetchImpl: async (url, options) => {
            calls.push({ url, options });
            return calls.length === 1 ? new Response(null, { status: 302, headers: { location: '../result.png?sig=fixture' } }) : image();
        },
    });
    assert.equal(calls[1].url, 'https://cdn.example.com/result.png?sig=fixture');
    assert.ok(calls.every(call => call.options.credentials === 'omit' && call.options.referrerPolicy === 'no-referrer'));
    assert.equal(result.mimeType, 'image/png');
});

test('hidden or already-followed redirects fail closed', async () => {
    for (const response of [{ type: 'opaqueredirect', status: 0 }, { redirected: true, ok: true }]) {
        let calls = 0;
        await assert.rejects(downloadImageData('https://cdn.example.com/a', { fetchImpl: async () => { calls++; return response; } }), /redirect destination/);
        assert.equal(calls, 1);
    }
});

test('download MIME is canonical and supported signatures are checked before returning bytes', async () => {
    const jpeg = new Response(Buffer.from(JPEG_BASE64, 'base64'), { headers: { 'content-type': 'image/jpg' } });
    assert.equal((await downloadImageData('https://cdn.example.com/a', { fetchImpl: async () => jpeg })).mimeType, 'image/jpeg');
    for (const [body, mime] of [[png, 'image/svg+xml'], [Uint8Array.from([1, 2, 3]), 'image/png']]) {
        await assert.rejects(downloadImageData('https://cdn.example.com/a', { fetchImpl: async () => new Response(body, { headers: { 'content-type': mime } }) }), /MIME|magic/i);
    }
});

test('explicit Cancel interrupts a stalled body and does not wait for its cancellation promise', async () => {
    let cancelled = false, started;
    const ready = new Promise(resolve => { started = resolve; });
    const controller = new AbortController();
    const result = downloadImageData('https://cdn.example.com/a', {
        signal: controller.signal,
        fetchImpl: async () => new Response(new ReadableStream({ pull() { started(); }, cancel() { cancelled = true; return new Promise(() => {}); } }), { headers: { 'content-type': 'image/png' } }),
    });
    await ready;
    controller.abort();
    await assert.rejects(result, { name: 'AbortError' });
    assert.equal(cancelled, true);
});

test('a response arriving after Cancel is discarded rather than left unread', async () => {
    let resolveFetch, cancelled = false;
    const controller = new AbortController();
    const pending = downloadImageData('https://cdn.example.com/a', { signal: controller.signal, fetchImpl: () => new Promise(resolve => { resolveFetch = resolve; }) });
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    resolveFetch(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(cancelled, true);
});

test('oversized declared responses are cancelled without waiting for a stuck cancel', async () => {
    let cancelled = false;
    await assert.rejects(downloadImageData('https://cdn.example.com/a', {
        maxBytes: 8,
        fetchImpl: async () => new Response(new ReadableStream({ cancel() { cancelled = true; return new Promise(() => {}); } }), { headers: { 'content-type': 'image/png', 'content-length': '9' } }),
    }), /size limit/);
    assert.equal(cancelled, true);
});

test('artifact boundary clamps downloader bytes and cannot override its active signal or fetch', async () => {
    const active = new AbortController();
    let cancelled = false, calls = 0;
    await assert.rejects(decodeGenerationArtifact('https://cdn.example.com/a', {
        signal: active.signal, maxBytes: 8,
        downloadLimits: { maxBytes: 1024, signal: new AbortController().signal, fetchImpl: () => { throw new Error('wrong fetch'); } },
        fetchImpl: async (_url, options) => {
            calls++;
            assert.equal(options.signal, active.signal);
            return new Response(new ReadableStream({ cancel() { cancelled = true; } }), { headers: { 'content-type': 'image/png', 'content-length': '9' } });
        },
    }), /size limit/);
    assert.equal(calls, 1);
    assert.equal(cancelled, true);
    await assert.rejects(decodeGenerationArtifact('https://cdn.example.com/a', {
        maxBytes: 32, downloadLimits: { maxBytes: 4 }, fetchImpl: async () => image(),
    }), /size limit/);
});


test('download detects raster bytes with missing, generic, or mismatched supported MIME', async () => {
    const jpeg = Buffer.from(JPEG_BASE64, 'base64');
    for (const headers of [{}, { 'content-type': 'application/octet-stream' }, { 'content-type': 'image/png' }]) {
        const result = await downloadImageData('https://cdn.example.com/a', {
            fetchImpl: async () => new Response(jpeg, { headers }),
        });
        assert.equal(result.mimeType, 'image/jpeg');
    }
    for (const headers of [{}, { 'content-type': 'application/octet-stream' }, { 'content-type': 'image/png' }]) {
        await assert.rejects(downloadImageData('https://cdn.example.com/a', {
            fetchImpl: async () => new Response(new TextEncoder().encode('<svg></svg>'), { headers }),
        }), /mime|magic/i);
    }
});
