import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeGenerationArtifact } from '../lib/providers/artifact-decoder.js';

const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const ascii = (text) => new TextEncoder().encode(text);
const inline = (bytes, mimeType) => ({ imageData: Buffer.from(bytes).toString('base64'), mimeType });
const avif = (brand = 'avif', compatible = '') => {
    const bytes = new Uint8Array(16 + compatible.length);
    new DataView(bytes.buffer).setUint32(0, bytes.length);
    bytes.set(ascii('ftyp' + brand), 4);
    bytes.set(ascii(compatible), 16);
    return bytes;
};

for (const mime of ['image/svg+xml', 'image/x-icon', 'image/unknown', 'text/html']) {
    test(`rejects PNG bytes declared as ${mime}`, async () => {
        await assert.rejects(decodeGenerationArtifact(inline(png, mime)), /mime|magic/i);
    });
}

for (const [mime, bytes, canonical] of [
    ['image/png', png, 'image/png'],
    ['image/jpeg', Uint8Array.from([255, 216, 255]), 'image/jpeg'],
    ['image/jpg', Uint8Array.from([255, 216, 255]), 'image/jpeg'],
    ['image/gif', ascii('GIF87a'), 'image/gif'],
    ['image/gif', ascii('GIF89a'), 'image/gif'],
    ['image/webp', ascii('RIFF0000WEBP'), 'image/webp'],
    ['image/avif', avif(), 'image/avif'],
    ['image/avif', avif('mif1', 'avif'), 'image/avif'],
]) {
    test(`preserves supported ${mime} as ${canonical} (${Buffer.from(bytes).toString('hex')})`, async () => {
        const result = await decodeGenerationArtifact(inline(bytes, mime));
        assert.equal(result.mimeType, canonical);
        assert.equal(result.bytes, bytes.length);
    });
}

test('rejects malformed GIF and false AVIF signatures', async () => {
    for (const bytes of [ascii('GIF8xx'), ascii('GIF8')]) await assert.rejects(decodeGenerationArtifact(inline(bytes, 'image/gif')), /magic/i);
    for (const bytes of [ascii('00000000avif0000'), avif('mif1')]) await assert.rejects(decodeGenerationArtifact(inline(bytes, 'image/avif')), /magic/i);
    const truncatedBox = avif();
    new DataView(truncatedBox.buffer).setUint32(0, 40);
    await assert.rejects(decodeGenerationArtifact(inline(truncatedBox, 'image/avif')), /magic/i);
});

test('rejects active MIME from both downloaded images and data URLs', async () => {
    await assert.rejects(decodeGenerationArtifact(`data:image/svg+xml;base64,${Buffer.from(png).toString('base64')}`), /mime/i);
    await assert.rejects(decodeGenerationArtifact('https://images.example/image', {
        fetchImpl: async () => new Response(png, { headers: { 'content-type': 'image/svg+xml' } }),
    }), /mime/i);
});


test('detects raster bytes regardless of missing, generic, or mismatched supported labels', async () => {
    const jpeg = Uint8Array.from([255, 216, 255]);
    const webp = ascii('RIFF0000WEBP');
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
    const webp = ascii('RIFF0000WEBP');
    const result = await decodeGenerationArtifact(`data:;base64,${Buffer.from(webp).toString('base64')}`);
    assert.equal(result.mimeType, 'image/webp');
});

test('all inline MIME spellings retain active declarations and reject conflicts', async () => {
    const data = Buffer.from(png).toString('base64');
    await assert.rejects(decodeGenerationArtifact({ inlineData: { data, mime_type: 'text/html' } }), /mime/i);
    await assert.rejects(decodeGenerationArtifact({ inlineData: { data, mimeType: 'image/png', mime_type: 'text/html' } }), /conflicting/i);
    assert.equal((await decodeGenerationArtifact({ inlineData: { data, mime_type: 'image/jpeg' } })).mimeType, 'image/png');
});
