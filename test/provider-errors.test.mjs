import test from 'node:test';
import assert from 'node:assert/strict';
import { attachNormalizedProviderError, getSafeProviderErrorLogFields, normalizeProviderError } from '../lib/providers/errors.js';

const context = { providerId: 'linkapi', providerLabel: 'LinkAPI', modelId: 'gemini-image', requestId: 'req-42' };

test('classifies authentication, rate limit, model, capability, and policy failures', () => {
    assert.equal(normalizeProviderError(new Error('invalid API key'), { ...context, status: 401 }).category, 'authentication');
    assert.equal(normalizeProviderError(new Error('too many requests'), { ...context, status: 429 }).category, 'rate_limit');
    assert.equal(normalizeProviderError(new Error('model not found'), { ...context, status: 404 }).category, 'model_unavailable');
    assert.equal(normalizeProviderError(new Error('reference images are not supported'), { ...context, status: 400 }).category, 'unsupported_capability');
    assert.equal(normalizeProviderError(new Error('blocked by content policy'), { ...context, status: 400 }).category, 'content_policy');
    assert.equal(normalizeProviderError(new Error('request blocked by content policy'), { ...context, status: 403 }).category, 'content_policy');
});

test('classifies network and empty-result failures without an HTTP status', () => {
    assert.equal(normalizeProviderError(Object.assign(new Error('Failed to fetch'), { name: 'TypeError' }), context).category, 'network');
    assert.equal(normalizeProviderError(new Error('No image was returned by the API'), context).category, 'empty_result');
});

test('projects required user copy and metadata while redacting sensitive diagnostics', () => {
    const normalized = normalizeProviderError(new Error('invalid API key Bearer secret-key'), {
        ...context,
        status: 401,
        responseText: JSON.stringify({ error: { message: 'invalid API key Bearer secret-key', request: 'private roleplay context' } }),
    });
    assert.deepEqual({
        category: normalized.category,
        userMessage: normalized.userMessage,
        status: normalized.status,
        providerId: normalized.providerId,
        requestId: normalized.requestId,
    }, {
        category: 'authentication',
        userMessage: 'LinkAPI rejected the API key. Check it in extension settings.',
        status: 401,
        providerId: 'linkapi',
        requestId: 'req-42',
    });
    assert.doesNotMatch(normalized.technicalMessage, /secret-key|private roleplay context|Bearer/i);
});

test('uses the generic provider message for unrecognized failures', () => {
    const normalized = normalizeProviderError(new Error('unexpected upstream response'), context);
    assert.equal(normalized.category, 'unknown');
    assert.equal(normalized.userMessage, 'Image generation failed. Try again or check provider settings.');
});

test('classifies an upstream server failure as a provider failure', () => {
    const normalized = normalizeProviderError(new Error('upstream unavailable'), { ...context, status: 503 });
    assert.equal(normalized.category, 'provider');
    assert.equal(normalized.userMessage, 'Image generation failed. Try again or check provider settings.');
});

test('attached provider errors expose only the redacted technical message', () => {
    const error = attachNormalizedProviderError(new Error('Bearer secret-key'), { ...context, status: 500 });
    assert.equal(error.name, 'ProviderError');
    assert.equal(error.message, '[redacted credential]');
});

test('redacts common bare provider key prefixes from diagnostics', () => {
    const normalized = normalizeProviderError(new Error('upstream returned sk-proj-abc123456789 and AIzaSyAbcdefghijklmnop and key-123456789abcdef'), context);
    assert.doesNotMatch(normalized.technicalMessage, /sk-proj|AIzaSy|abc123456789|Abcdefghijklmnop|key-123456789abcdef/i);
    assert.match(normalized.technicalMessage, /\[redacted credential\]/);
});

test('safe error log fields never include provider response text', () => {
    const normalized = normalizeProviderError(new Error('private roleplay and sk-proj-secret123456'), context);
    assert.deepEqual(getSafeProviderErrorLogFields(normalized), {
        category: 'unknown',
        status: undefined,
        providerId: 'linkapi',
        modelId: 'gemini-image',
        requestId: 'req-42',
    });
    assert.equal(Object.hasOwn(getSafeProviderErrorLogFields(normalized), 'technicalMessage'), false);
});


