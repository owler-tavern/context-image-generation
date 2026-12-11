import { PNG_BASE64 } from './fixtures/raster-images.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { decodeGenerationArtifact } from '../lib/providers/artifact-decoder.js';

const PNG = PNG_BASE64;
const pngDataUrl = `data:image/png;base64,${PNG}`;

test('artifact decoder normalizes data URLs, OpenAI b64_json, and Gemini inlineData', async () => {
    const data = await decodeGenerationArtifact(pngDataUrl);
    assert.equal(data.mimeType, 'image/png');
    assert.equal(data.imageData, PNG);
    assert.deepEqual(await decodeGenerationArtifact({ b64_json: PNG, mimeType: 'image/png' }), data);
    assert.deepEqual(await decodeGenerationArtifact({ inlineData: { data: PNG, mimeType: 'image/png' } }), data);
});

test('artifact decoder accepts a valid 4K-class inline image larger than 10 MiB', async () => {
    function chunk(type, data) {
        const payload = Buffer.concat([Buffer.from(type), data]);
        const length = Buffer.alloc(4);
        const checksum = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        checksum.writeUInt32BE(crc32(payload));
        return Buffer.concat([length, payload, checksum]);
    }
    const width = 4096, height = 1024;
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width);
    header.writeUInt32BE(height, 4);
    header[8] = 8; // RGB channels, 8 bits each.
    header[9] = 2;
    const scanlines = Buffer.alloc((width * 3 + 1) * height);
    const bytes = Buffer.concat([
        Buffer.from(PNG_BASE64, 'base64').subarray(0, 8),
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(scanlines, { level: 0 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
    assert.ok(bytes.length > 10 * 1024 * 1024);
    const encoded = bytes.toString('base64');

    const decoded = await decodeGenerationArtifact({
        inlineData: { data: encoded, mimeType: 'image/png' },
    });

    assert.equal(decoded.bytes, bytes.byteLength);
    assert.equal(decoded.mimeType, 'image/png');
    assert.deepEqual([decoded.width, decoded.height], [width, height]);
});

test('artifact decoder checks abort and rejects invalid or oversized encoded payloads before decoding', async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(decodeGenerationArtifact(pngDataUrl, { signal: controller.signal }), (error) => error.name === 'AbortError');
    await assert.rejects(decodeGenerationArtifact('data:image/png,%E0%A4%A'), /invalid image data/i);
    await assert.rejects(decodeGenerationArtifact({ b64_json: '%%%not-base64%%%', mimeType: 'image/png' }), /base64/i);
    await assert.rejects(decodeGenerationArtifact({ b64_json: PNG, mimeType: 'image/png' }, { maxBytes: 8 }), /encoded payload/i);
});

test('artifact decoder identifies inline raster bytes despite a mismatched supported label', async () => {
    assert.equal((await decodeGenerationArtifact({ inlineData: { data: PNG, mimeType: 'image/jpeg' } })).mimeType, 'image/png');
});

test('artifact decoder validates downloaded URL artifacts through the bounded downloader', async () => {
    await assert.rejects(decodeGenerationArtifact('https://images.example/result.png', {
        fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'image/png' }), body: { getReader() { let done = false; return { async read() { if (done) return { done: true }; done = true; return { done: false, value: Uint8Array.from([1, 2, 3]) }; }, releaseLock() {} }; } } }),
    }), /magic|image/i);
});

test('URL and inline artifact outputs report the same actual PNG header dimensions', async () => {
    const completePng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a4sAAAAASUVORK5CYII=';
    const inline = await decodeGenerationArtifact(`data:image/png;base64,${completePng}`);
    const remote = await decodeGenerationArtifact('https://images.example/result.png', {fetchImpl:async()=>new Response(Buffer.from(completePng,'base64'),{headers:{'content-type':'image/png'}})});
    assert.deepEqual({width:remote.width,height:remote.height},{width:inline.width,height:inline.height});
    assert.equal(remote.width,1); assert.equal(remote.height,1);
});
