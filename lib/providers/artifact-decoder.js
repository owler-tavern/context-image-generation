import { downloadImageData } from './safe-image-download.js';

const DEFAULT_MAX_BYTES = 32 * 1024 * 1024;
const MAX_BASE64_CHARS = (bytes) => Math.ceil(bytes * 4 / 3) + 4;

function abortError() {
    const error = new Error('The operation was aborted.');
    error.name = 'AbortError';
    return error;
}

function throwIfAborted(signal) {
    if (signal?.aborted) throw abortError();
}

function base64ToBytes(value, maxBytes) {
    const encoded = String(value || '').replace(/\s/gu, '');
    if (!encoded) throw new TypeError('Invalid base64 image payload.');
    if (encoded.length > MAX_BASE64_CHARS(maxBytes)) throw new RangeError('Encoded payload exceeds the image size limit.');
    if (!/^[A-Za-z0-9+/]*={0,2}$/u.test(encoded) || encoded.length % 4 === 1) throw new TypeError('Invalid base64 image payload.');
    const padded = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=');
    let binary;
    try { binary = atob(padded); } catch { throw new TypeError('Invalid base64 image payload.'); }
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    if (bytes.byteLength > maxBytes) throw new RangeError('Decoded image exceeds the size limit.');
    return bytes;
}

function bytesToBase64(bytes) {
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

// Only supported raster types may cross the artifact boundary. A matching
// signature never makes an active/unknown declared MIME safe to persist.
function canonicalRasterMime(bytes, declaredMime) {
    const mime = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
    let matches = false;
    if (mime === 'image/png') matches = bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
    if (mime === 'image/jpeg') matches = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const text = (start, end) => String.fromCharCode(...bytes.subarray(start, end));
    if (mime === 'image/gif') matches = ['GIF87a', 'GIF89a'].includes(text(0, 6));
    if (mime === 'image/webp') matches = bytes.length >= 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';
    if (mime === 'image/avif' && bytes.length >= 16 && text(4, 8) === 'ftyp') {
        // ISO BMFF file-type box: major brand, minor version, compatible brands.
        const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
        if (boxSize >= 16 && boxSize <= bytes.length && boxSize % 4 === 0) {
            matches = ['avif', 'avis'].includes(text(8, 12));
            for (let offset = 16; !matches && offset < boxSize; offset += 4) matches = ['avif', 'avis'].includes(text(offset, offset + 4));
        }
    }
    if (!matches) throw new TypeError('Unsupported image MIME type or mismatched magic bytes.');
    return mime;
}

function validate(bytes, mimeType, maxBytes) {
    if (!bytes.byteLength || bytes.byteLength > maxBytes) throw new RangeError('Image exceeds the size limit.');
    const canonicalMime = canonicalRasterMime(bytes, mimeType);
    return { imageData: bytesToBase64(bytes), mimeType: canonicalMime, bytes: bytes.byteLength };
}

function decodeDataUrl(rawUrl, maxBytes) {
    const match = /^data:([^;,]+)(;base64)?,(.*)$/su.exec(rawUrl);
    if (!match) throw new TypeError('Invalid image data URL.');
    const mimeType = match[1].toLowerCase();
    let bytes;
    try {
        if (match[2]) bytes = base64ToBytes(match[3], maxBytes);
        else {
            // Percent decoding can expand the string and allocate before the byte
            // cap is checked. Bound the encoded representation first (three UTF-8
            // bytes may be represented by up to nine URI characters).
            const encoded = match[3];
            if (encoded.length > (maxBytes * 3) + 1024) throw new RangeError('Encoded image payload exceeds the size limit.');
            if (/%(?![0-9A-Fa-f]{2})/u.test(encoded)) throw new TypeError('Invalid image data URL encoding.');
            bytes = new TextEncoder().encode(decodeURIComponent(encoded));
        }
    } catch (error) {
        if (error instanceof URIError) throw new TypeError('Invalid image data URL encoding.');
        throw error;
    }
    return validate(bytes, mimeType, maxBytes);
}

export async function decodeGenerationArtifact(input, { signal, fetchImpl, maxBytes = DEFAULT_MAX_BYTES, downloadLimits = {} } = {}) {
    throwIfAborted(signal);
    if (typeof input === 'string') {
        if (input.startsWith('data:')) return decodeDataUrl(input, maxBytes);
        const downloaded = await downloadImageData(input, { signal, fetchImpl, maxBytes, ...downloadLimits });
        throwIfAborted(signal);
        return validate(base64ToBytes(downloaded.imageData, maxBytes), downloaded.mimeType, maxBytes);
    }
    const inline = input?.inlineData || input;
    const encoded = inline?.b64_json ?? inline?.data ?? inline?.imageData;
    if (typeof encoded !== 'string') throw new TypeError('Provider response did not include an image artifact.');
    throwIfAborted(signal);
    return validate(base64ToBytes(encoded, maxBytes), String(inline.mimeType || 'image/png').toLowerCase(), maxBytes);
}

export const ARTIFACT_LIMITS = Object.freeze({ maxBytes: DEFAULT_MAX_BYTES });
