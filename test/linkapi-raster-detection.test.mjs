import { JPEG_BASE64, WEBP_BASE64 } from './fixtures/raster-images.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchProviderRoute } from '../lib/providers/dispatch.js';
import { createGenerationPlan } from '../lib/generation-plan.js';
import { getModelDefinition } from '../lib/providers/registry.js';
import { rasterFileExtension } from '../lib/providers/raster-image.js';

const modelId = 'gemini-nano-banana-2.1';
const connection = { id: 'linkapi:default', providerId: 'linkapi', enabled: true };
const plan = createGenerationPlan({
    id: 'raster-route', invocation: 'wand',
    resolved: { providerId: 'linkapi', connectionId: connection.id, modelId,
        transportId: 'linkapi-gemini-native',
        endpoint: 'https://linkapi.ai/v1beta/models/gemini-nano-banana-2.1:generateContent',
        modelDefinition: getModelDefinition('linkapi', modelId) },
    prompt: { sourceMessage: 'A blue cup' },
});
async function run(bytes, mimeType, additional = {}) {
    const inlineData = { data: Buffer.from(bytes).toString('base64'), ...additional };
    if (mimeType !== undefined) inlineData.mimeType = mimeType;
    return dispatchProviderRoute({ plan, connection, signal: new AbortController().signal,
        transportContext: { apiKey: 'fixture', fetchImpl: async () => Response.json({
            candidates: [{ content: { parts: [{ inlineData }] } }],
        }) } });
}

test('native Gemini dispatch detects raster data with missing, generic and mismatched labels', async () => {
    const webp = Buffer.from(WEBP_BASE64, 'base64');
    const jpeg = Buffer.from(JPEG_BASE64, 'base64');
    assert.equal((await run(webp)).mimeType, 'image/webp');
    assert.equal((await run(webp, 'application/octet-stream')).mimeType, 'image/webp');
    assert.equal((await run(jpeg, 'image/png')).mimeType, 'image/jpeg');
});

test('native Gemini dispatch rejects unsupported declarations and active or unknown bytes', async () => {
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    await assert.rejects(run(png, 'image/svg+xml'), /mime/i);
    await assert.rejects(run(Buffer.from('<svg></svg>'), 'image/png'), /mime|magic/i);
    await assert.rejects(run(Buffer.from('unknown'), 'application/octet-stream'), /mime|magic/i);
});

test('raster file extensions use only the canonical allowlist', () => {
    assert.equal(rasterFileExtension(), 'png');
    for (const [mime, extension] of Object.entries({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' })) {
        assert.equal(rasterFileExtension(mime), extension);
    }
    for (const mime of ['image/svg+xml', 'image/jpg', 'application/octet-stream', '__proto__', '']) {
        assert.throws(() => rasterFileExtension(mime), /mime/i);
    }
});

test('native Gemini preserves snake-case and conflicting MIME declarations', async () => {
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    await assert.rejects(run(png, undefined, { mime_type: 'text/html' }), /mime/i);
    await assert.rejects(run(png, 'image/png', { mime_type: 'text/html' }), /conflicting/i);
});
