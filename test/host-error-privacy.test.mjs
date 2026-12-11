import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRANSPORTS } from '../lib/providers/dispatch.js';
import { attachNormalizedProviderError } from '../lib/providers/errors.js';
const marker = 'PRIVATE_PROVIDER_BODY_V3_781e';
for (const [providerId, adapter] of [['makersuite', 'host-chat-image'], ['openrouter', 'host-chat-image'], ['linkapi', 'sillytavern-gemini-proxy'], ['connection:mock', 'sillytavern-gemini-proxy']]) {
    for (const status of [200, 500]) test(`${providerId} ${status} host errors should not echo response body`, async () => {
        await assert.rejects(DEFAULT_TRANSPORTS[adapter].generate({
            plan: { resolved: { providerId, modelId: 'gemini-2.5-flash-image', endpoint: 'https://mock.example' }, options: {} },
            connection: {}, signal: new AbortController().signal,
            transportContext: { fetchImpl: async () => Response.json({ error: { message: marker } }, { status }) },
        }), error => {
            const serialized = JSON.stringify(error, Object.getOwnPropertyNames(error));
            assert.doesNotMatch(serialized + error.stack, new RegExp(marker));
            assert.equal(error.status, status);
            assert.equal(error.category, status === 200 ? 'provider_response' : 'provider');
            const again = attachNormalizedProviderError(JSON.parse(serialized), { providerId, modelId: 'gemini-2.5-flash-image' });
            assert.equal(again.category, error.category);
            assert.equal(again.status, status);
            assert.doesNotMatch(JSON.stringify(again) + again.stack, new RegExp(marker));
            return true;
        });
    });
}

for (const [reason, category] of [
    ['content policy blocked', 'content_policy'],
    ['authentication failed', 'authentication'],
    ['rate limit exceeded', 'rate_limit'],
    ['model not found', 'model_unavailable'],
    ['unsupported capability', 'unsupported_capability'],
]) {
    for (const status of [200, 500]) test(`host ${status} privately classifies ${category}`, async () => {
        await assert.rejects(DEFAULT_TRANSPORTS['host-chat-image'].generate({
            plan: { resolved: { providerId: 'makersuite', modelId: 'gemini-2.5-flash-image' }, options: {} },
            connection: {}, signal: new AbortController().signal,
            transportContext: { fetchImpl: async () => Response.json({ error: { message: `${reason}: ${marker}` } }, { status }) },
        }), error => {
            assert.equal(error.category, category);
            assert.equal(attachNormalizedProviderError(error).category, category);
            assert.doesNotMatch(JSON.stringify(error, Object.getOwnPropertyNames(error)) + error.stack, new RegExp(marker));
            return true;
        });
    });
}

test('host callback errors discard private text and retain classification', async () => {
    for (const callback of [
        async () => { throw Object.assign(new Error(`rate limit ${marker}`), { status: 429, response: { body: marker } }); },
        async () => ({ error: { message: `rate limit ${marker}` } }),
    ]) {
        await assert.rejects(DEFAULT_TRANSPORTS['host-chat-image'].generate({
            plan: { resolved: { providerId: 'makersuite', modelId: 'gemini-2.5-flash-image' }, options: {} },
            connection: {}, signal: new AbortController().signal,
            transportContext: { requestSillyTavernImage: callback },
        }), error => {
            assert.equal(error.category, 'rate_limit');
            assert.doesNotMatch(JSON.stringify(error, Object.getOwnPropertyNames(error)) + error.stack, new RegExp(marker));
            return true;
        });
    }
});

test('host callback network errors retain a safe network classification', async () => {
    await assert.rejects(DEFAULT_TRANSPORTS['host-chat-image'].generate({
        plan: { resolved: { providerId: 'makersuite', modelId: 'gemini-2.5-flash-image' }, options: {} },
        connection: {}, signal: new AbortController().signal,
        transportContext: { requestSillyTavernImage: async () => { throw new TypeError(`Failed to fetch: ${marker}`); } },
    }), error => {
        assert.equal(error.category, 'network');
        assert.equal(attachNormalizedProviderError(error).category, 'network');
        assert.doesNotMatch(JSON.stringify(error, Object.getOwnPropertyNames(error)) + error.stack, new RegExp(marker));
        return true;
    });
});

test('host callback preserves opaque TypeError and nested HTTP status classifications', async () => {
    for (const [upstream, category, status] of [
        [new TypeError(`socket closed ${marker}`), 'network', undefined],
        [Object.assign(new Error(`rejected ${marker}`), { response: { status: 401, body: marker } }), 'authentication', 401],
    ]) {
        await assert.rejects(DEFAULT_TRANSPORTS['host-chat-image'].generate({
            plan: { resolved: { providerId: 'makersuite', modelId: 'gemini-2.5-flash-image' }, options: {} },
            connection: {}, signal: new AbortController().signal,
            transportContext: { requestSillyTavernImage: async () => { throw upstream; } },
        }), error => {
            assert.equal(error.category, category);
            assert.equal(error.status, status);
            assert.equal(attachNormalizedProviderError(error).category, category);
            assert.equal(error.cause, undefined);
            assert.equal(error.response, undefined);
            assert.doesNotMatch(JSON.stringify(error, Object.getOwnPropertyNames(error)) + error.stack, new RegExp(marker));
            return true;
        });
    }
});
