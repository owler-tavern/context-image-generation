import { readRasterDimensions } from './raster-dimensions.js';
import { canonicalRasterMime } from './raster-image.js';

const tag = (bytes, offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

function completePng(bytes, view, dimensions) {
    if (!dimensions) return false;
    let imageData = false;
    for (let offset = 33; offset + 12 <= bytes.length;) {
        const size = view.getUint32(offset);
        const end = offset + size + 12; // length, type, payload and CRC
        if (end > bytes.length) return false;
        const type = tag(bytes, offset + 4);
        if (type === 'IDAT' && size > 0) imageData = true;
        if (type === 'IEND') return imageData && size === 0 && end === bytes.length;
        offset = end;
    }
    return false;
}

function completeJpeg(bytes, view, dimensions) {
    if (!dimensions) return false;
    let offset = 2;
    let inScan = false;
    let scanStart = 0;
    let imageData = false;
    while (offset < bytes.length) {
        if (inScan) {
            const markerStart = bytes.indexOf(0xff, offset);
            if (markerStart < 0) return false;
            offset = markerStart;
            if (offset > scanStart) imageData = true;
        }
        if (bytes[offset++] !== 0xff) return false;
        while (bytes[offset] === 0xff) offset++;
        const marker = bytes[offset++];
        if (inScan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
        inScan = false;
        if (marker === 0xd9) return imageData;
        if (marker === 0x01) continue;
        if (!marker || marker === 0xd8 || offset + 2 > bytes.length) return false;
        const size = view.getUint16(offset);
        if (size < 2 || offset + size > bytes.length) return false;
        if (marker === 0xda) {
            // The scan header has one pair of selector bytes per component.
            const components = bytes[offset + 2];
            if (!components || size !== 6 + 2 * components) return false;
            inScan = true;
            scanStart = offset + size;
        }
        offset += size;
    }
    return false;
}

function gifColorTableSize(flags) {
    return flags & 0x80 ? 3 * (2 ** ((flags & 7) + 1)) : 0;
}

function gifSubBlocksEnd(bytes, offset) {
    while (offset < bytes.length) {
        const size = bytes[offset++];
        if (!size) return offset;
        offset += size;
    }
    return -1;
}

function completeGif(bytes, dimensions) {
    if (!dimensions) return false;
    let offset = 13 + gifColorTableSize(bytes[10]);
    let imageData = false;
    while (offset < bytes.length) {
        const type = bytes[offset++];
        if (type === 0x3b) return imageData;
        if (type === 0x21) {
            offset = gifSubBlocksEnd(bytes, offset + 1); // skip the extension label
        } else if (type === 0x2c && offset + 9 < bytes.length) {
            const data = offset + 9 + gifColorTableSize(bytes[offset + 8]);
            if (bytes[data] < 2 || bytes[data] > 8 || !bytes[data + 1]) return false;
            offset = gifSubBlocksEnd(bytes, data + 1);
            imageData = true;
        } else return false;
        if (offset < 0) return false;
    }
    return false;
}

function webpImageChunk(bytes, view, type, offset, size) {
    if (type === 'VP8L') return size > 5 && bytes[offset] === 0x2f && !(bytes[offset + 4] & 0xe0);
    if (type !== 'VP8 ' || size <= 10 || view.getUint16(offset + 3) !== 0x9d01 || bytes[offset + 5] !== 0x2a) return false;
    const frameTag = bytes[offset] + 256 * bytes[offset + 1] + 65536 * bytes[offset + 2];
    const firstPartitionSize = frameTag >>> 5;
    return !(frameTag & 1) && firstPartitionSize > 0 && 10 + firstPartitionSize <= size
        && Boolean(view.getUint16(offset + 6, true) & 0x3fff) && Boolean(view.getUint16(offset + 8, true) & 0x3fff);
}

function webpChunksContainImage(bytes, view, offset, end, allowFrames) {
    let imageData = false;
    while (offset + 8 <= end) {
        const type = tag(bytes, offset);
        const size = view.getUint32(offset + 4, true);
        const data = offset + 8;
        const next = data + size + (size % 2);
        if (next > end) return false;
        if (type === 'VP8 ' || type === 'VP8L') {
            if (!webpImageChunk(bytes, view, type, data, size)) return false;
            imageData = true;
        } else if (type === 'ANMF' && allowFrames) {
            if (size < 16 || !webpChunksContainImage(bytes, view, data + 16, data + size, false)) return false;
            imageData = true;
        }
        offset = next;
    }
    return imageData && offset === end;
}

function completeWebp(bytes, view) {
    const end = view.getUint32(4, true) + 8;
    return end === bytes.length && webpChunksContainImage(bytes, view, 12, end, true);
}

function bmffBox(view, offset, limit) {
    if (offset + 8 > limit) return null;
    let headerSize = 8;
    let size = view.getUint32(offset);
    if (size === 1) {
        headerSize = 16;
        // Artifact caps are below 4 GiB, so a nonzero high word cannot fit.
        if (offset + headerSize > limit || view.getUint32(offset + 8) !== 0) return null;
        size = view.getUint32(offset + 12);
    } else if (size === 0) size = limit - offset;
    const end = offset + size;
    return size >= headerSize && end <= limit ? { data: offset + headerSize, end } : null;
}

function completeAvif(bytes, view) {
    let metadata = false;
    let imageData = false;
    for (let offset = 0; offset < bytes.length;) {
        const box = bmffBox(view, offset, bytes.length);
        if (!box) return false;
        const type = tag(bytes, offset + 4);
        if (type === 'meta') {
            metadata = box.data + 4 < box.end;
            // HEIF may store item bytes in the metadata rather than a top-level mdat.
            for (let child = box.data + 4; child < box.end;) {
                const entry = bmffBox(view, child, box.end);
                if (!entry) return false;
                if (tag(bytes, child + 4) === 'idat' && entry.data < entry.end) imageData = true;
                child = entry.end;
            }
        }
        if (type === 'moov' && box.data < box.end) metadata = true;
        if (type === 'mdat' && box.data < box.end) imageData = true;
        offset = box.end;
    }
    return metadata && imageData;
}

/** Check complete raster container structure without allocating decoded pixels. */
export function describeRasterArtifact(bytes, declaredMime) {
    const mimeType = canonicalRasterMime(bytes, declaredMime);
    const dimensions = readRasterDimensions(bytes, mimeType);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const complete = {
        'image/png': () => completePng(bytes, view, dimensions),
        'image/jpeg': () => completeJpeg(bytes, view, dimensions),
        'image/gif': () => completeGif(bytes, dimensions),
        'image/webp': () => completeWebp(bytes, view),
        'image/avif': () => completeAvif(bytes, view),
    }[mimeType]();
    if (!complete) throw Object.assign(new TypeError('Truncated or invalid raster image.'), { code: 'INVALID_RASTER_ARTIFACT' });
    return { mimeType, ...(dimensions || {}) };
}
