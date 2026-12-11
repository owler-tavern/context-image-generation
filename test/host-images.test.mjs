import { JPEG_BASE64, PNG_BASE64, WEBP_BASE64 } from './fixtures/raster-images.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readHostImage, validateHostImageUrl, decodeInlineHostImage } from '../lib/scene-generation/host-images.js';
import { ARTIFACT_LIMITS } from '../lib/providers/artifact-decoder.js';

const baseUrl = 'https://host.test/chat';
const png = Buffer.from(PNG_BASE64, 'base64');
const jpeg = Buffer.from(JPEG_BASE64, 'base64');
const webp = Buffer.from(WEBP_BASE64, 'base64');
const opts = { kind: 'gallery', baseUrl };
const fetchResponse = (bytes, headers = {}) => async () => new Response(bytes, { headers });

test('known host paths and encoded spaces are accepted', () => {
    for (const [kind, path] of [['gallery','/user/images/cig/a%20b.png'], ['avatar','/characters/A%20B.png'], ['avatar','/User%20Avatars/me.png'], ['avatar','/thumbnail?type=avatar&file=A%20B.png']]) {
        assert.equal(validateHostImageUrl(path, { kind, baseUrl }).origin, 'https://host.test');
    }
});

test('untrusted destinations are rejected before fetching', async () => {
    let calls = 0;
    const fetchImpl = () => { calls++; throw new Error('unexpected fetch'); };
    for (const path of ['/api/secrets.png', '/user/images/x.png?', '/user/images/x.png#', '/unknown/a.png', '//evil.test/user/images/a.png', 'https://evil.test/user/images/a.png', 'https://user@host.test/user/images/a.png', '/user/images/%252e%252e/api/x.png', '/user/images/a%252fb.png', '/user/images/a.png?x=1', '/user/images/a.png#x']) {
        await assert.rejects(readHostImage(path, { ...opts, fetchImpl }));
    }
    assert.equal(calls, 0);
    for (const path of ['/thumbnail?type=avatar&file=..%252fsecret', '/thumbnail?type=avatar&file=x.png&extra=1']) assert.throws(() => validateHostImageUrl(path, { kind:'avatar', baseUrl }));
});

test('raster bytes and canonical types are preserved', async () => {
    for (const [bytes, mime] of [[png,'image/png'], [jpeg,'image/jpeg'], [webp,'image/webp']]) {
        const result = await readHostImage('/user/images/a.png', { ...opts, fetchImpl: fetchResponse(bytes) });
        assert.equal(result.mimeType, mime);
        assert.deepEqual(Buffer.from(result.imageData, 'base64'), Buffer.from(bytes));
        assert.deepEqual(await decodeInlineHostImage({ imageData: result.imageData }), result);
    }
});

test('redirects, unsupported MIME, oversized and invalid bytes are rejected', async () => {
    for (const response of [new Response(null, { status: 302, headers: { location:'/user/images/a.png' } }), new Response(png, { headers: { 'content-type':'image/svg+xml' } }), new Response(png, { headers: { 'content-length': String(ARTIFACT_LIMITS.maxBytes + 1) } }), new Response('<html>')]) {
        await assert.rejects(readHostImage('/user/images/a.png', { ...opts, fetchImpl: async () => response }));
    }
    await assert.rejects(decodeInlineHostImage({ imageData: Buffer.from('<svg/>').toString('base64'), mimeType:'image/svg+xml' }));
});

test('abort interrupts an unresolved fetch', async () => {
    const controller = new AbortController();
    const result = readHostImage('/user/images/a.png', { ...opts, signal: controller.signal, fetchImpl: () => new Promise(() => {}) });
    controller.abort();
    await assert.rejects(result, { name:'AbortError' });
});

test('stream size is bounded even without a content-length header', async () => {
    const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(ARTIFACT_LIMITS.maxBytes + 1)); controller.close(); } });
    await assert.rejects(readHostImage('/user/images/a.png', { ...opts, fetchImpl: async () => new Response(body) }), RangeError);
});

test('hidden and already-followed redirects are rejected', async () => {
    for (const extra of [{ type: 'opaqueredirect' }, { type: 'opaque' }, { redirected: true }]) {
        const response = { ok: true, status: 200, ...extra };
        await assert.rejects(readHostImage('/user/images/a.png', { ...opts, fetchImpl: async () => response }));
    }
});

test('literal spaces in valid host paths work', () => {
    for (const path of ['/User Avatars/A B.png', '/User%20Avatars/A%20B.png']) {
        assert.equal(validateHostImageUrl(path, { kind:'avatar', baseUrl }).pathname, '/User%20Avatars/A%20B.png');
    }
    assert.throws(() => validateHostImageUrl('/User Avatars/100%.png', { kind:'avatar', baseUrl }));
});

test('image kind is required before processing inline data', async () => {
    await assert.rejects(readHostImage({ imageData: Buffer.from(png).toString('base64') }, { baseUrl }), /kind/);
});

test('empty response and uncooperative late fetch fail safely', async () => {
    await assert.rejects(readHostImage('/user/images/a.png', { ...opts, fetchImpl: fetchResponse(new Uint8Array()) }));
    let resolveFetch;
    let cancelled = false;
    const controller = new AbortController();
    const pending = readHostImage('/user/images/a.png', { ...opts, signal: controller.signal, fetchImpl: () => new Promise(resolve => { resolveFetch = resolve; }) });
    controller.abort();
    await assert.rejects(pending, { name:'AbortError' });
    resolveFetch({ body: { cancel() { cancelled = true; } } });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(cancelled, true);
});


test('encoded filename punctuation remains within the allowed host path', async () => {
    for (const [kind, path] of [['avatar','/characters/Character%20%231%3F.png'], ['avatar','/User%20Avatars/100%25_avatar.png'], ['gallery','/user/images/Character%20%231%3F.png'], ['gallery','/user/images/100%25_avatar.png'], ['avatar','/thumbnail?type=avatar&file=100%25_avatar%231%3F.png']]) {
        const artifact = await readHostImage(path, { kind, baseUrl, fetchImpl:fetchResponse(png) });
        assert.equal(artifact.mimeType, 'image/png');
    }
});
