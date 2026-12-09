// Only supported raster types may cross the artifact boundary. A matching
// signature never makes an active/unknown declared MIME safe to persist.
export function canonicalRasterMime(bytes, declaredMime) {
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
