import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRANSPORTS, dispatchProviderRoute } from '../lib/providers/dispatch.js';
import { connectionRevision } from '../lib/providers/custom-connections.js';

const adapter = DEFAULT_TRANSPORTS['openai-images'];
const connection = { protocol: 'openai-images', schema: 1, id: 'connection:123e4567-e89b-42d3-a456-426614174000', label: 'Gateway', baseUrl: 'https://gateway.example', modelsPath: '/models', generationPath: '/images', credentialRef: 'custom:123e4567-e89b-42d3-a456-426614174000', enabled: true };
const plan = { resolved: { providerId: connection.id, modelId: 'image', capabilities: {} }, prompt: { sourceMessage: 'A scene' }, options: {} };
const encoder = new TextEncoder();
function response(chunks, { status = 200, redirected = false } = {}) {
    let cancelled = false;
    let index = 0;
    return { ok: status >= 200 && status < 300, status, redirected, body: { getReader: () => ({
        async read() { return index < chunks.length ? { value: chunks[index++], done: false } : { done: true }; },
        cancel() { cancelled = true; }, releaseLock() {},
    }) }, get cancelled() { return cancelled; } };
}
async function generate(reply, { signal = new AbortController().signal, fetchImpl } = {}) {
    return adapter.generate({ plan, connection, signal, transportContext: { apiKey: 'secret', fetchImpl: fetchImpl || (async () => reply) } });
}

test('rejects oversized success and error streams and cancels readers', async () => {
    for (const [status, size] of [[200, 48 * 1024 * 1024], [400, 64 * 1024]]) {
        const chunk = new Uint8Array(status === 200 ? 1024 * 1024 : 1024);
        const reply = response(Array(size / chunk.length + 1).fill(chunk), { status });
        await assert.rejects(generate(reply), /size limit/);
        assert.equal(reply.cancelled, true);
    }
});

test('requires complete strict UTF-8 JSON without echoing the payload', async () => {
    for (const bytes of [encoder.encode('{"private":"secret"'), new Uint8Array([0x7b, 0xff, 0x7d])]) {
        await assert.rejects(generate(response([bytes])), e => e.message === 'Provider returned invalid generation JSON.');
    }
});

test('accepts near-limit valid JSON and preserves unlabeled PNG and JPEG payloads', async () => {
    for (const image of ['iVBORw0KGgo=', '/9j/2Q==']) {
        const chunks = [encoder.encode(JSON.stringify({ data: [{ b64_json: image }] }))];
        const padding = new Uint8Array(1024 * 1024).fill(0x20);
        for (let i = 0; i < 47; i++) chunks.push(padding);
        assert.deepEqual(await generate(response(chunks)), { b64_json: image });
    }
});

test('classifies error privately and never exposes escaped or unusual credentials', async () => {
    for (const [body, status, expected] of [
        [JSON.stringify({ error: { message: 'content policy blocked secret\\u1234' } }), 400, 'content policy'],
        [JSON.stringify({ error: { message: 'unusual credential: key-with-quotes-"value"' } }), 500, 'API Error: 500'],
        ['not JSON secret', 401, 'API key'],
    ]) {
        await assert.rejects(generate(response([encoder.encode(body)], { status })), e => {
            const text = JSON.stringify(Object.getOwnPropertyDescriptors(e));
            assert.match(e.message, new RegExp(expected, 'i'));
            assert.doesNotMatch(text, /secret|unusual|quotes|1234/i);
            return true;
        });
    }
});

test('preserves redirect refusal, POST shape, cancellation, and single request', async () => {
    let calls = 0;
    await assert.rejects(generate(null, { fetchImpl: async (url, init) => {
        calls++;
        assert.equal(url, 'https://gateway.example/images');
        assert.equal(init.redirect, 'error');
        assert.equal(init.method, 'POST');
        assert.equal(init.headers.Authorization, 'Bearer secret');
        assert.deepEqual(JSON.parse(init.body), { model: 'image', prompt: 'A scene' });
        return response([], { redirected: true });
    } }), /redirect/i);
    assert.equal(calls, 1);
    const controller = new AbortController();
    let cancelled = false;
    const pending = { ok: true, status: 200, body: { getReader: () => ({ read: () => new Promise(() => {}), cancel: () => { cancelled = true; }, releaseLock() {} }) } };
    const result = generate(pending, { signal: controller.signal });
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();
    await assert.rejects(result, e => e.name === 'AbortError');
    assert.equal(cancelled, true);
});


test('public custom dispatch detects unlabelled rasters and enforces declared MIME', async () => {
    const revision = connectionRevision(connection);
    const routePlan = {
        ...plan, invocation: 'settings',
        resolved: { ...plan.resolved, connectionId: connection.id, transportId: 'openai-images', endpointClass: 'custom-openai-images', endpoint: 'https://gateway.example/images', routeEvidence: { state: 'configured', revision } },
        policy: { source: 'manual', routeConfirmationAccepted: true },
    };
    const run = item => dispatchProviderRoute({
        plan: routePlan, connection: { ...connection, providerId: connection.id, confirmedRevision: revision },
        signal: new AbortController().signal,
        transportContext: { apiKey: 'secret', fetchImpl: async () => new Response(JSON.stringify({ data: [item] })) },
    });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
    const webp = Buffer.from('RIFF\x04\x00\x00\x00WEBP', 'binary').toString('base64');
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');
    assert.equal((await run({ b64_json: jpeg })).mimeType, 'image/jpeg');
    assert.equal((await run({ b64_json: webp })).mimeType, 'image/webp');
    assert.equal((await run({ b64_json: jpeg, mime_type: 'image/png' })).mimeType, 'image/jpeg');
    await assert.rejects(run({ b64_json: png, mimeType: 'image/svg+xml' }), /unsupported image MIME/i);
    await assert.rejects(run({ b64_json: png, mime_type: 'text/html' }), /unsupported image MIME/i);
    await assert.rejects(run({ b64_json: png, mimeType: 'image/png', mime_type: 'text/html' }), /conflicting image MIME/i);
});

test('public dispatch retains empty-result classification without provider text', async () => {
    const revision = connectionRevision(connection);
    await assert.rejects(dispatchProviderRoute({
        plan: { ...plan, invocation: 'settings', resolved: { ...plan.resolved, connectionId: connection.id, transportId: 'openai-images', endpointClass: 'custom-openai-images', endpoint: 'https://gateway.example/images', routeEvidence: { state: 'configured', revision } }, policy: { source: 'manual', routeConfirmationAccepted: true } },
        connection: { ...connection, providerId: connection.id, confirmedRevision: revision },
        signal: new AbortController().signal,
        transportContext: { apiKey: 'secret', fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'returned no image; private detail' } }), { status: 400 }) },
    }), error => {
        assert.equal(error.category, 'empty_result');
        assert.doesNotMatch(JSON.stringify(error), /private detail/);
        return true;
    });
});


test('public host callback dispatch preserves MIME declarations in raw data envelopes', async () => {
    const route = { transport: 'openAiImages', provider: { id: 'fixture', transports: { openAiImages: { baseUrl: 'https://fixture.example/v1' } } }, model: { routeEvidence: { state: 'verified' } } };
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');
    await assert.rejects(dispatchProviderRoute({ route, modelId: 'image', prompt: 'scene', requestOpenAiImages: async () => ({ data: [{ b64_json: png, mime_type: 'image/svg+xml' }] }) }), /unsupported image MIME/i);
});
