import { ARTIFACT_LIMITS, decodeGenerationArtifact } from '../providers/artifact-decoder.js';
import { readProviderResponseBytes } from '../providers/http-response.js';
import { canonicalRasterMime } from '../providers/raster-image.js';

function abortError() { return Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }); }
function checkAbort(signal) { if (signal?.aborted) throw abortError(); }

// Decode repeatedly before URL normalization so encoded traversal cannot be
// hidden by a browser or server decoding a path more than once.
function decoded(value) {
    let current = value;
    for (let i = 0; i < 8; i += 1) {
        if (!/%[0-9a-f]{2}/iu.test(current)) return current;
        let next;
        // A decoded %25 may be a literal percent. Preserve lone percent signs
        // while continuing to decode any remaining escape sequences.
        try { next = decodeURIComponent(current.replace(/%(?![0-9a-f]{2})/giu, '%25')); } catch { throw new TypeError('Invalid host image URL encoding.'); }
        if (next === current) return current;
        current = next;
    }
    throw new TypeError('Excessively encoded host image URL.');
}
function safeSegment(value) {
    const s = decoded(value);
    return s && s !== '.' && s !== '..' && !/[\\/\x00-\x1f\x7f]/u.test(s);
}

export function validateHostImageUrl(source, { kind, baseUrl = globalThis.location?.href } = {}) {
    if (!['gallery', 'avatar'].includes(kind) || typeof source !== 'string' || !source || source.trim() !== source || !baseUrl) throw new TypeError('Invalid host image URL.');
    if (/%(?![0-9a-f]{2})/iu.test(source)) throw new TypeError('Invalid host image URL encoding.');
    if (/[\\\x00-\x1f\x7f]/u.test(source) || source.startsWith('//') || /^[a-z][a-z\d+.-]*:/iu.test(source)) {
        // Absolute same-origin HTTP(S) URLs are allowed, but never credentials.
        if (!/^https?:\/\//iu.test(source) || /[\\\x00-\x1f\x7f]/u.test(source)) throw new TypeError('Invalid host image URL.');
    }
    const base = new URL(baseUrl);
    const url = new URL(source, base);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== base.origin || url.username || url.password || url.hash || source.includes('#')) throw new TypeError('Host image URL must be same-origin.');
    // Inspect the original path, before URL() resolves dot segments.
    const raw = source.replace(/^https?:\/\/[^/]+/iu, '').split(/[?#]/u, 1)[0];
    const segments = raw.split('/');
    if (segments.some((part, i) => part && !safeSegment(part))) throw new TypeError('Invalid host image path.');
    const path = url.pathname.split('/');
    const validPath = kind === 'gallery'
        ? decoded(path[1]) === 'user' && decoded(path[2]) === 'images' && path.length >= 4 && path.slice(3).every(safeSegment)
        : ((decoded(path[1]) === 'characters' || decoded(path[1]) === 'User Avatars') && path.length === 3 && safeSegment(path[2]));
    if (validPath && !url.search && !source.includes('?')) return url;
    if (kind === 'avatar' && url.pathname === '/thumbnail') {
        const params = url.searchParams;
        if ([...params.keys()].length === 2 && params.getAll('type').length === 1 && params.get('type') === 'avatar'
            && params.getAll('file').length === 1 && safeSegment(params.get('file'))) return url;
    }
    throw new TypeError('Unsupported host image path.');
}

export async function decodeInlineHostImage(source, { signal } = {}) {
    checkAbort(signal);
    const input = typeof source === 'string' ? (source.startsWith('data:') ? source : { imageData: source }) : source;
    const { imageData, mimeType } = await decodeGenerationArtifact(input, { signal, maxBytes: ARTIFACT_LIMITS.maxBytes });
    return { imageData, mimeType };
}

function base64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}
function discard(response) { try { Promise.resolve(response?.body?.cancel?.()).catch(() => {}); } catch { /* best effort */ } }
function waitForFetch(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
        const onAbort = () => { signal.removeEventListener('abort', onAbort); reject(abortError()); };
        signal.addEventListener('abort', onAbort, { once: true });
        Promise.resolve(promise).then(response => { signal.removeEventListener('abort', onAbort); if (signal.aborted) { discard(response); reject(abortError()); } else resolve(response); }, error => { signal.removeEventListener('abort', onAbort); reject(error); });
    });
}

export async function readHostImage(source, { kind, signal, fetchImpl = globalThis.fetch, baseUrl } = {}) {
    checkAbort(signal);
    if (!['gallery', 'avatar'].includes(kind)) throw new TypeError('Invalid host image kind.');
    if (typeof source !== 'string' || source.startsWith('data:')) return decodeInlineHostImage(source, { signal });
    const url = validateHostImageUrl(source, { kind, baseUrl });
    const response = await waitForFetch(fetchImpl(url.href, { method: 'GET', redirect: 'manual', signal, credentials: 'same-origin', cache: 'no-store' }), signal);
    try {
        checkAbort(signal);
        if (response?.redirected || ['opaqueredirect', 'opaque'].includes(response?.type) || !response?.ok || response.status >= 300) throw new TypeError('Host image response was rejected.');
        const mime = (response.headers?.get?.('content-type') || '').split(';', 1)[0].trim().toLowerCase();
        if (!['', 'application/octet-stream', 'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp', 'image/avif'].includes(mime)) throw new TypeError('Unsupported image MIME type.');
        const length = Number(response.headers?.get?.('content-length'));
        if (Number.isFinite(length) && length > ARTIFACT_LIMITS.maxBytes) throw new RangeError('Image exceeds the size limit.');
        const bytes = await readProviderResponseBytes(response, ARTIFACT_LIMITS.maxBytes, signal);
        checkAbort(signal);
        return { imageData: base64(bytes), mimeType: canonicalRasterMime(bytes, mime) };
    } catch (error) { discard(response); throw error; }
}
