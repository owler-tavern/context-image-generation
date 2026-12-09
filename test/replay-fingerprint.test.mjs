import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { fingerprintReplayBytes } from '../lib/scene-generation/replay-fingerprint.js';

const fallback = { subtle: null };
const nodeHash = value => createHash('sha256').update(value).digest('hex');

test('HTTP replay fingerprint fallback matches published SHA-256 vectors', async () => {
    const cases = [
        ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
        ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
        ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
        ['a'.repeat(1_000_000), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'],
    ];
    for (const [value, expected] of cases) assert.equal(await fingerprintReplayBytes(value, fallback), expected);
});

test('native and fallback SHA-256 agree with Node at block boundaries and preserve byte offsets', async () => {
    const buffer = Uint8Array.from({ length: 4097 }, (_, index) => (index * 31 + (index >>> 4)) & 255);
    for (const length of [0, 1, 54, 55, 56, 57, 62, 63, 64, 65, 119, 120, 127, 128, 129, 247, 357, 511, 512, 513, 4093]) {
        const bytes = buffer.subarray(3, 3 + length);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const expected = nodeHash(bytes);
        assert.equal(await fingerprintReplayBytes(view, fallback), expected, `fallback length ${length}`);
        assert.equal(await fingerprintReplayBytes(view, { subtle: webcrypto.subtle }), expected, `native length ${length}`);
    }

    assert.equal(await fingerprintReplayBytes(buffer.buffer, fallback), nodeHash(buffer));
    const unicode = 'Café, 夜, 🍌';
    assert.equal(await fingerprintReplayBytes(unicode, fallback), nodeHash(unicode));
    await assert.rejects(fingerprintReplayBytes({ imageData: 'AA==' }, fallback), TypeError);
});
