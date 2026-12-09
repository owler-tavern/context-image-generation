// Only supported raster types may cross the artifact boundary. A matching
// signature never makes an active/unknown declared MIME safe to persist.
export function canonicalRasterMime(bytes, declaredMime) {
    const mime = String(declaredMime || '').trim().toLowerCase();
    if (!['', 'application/octet-stream', 'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp', 'image/avif'].includes(mime)) {
        throw new TypeError('Unsupported image MIME type.');
    }
    const text = (start, end) => String.fromCharCode(...bytes.subarray(start, end));
    if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return 'image/png';
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (['GIF87a', 'GIF89a'].includes(text(0, 6))) return 'image/gif';
    if (bytes.length >= 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
    if (bytes.length >= 16 && text(4, 8) === 'ftyp') {
        // ISO BMFF file-type box: major brand, minor version, compatible brands.
        const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
        if (boxSize >= 16 && boxSize <= bytes.length && boxSize % 4 === 0) {
            if (['avif', 'avis'].includes(text(8, 12))) return 'image/avif';
            for (let offset = 16; offset < boxSize; offset += 4) {
                if (['avif', 'avis'].includes(text(offset, offset + 4))) return 'image/avif';
            }
        }
    }
    throw new TypeError('Unsupported image MIME type or magic bytes.');
}


const RASTER_EXTENSIONS = Object.freeze({
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
});

export function rasterFileExtension(mimeType = 'image/png') {
    if (!Object.hasOwn(RASTER_EXTENSIONS, mimeType)) throw new TypeError('Unsupported image MIME type.');
    return RASTER_EXTENSIONS[mimeType];
}

// Adapters must not discard an active declaration supplied under the other
// supported spelling. Canonical detection still decides the actual raster type.
export function readDeclaredRasterMime(record) {
    const ownString = key => Object.hasOwn(record || {}, key) && typeof record[key] === 'string' ? record[key] : undefined;
    const camel = ownString('mimeType');
    const snake = ownString('mime_type');
    const normalize = value => value.trim().toLowerCase().replace(/^image\/jpg$/, 'image/jpeg');
    if (camel !== undefined && snake !== undefined && normalize(camel) !== normalize(snake)) {
        throw new TypeError('Conflicting image MIME declarations.');
    }
    return camel ?? snake;
}
