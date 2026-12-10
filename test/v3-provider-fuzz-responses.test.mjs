import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRANSPORTS } from '../lib/providers/dispatch.js';
import { decodeGenerationArtifact } from '../lib/providers/artifact-decoder.js';
import { getProviderDefinition } from '../lib/providers/registry.js';

const MiB = 1024 * 1024;
const marker = 'PRIVATE_PROVIDER_BODY_V3_781e';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a4sAAAAASUVORK5CYII=';
const encode = value => new TextEncoder().encode(value);
const nativeEndpoint = getProviderDefinition('linkapi').transports['linkapi-gemini-native'].baseUrl;
const custom = {
    schema: 1, id: 'connection:123e4567-e89b-42d3-a456-426614174000', label: 'Mock gateway',
    protocol: 'openai-images', baseUrl: 'https://mock.example', modelsPath: '/models', generationPath: '/images',
    credentialRef: 'custom:123e4567-e89b-42d3-a456-426614174000', enabled: true,
};
// Host routes deliberately receive the host-normalized envelope, NOT raw vendor JSON.
const routes = [
    { name: 'makersuite host', provider: 'makersuite', model: 'gemini-2.5-flash-image', adapter: 'host-chat-image', format: 'host' },
    { name: 'OpenRouter host', provider: 'openrouter', model: 'google/gemini-2.5-flash-image-preview', adapter: 'host-chat-image', format: 'host' },
    { name: 'OpenAI Images', provider: 'openai', model: 'gpt-image-2', adapter: 'openai-images', endpoint: 'https://api.openai.com/v1', format: 'images' },
    { name: 'TokenReply Images', provider: 'tokenreply', model: 'grok-imagine-image', adapter: 'openai-images', endpoint: 'https://api.tokenreply.com/v1', format: 'images' },
    { name: 'LinkAPI Images', provider: 'linkapi', model: 'gpt-image-2-c', adapter: 'openai-images', endpoint: 'https://linkapi.ai/v1', format: 'images' },
    { name: 'LinkAPI Gemini proxy', provider: 'linkapi', model: 'gemini-2.5-flash-image', adapter: 'sillytavern-gemini-proxy', endpoint: 'https://api.linkapi.ai', format: 'host' },
    { name: 'LinkAPI native Gemini', provider: 'linkapi', model: 'gemini-nano-banana-2.1', adapter: 'linkapi-gemini-native', endpoint: nativeEndpoint, format: 'gemini' },
    { name: 'Custom Images', provider: custom.id, model: 'mock-image', adapter: 'openai-images', endpoint: 'https://mock.example/images', format: 'images', connection: custom },
    { name: 'Custom Gemini proxy', provider: custom.id, model: 'mock-gemini', adapter: 'sillytavern-gemini-proxy', endpoint: 'https://mock.example', format: 'host', connection: { ...custom, protocol: 'gemini-compatible' } },
];

function envelope(route, data = png, mimeType = 'image/png') {
    if (route.format === 'images') return { data: [{ b64_json: data, mimeType }] };
    const parts = [{ inlineData: { data, mimeType } }];
    return route.format === 'host' ? { responseContent: { parts } } : { candidates: [{ content: { parts } }] };
}

// A pull reader makes the cap observable without retaining 48 MiB of fixture chunks.
function reply(next, { status = 200 } = {}) {
    const state = { reads: 0, cancelled: false, released: false, deliveredBytes: 0 };
    return { state, ok: status >= 200 && status < 300, status, redirected: false,
        headers: new Headers({ 'content-length': '1', 'content-type': 'application/json' }),
        body: { getReader: () => ({
            async read() {
                const result = await next(state.reads++);
                state.deliveredBytes += result.value?.byteLength || 0;
                return result;
            },
            cancel() { state.cancelled = true; },
            releaseLock() { state.released = true; },
        }) },
    };
}
const single = bytes => reply(index => index === 0 ? { done: false, value: bytes } : { done: true });
async function generate(route, response, signal = new AbortController().signal) {
    let calls = 0;
    const artifact = await DEFAULT_TRANSPORTS[route.adapter].generate({
        plan: { resolved: { providerId: route.provider, modelId: route.model, transportId: route.adapter, endpoint: route.endpoint, capabilities: {} }, prompt: { sourceMessage: 'Mock scene' }, options: {} },
        connection: route.connection || {}, signal,
        transportContext: { apiKey: 'mock-secret', fetchImpl: async () => { assert.equal(++calls, 1); return response; } },
    });
    return decodeGenerationArtifact(artifact, { signal });
}
function privateError(error, pattern) {
    const rendered = JSON.stringify(Object.getOwnPropertyDescriptors(error));
    assert.doesNotMatch(rendered, new RegExp(marker));
    assert.doesNotMatch(rendered, /mock-secret/);
    assert.ok(rendered.length < 8192, 'error metadata remains small');
    if (pattern) assert.match(error.message, pattern);
    return true;
}

