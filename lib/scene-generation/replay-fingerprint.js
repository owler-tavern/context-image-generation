// SHA-256 fallback for hosts served over HTTP, where Web Crypto may be unavailable.
// Constants and compression are specified by NIST FIPS 180-4, sections 4.2.2 and 6.2.
const ROUND_CONSTANTS = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const BLOCK_BYTES = 64;

function rotateRight(word, bits) {
    return (word >>> bits) | (word << (32 - bits));
}

function compressBlock(view, offset, schedule, hash) {
    for (let i = 0; i < 16; i++) schedule[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
        const early = schedule[i - 15];
        const late = schedule[i - 2];
        const sigma0 = rotateRight(early, 7) ^ rotateRight(early, 18) ^ (early >>> 3);
        const sigma1 = rotateRight(late, 17) ^ rotateRight(late, 19) ^ (late >>> 10);
        schedule[i] = schedule[i - 16] + sigma0 + schedule[i - 7] + sigma1;
    }

    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i++) {
        const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
        const choose = (e & f) ^ (~e & g);
        const temp1 = h + sum1 + choose + ROUND_CONSTANTS[i] + schedule[i];
        const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + sum0 + majority) >>> 0;
    }

    hash[0] += a;
    hash[1] += b;
    hash[2] += c;
    hash[3] += d;
    hash[4] += e;
    hash[5] += f;
    hash[6] += g;
    hash[7] += h;
}

function sha256Fallback(bytes) {
    const hash = new Uint32Array([
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ]);
    const schedule = new Uint32Array(64);
    const input = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const remainder = bytes.byteLength % BLOCK_BYTES;
    const end = bytes.byteLength - remainder;
    for (let offset = 0; offset < end; offset += BLOCK_BYTES) compressBlock(input, offset, schedule, hash);

    // Only copy the trailing block. The last eight bytes encode the bit length.
    const tail = new Uint8Array(remainder < 56 ? BLOCK_BYTES : 2 * BLOCK_BYTES);
    tail.set(bytes.subarray(end));
    tail[remainder] = 0x80;
    const padded = new DataView(tail.buffer);
    const bitLength = bytes.byteLength * 8;
    padded.setUint32(tail.byteLength - 8, Math.floor(bitLength / 0x100000000));
    padded.setUint32(tail.byteLength - 4, bitLength);
    for (let offset = 0; offset < tail.byteLength; offset += BLOCK_BYTES) compressBlock(padded, offset, schedule, hash);

    return Array.from(hash, word => word.toString(16).padStart(8, '0')).join('');
}

export async function fingerprintReplayBytes(value, { subtle = globalThis.crypto?.subtle } = {}) {
    let bytes;
    if (typeof value === 'string') bytes = new TextEncoder().encode(value);
    else if (ArrayBuffer.isView(value)) bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
    else throw new TypeError('Fingerprint input must be text or bytes');

    if (!subtle?.digest) return sha256Fallback(bytes);
    const digest = await subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
