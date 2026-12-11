import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeGenerationArtifact } from '../lib/providers/artifact-decoder.js';
import { AVIF_BASE64, GIF_BASE64, JPEG_BASE64, PNG_BASE64, WEBP_BASE64 } from './fixtures/raster-images.mjs';

const ascii = (text) => new TextEncoder().encode(text);
const inline = (bytes, mimeType) => ({ imageData: Buffer.from(bytes).toString('base64'), mimeType });
const png = Buffer.from(PNG_BASE64, 'base64');
const jpeg = Buffer.from(JPEG_BASE64, 'base64');
const gif = Buffer.from(GIF_BASE64, 'base64');
const webp = Buffer.from(WEBP_BASE64, 'base64');
const avif = Buffer.from(AVIF_BASE64, 'base64');

for (const mime of ['image/svg+xml', 'image/x-icon', 'image/unknown', 'text/html']) {
    test(`rejects PNG bytes declared as ${mime}`, async () => {
        await assert.rejects(decodeGenerationArtifact(inline(png, mime)), /mime|magic/i);
    });
}

for (const [mime, bytes, canonical] of [
    ['image/png', png, 'image/png'],
    ['image/jpeg', jpeg, 'image/jpeg'],
    ['image/jpg', jpeg, 'image/jpeg'],
    ['image/gif', gif, 'image/gif'],
    ['image/webp', webp, 'image/webp'],
    ['image/avif', avif, 'image/avif'],
]) {
    test(`preserves a complete ${mime} as ${canonical}`, async () => {
        const result = await decodeGenerationArtifact(inline(bytes, mime));
        assert.equal(result.mimeType, canonical);
        assert.equal(result.bytes, bytes.length);
    });
}

for (const [mime, bytes, headerLength] of [
    ['image/png', png, 8], ['image/jpeg', jpeg, 3], ['image/gif', gif, 6],
    ['image/webp', webp, 12], ['image/avif', avif, avif.readUInt32BE(0)],
]) {
    test(`rejects ${mime} with only a signature or a truncated container`, async () => {
        for (const incomplete of [bytes.subarray(0, headerLength), bytes.subarray(0, -1)]) {
            const invalidRaster = /truncated or invalid raster image/i;
            await assert.rejects(decodeGenerationArtifact(inline(incomplete, mime)), invalidRaster);
            await assert.rejects(decodeGenerationArtifact(`data:${mime};base64,${incomplete.toString('base64')}`), invalidRaster);
            await assert.rejects(decodeGenerationArtifact('https://images.example/truncated', {
                fetchImpl: async () => new Response(incomplete, { headers: { 'content-type': mime } }),
            }), invalidRaster);
        }
    });
}

test('rejects malformed GIF and false AVIF signatures', async () => {
    for (const bytes of [ascii('GIF8xx'), ascii('GIF8')]) await assert.rejects(decodeGenerationArtifact(inline(bytes, 'image/gif')), /magic/i);
    await assert.rejects(decodeGenerationArtifact(inline(ascii('00000000avif0000'), 'image/avif')), /magic/i);
    const wrongBrand = Buffer.from(avif);
    wrongBrand.fill(0, 8, wrongBrand.readUInt32BE(0));
    await assert.rejects(decodeGenerationArtifact(inline(wrongBrand, 'image/avif')), /magic/i);
    const truncatedBox = avif.subarray(0, 20);
    await assert.rejects(decodeGenerationArtifact(inline(truncatedBox, 'image/avif')), /magic/i);
});

test('rejects active MIME from both downloaded images and data URLs', async () => {
    await assert.rejects(decodeGenerationArtifact(`data:image/svg+xml;base64,${PNG_BASE64}`), /mime/i);
    await assert.rejects(decodeGenerationArtifact('https://images.example/image', {
        fetchImpl: async () => new Response(png, { headers: { 'content-type': 'image/svg+xml' } }),
    }), /mime/i);
});

test('detects raster bytes regardless of missing, generic, or mismatched supported labels', async () => {
    for (const [bytes, label, expected] of [
        [jpeg, 'image/png', 'image/jpeg'],
        [png, 'image/jpeg', 'image/png'],
        [webp, undefined, 'image/webp'],
        [png, 'application/octet-stream', 'image/png'],
    ]) assert.equal((await decodeGenerationArtifact(inline(bytes, label))).mimeType, expected);
});

test('rejects active or unknown bytes even with a supported raster label', async () => {
    for (const bytes of [ascii('<svg></svg>'), ascii('<html></html>'), Uint8Array.from([0, 0, 1, 0]), ascii('unknown')]) {
        await assert.rejects(decodeGenerationArtifact(inline(bytes, 'image/png')), /magic|mime/i);
    }
});

test('detects raster bytes in a data URL without a MIME label', async () => {
    const result = await decodeGenerationArtifact(`data:;base64,${WEBP_BASE64}`);
    assert.equal(result.mimeType, 'image/webp');
});

test('all inline MIME spellings retain active declarations and reject conflicts', async () => {
    await assert.rejects(decodeGenerationArtifact({ inlineData: { data: PNG_BASE64, mime_type: 'text/html' } }), /mime/i);
    await assert.rejects(decodeGenerationArtifact({ inlineData: { data: PNG_BASE64, mimeType: 'image/png', mime_type: 'text/html' } }), /conflicting/i);
    assert.equal((await decodeGenerationArtifact({ inlineData: { data: PNG_BASE64, mime_type: 'image/jpeg' } })).mimeType, 'image/png');
});