for (const route of routes) {
    test(`${route.name}: adapter/decoder positive control`, { timeout: 5000 }, async () => {
        const response = single(encode(JSON.stringify(envelope(route))));
        const result = await generate(route, response);
        assert.equal(result.mimeType, 'image/png');
        assert.equal(result.imageData, png);
        assert.equal(response.state.released, true);
    });
    test(`${route.name}: truncated and invalid UTF-8 JSON stay private`, { timeout: 5000 }, async () => {
        for (const bytes of [encode('{"private":"' + marker), Uint8Array.from([...encode('{"private":"' + marker), 0xff, 0x22, 0x7d])]) {
            const response = single(bytes);
            await assert.rejects(generate(route, response), error => privateError(error, /invalid.*JSON/i));
            assert.equal(response.state.released, true);
        }
    });
    test(`${route.name}: 48 MiB success cap rejects next chunk and cancels`, { timeout: 10000 }, async () => {
        const chunk = new Uint8Array(MiB).fill(32);
        const response = reply(() => ({ value: chunk, done: false }));
        const started = performance.now();
        await assert.rejects(generate(route, response), error => privateError(error, /size limit/i));
        assert.equal(response.state.reads, 49);
        assert.equal(response.state.deliveredBytes, 49 * MiB);
        assert.equal(response.state.cancelled, true);
        assert.equal(response.state.released, true);
        assert.ok(performance.now() - started < 5000);
    });
    test(`${route.name}: error stream cap cancels before parsing or echo`, { timeout: 5000 }, async () => {
        const chunk = new Uint8Array(1024).fill(32);
        const response = reply(() => ({ value: chunk, done: false }), { status: 500 });
        await assert.rejects(generate(route, response), error => privateError(error, /size limit/i));
        assert.equal(response.state.reads, 65);
        assert.equal(response.state.cancelled, true);
        assert.equal(response.state.released, true);
    });
    test(`${route.name}: SVG, HTML and active MIME cannot become raster artifacts`, { timeout: 5000 }, async () => {
        for (const [data, mime] of [
            [png, 'text/html'], [png, 'image/svg+xml'],
            [Buffer.from(`<svg>${marker}</svg>`).toString('base64'), 'image/png'],
            [Buffer.from(`<html>${marker}</html>`).toString('base64'), 'image/png'],
        ]) {
            await assert.rejects(generate(route, single(encode(JSON.stringify(envelope(route, data, mime))))), error => privateError(error, /unsupported image MIME/i));
        }
        // A benign but inaccurate raster label is corrected from actual magic bytes.
        assert.equal((await generate(route, single(encode(JSON.stringify(envelope(route, png, 'image/jpeg')))))).mimeType, 'image/png');
    });
    test(`${route.name}: slow drip abort cancels a pending read promptly`, { timeout: 5000 }, async () => {
        const controller = new AbortController();
        let notifyPending;
        const pendingRead = new Promise(resolve => { notifyPending = resolve; });
        const response = reply(async index => {
            if (index < 3) {
                await new Promise(resolve => setTimeout(resolve, 3));
                return { done: false, value: encode(' ') };
            }
            notifyPending();
            return new Promise(() => {});
        });
        const result = generate(route, response, controller.signal);
        await pendingRead;
        const started = performance.now();
        controller.abort();
        await assert.rejects(result, error => { assert.equal(error.name, 'AbortError'); return privateError(error); });
        assert.ok(performance.now() - started < 1000);
        assert.equal(response.state.reads, 4);
        assert.equal(response.state.cancelled, true);
        assert.equal(response.state.released, true);
    });
}


for (const route of routes.filter(route => route.format !== 'host')) {
    test(`${route.name}: parsed HTTP errors classify without retaining private body`, { timeout: 5000 }, async () => {
        for (const status of [400, 500]) {
            const body = encode(JSON.stringify({ error: { message: `unknown parameter ${marker} mock-secret` } }));
            const response = reply(index => index ? { done: true } : { done: false, value: body }, { status });
            await assert.rejects(generate(route, response), error => privateError(error));
            assert.equal(response.state.released, true);
        }
    });
}
