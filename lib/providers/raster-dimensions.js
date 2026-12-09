const match = (b, offset, values) => values.every((v, i) => b[offset + i] === v);
const be16 = (b, i) => b[i] * 256 + b[i + 1];
const be32 = (b, i) => b[i] * 16777216 + b[i + 1] * 65536 + b[i + 2] * 256 + b[i + 3];
const le16 = (b, i) => b[i] + b[i + 1] * 256;
const le24 = (b, i) => b[i] + b[i + 1] * 256 + b[i + 2] * 65536;
const le32 = (b, i) => le24(b, i) + b[i + 3] * 16777216;
const dimensions = (width, height) => Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width <= 100000 && height <= 100000 ? { width, height } : null;
const sof = marker => (marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf);
/** Read bounded header metadata from validated bytes; this is not a pixel decoder. */
export function readRasterDimensions(b, mimeType) {
    if (!(b instanceof Uint8Array)) return null;
    if (mimeType === 'image/png') {
        if (b.length < 33 || !match(b,0,[137,80,78,71,13,10,26,10]) || be32(b,8) !== 13 || !match(b,12,[73,72,68,82])) return null;
        return dimensions(be32(b,16),be32(b,20));
    }
    if (mimeType === 'image/gif') {
        if (b.length < 13 || !(match(b,0,[71,73,70,56,55,97]) || match(b,0,[71,73,70,56,57,97]))) return null;
        return dimensions(le16(b,6),le16(b,8));
    }
    if (mimeType === 'image/jpeg') {
        if (b.length < 4 || !match(b,0,[255,216])) return null;
        let i = 2;
        while (i < b.length) {
            if (b[i++] !== 255) return null;
            while (i < b.length && b[i] === 255) i++;
            if (i >= b.length) return null;
            const marker = b[i++];
            if (marker === 0 || marker === 0xd8 || marker === 0xd9 || marker === 0xda) return null;
            if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
            if (i + 2 > b.length) return null;
            const length = be16(b,i);
            if (length < 2 || i + length > b.length) return null;
            if (sof(marker)) {
                if (length < 8 || length !== 8 + 3 * b[i+7] || b[i+7] === 0) return null;
                return dimensions(be16(b,i+5),be16(b,i+3));
            }
            i += length;
        }
        return null;
    }
    if (mimeType === 'image/webp') {
        if (b.length < 20 || !match(b,0,[82,73,70,70]) || !match(b,8,[87,69,66,80])) return null;
        const riff = le32(b,4), size = le32(b,16);
        if (riff < 12 || riff + 8 > b.length || 20 + size > riff + 8) return null;
        if (match(b,12,[86,80,56,88]) && size === 10 && b.length >= 30) return dimensions(le24(b,24)+1,le24(b,27)+1);
        if (match(b,12,[86,80,56,76]) && size >= 5 && b[20] === 47) {
            const bits = le32(b,21); if (bits >>> 29) return null;
            return dimensions((bits & 0x3fff)+1,((bits >>> 14) & 0x3fff)+1);
        }
        if (match(b,12,[86,80,56,32]) && size >= 10 && !(b[20] & 1) && match(b,23,[157,1,42])) return dimensions(le16(b,26)&0x3fff,le16(b,28)&0x3fff);
    }
    return null;
}