test('oversized scene errors stay actionable without echoing input or provider response', () => {
    const error = Object.assign(new Error('<img src=x onerror=attack()> private scene'), { code: 'SCENE_INPUT_TOO_LARGE' });
    const normalized = normalizeProviderError(error, { ...context, responseText: 'private provider response' });
    assert.equal(normalized.category, 'input');
    assert.equal(normalized.userMessage, 'Scene text is too long to process. Shorten it and try again.');
    assert.equal(normalized.technicalMessage, normalized.userMessage);
    assert.equal(normalized.code, 'SCENE_INPUT_TOO_LARGE');
    assert.equal(attachNormalizedProviderError(error, context).message, normalized.userMessage);
});

 test('scrubs active credentials and short query secrets before truncation', () => {
    const secret = 'odd secret/+?';
    const raw = `invalid API key ${secret} ${encodeURIComponent(secret)} https://example.test/?key=x&api_key=y&token=z&auth=q`;
    const normalized = normalizeProviderError(new Error(raw), { ...context, activeSecrets: [secret] });
    assert.equal(normalized.category, 'authentication');
    assert.doesNotMatch(normalized.technicalMessage, /odd secret|odd%20secret|key=x|api_key=y|token=z|auth=q|\$1/);
    assert.match(normalized.technicalMessage, /\[redacted/);
 });

 test('attached error does not retain upstream cause, response, stack or arbitrary properties', () => {
    const upstream = Object.assign(new Error('failed custom-secret', { cause: new Error('custom-secret') }), {
        response: { body: 'custom-secret' }, requestId: 'custom-secret', extra: 'custom-secret',
    });
    const result = attachNormalizedProviderError(upstream, { activeSecrets: ['custom-secret'] });
    assert.notEqual(result, upstream);
    assert.equal(result.cause, undefined);
    assert.equal(result.response, undefined);
    assert.equal(result.extra, undefined);
    assert.doesNotMatch(JSON.stringify(result) + result.stack, /custom-secret/);
 });


test('scrubs JSON-escaped and lowercase percent-encoded active secrets', () => {
    const secret = 'line\n/secret';
    const message = `bad ${JSON.stringify(secret).slice(1, -1)} ${encodeURIComponent(secret).toLowerCase()}`;
    const normalized = normalizeProviderError(new Error(message), { activeSecrets: [secret] });
    assert.doesNotMatch(normalized.technicalMessage, /line|secret/i);
});


test('rejects non-HTTP status objects from normalized errors and log fields', () => {
    const malicious = { secret: 'secret-status' };
    const normalized = normalizeProviderError(Object.assign(new Error('failed'), { status: malicious }), context);
    assert.equal(normalized.status, undefined);
    assert.equal(getSafeProviderErrorLogFields({ status: malicious }).status, undefined);
    assert.doesNotMatch(JSON.stringify(normalized), /secret-status/);
    assert.equal(normalizeProviderError(new Error('failed'), { status: 503 }).status, 503);
});

test('redacts full values of common credential query parameters', () => {
    const normalized = normalizeProviderError(new Error('https://example.test/?api-key=foo,bar&access_token=abc,def&proxy_password=xyz,uvw'), context);
    assert.doesNotMatch(normalized.technicalMessage, /foo|bar|abc|def|xyz|uvw/);
});

test('preserves only recognized provider codes during repeated normalization', () => {
    const original = Object.assign(new Error('Gateway failure'), { code: 'HOST_GENERATION_ERROR' });
    const first = attachNormalizedProviderError(original, context);
    const second = attachNormalizedProviderError(first, context);
    assert.equal(second.category, 'provider_response');
    assert.equal(second.code, 'HOST_GENERATION_ERROR');
    assert.equal(second.userMessage, 'Image generation failed. Try again or check provider settings.');
    assert.equal(attachNormalizedProviderError(Object.assign(new Error('failure'), { code: 'secret-code' }), context).code, undefined);
});

test('received invalid rasters stay provider failures through repeated normalization', () => {
    const input = Object.assign(new TypeError('Truncated or invalid raster image.'), { code: 'INVALID_RASTER_ARTIFACT' });
    const first = attachNormalizedProviderError(input, context);
    const second = attachNormalizedProviderError(first, context);
    assert.equal(first.category, 'provider_response');
    assert.equal(second.category, 'provider_response');
    assert.equal(second.code, 'INVALID_RASTER_ARTIFACT');
    assert.match(second.userMessage, /returned an invalid image/);
    assert.doesNotMatch(second.userMessage, /Could not reach|connection/);
});
