import test from 'node:test';
import assert from 'node:assert/strict';
import { linkApiGeminiNative } from '../lib/providers/linkapi-gemini-native.js';
import { getProviderDefinition } from '../lib/providers/registry.js';
import { normalizeProviderError } from '../lib/providers/errors.js';

const endpoint = getProviderDefinition('linkapi').transports['linkapi-gemini-native'].baseUrl;
const plan = { resolved: { providerId: 'linkapi', modelId: 'gemini-nano-banana-2.1', transportId: 'linkapi-gemini-native', endpoint }, prompt: { sourceMessage: 'fixture' } };
const generate = response => linkApiGeminiNative.generate({ plan, connection: {}, transportContext: { apiKey: 'fixture-key', fetchImpl: async () => response } });

test('LinkAPI rejects truncated JSON and invalid UTF-8 without exposing response text', async () => {
    for (const body of ['{"error":"fixture-key', new Uint8Array([0x7b, 0x22, 0x78, 0x22, 0x3a, 0x22, 0xff, 0x22, 0x7d])]) {
        await assert.rejects(generate(new Response(body)), error => {
            assert.match(error.message, /invalid Gemini JSON/);
            assert.doesNotMatch(error.message, /fixture-key/);
            return true;
        });
    }
});

test('LinkAPI bounds streaming error bodies even with a false length', async () => {
    let cancelled = false;
    const stream = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(32769)); }, cancel() { cancelled = true; } });
    await assert.rejects(generate(new Response(stream, { status: 500, headers: { 'content-length': '1' } })), /size limit/);
    assert.equal(cancelled, true);
});

test('LinkAPI never exposes provider body text, including JSON-escaped credentials', async () => {
    for (const status of [200, 400, 500]) {
        const payload = '{"error":{"message":"unknown parameter: \\u0066ixture-key secret-provider-detail"}}';
        await assert.rejects(generate(new Response(payload, { status })), error => {
            const output = JSON.stringify({ message: error.message, userMessage: error.userMessage, technicalMessage: error.technicalMessage });
            assert.doesNotMatch(output, /fixture-key|secret-provider-detail/);
            if (status === 400) assert.equal(error.category, 'unsupported_capability');
            return true;
        });
    }
});

test('LinkAPI policy errors retain precedence over authentication without exposing provider details', async () => {
    for (const status of [200, 403]) {
        const response = Response.json({ error: { message: 'Blocked by content policy: fixture-key secret-provider-detail' } }, { status });
        await assert.rejects(generate(response), error => {
            const normalized = normalizeProviderError(error, { providerId: 'linkapi', status: status === 403 ? status : undefined });
            assert.equal(normalized.category, 'content_policy');
            assert.doesNotMatch(JSON.stringify({ message: error.message, ...normalized }), /fixture-key|secret-provider-detail/);
            return true;
        });
    }
});

test('LinkAPI bounds private error classification independently of the JSON byte cap', async () => {
    const message = 'model '.repeat(200000) + 'content policy fixture-key';
    await assert.rejects(generate(Response.json({ error: { message } })), error => {
        assert.doesNotMatch(error.message, /fixture-key|content policy/);
        assert.match(error.message, /generation error/);
        return true;
    });
});
