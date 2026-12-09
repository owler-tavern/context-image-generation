import { readRasterDimensions } from './raster-dimensions.js';
import { readProviderResponseBytes } from './http-response.js';
import { canonicalRasterMime } from './raster-image.js';
import { validateReturnedImageUrl } from './returned-image-url.js';

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_REDIRECTS = 3;

function abortError() {
    return Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
}

function throwIfAborted(signal) {
    if (signal?.aborted) throw abortError();
}

function bytesToBase64(bytes) {
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

function headerValue(headers, name) {
    return typeof headers?.get === 'function' ? headers.get(name) || '' : headers?.[name] || '';
}

function awaitWithAbort(promise, signal) {
    if (signal?.aborted) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
        const onAbort = () => { signal?.removeEventListener('abort', onAbort); reject(abortError()); };
        signal?.addEventListener('abort', onAbort, { once: true });
        Promise.resolve(promise).then(value => {
            signal?.removeEventListener('abort', onAbort);
            if (signal?.aborted) { discardBody(value); reject(abortError()); return; }
            resolve(value);
        }, error => {
            signal?.removeEventListener('abort', onAbort);
            reject(error);
        });
    });
}

// Do not await cancellation: a rejecting or stuck stream must not hide the
// actual failure or prevent an explicit Cancel from returning to the user.
function discardBody(response) {
    try { Promise.resolve(response?.body?.cancel?.()).catch(() => {}); } catch { /* Best effort. */ }
}

/** Download an untrusted provider image. Configured gateway URLs use a separate policy. */
export async function downloadImageData(rawUrl, {
    fetchImpl = fetch,
    signal,
    maxBytes = DEFAULT_MAX_BYTES,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
} = {}) {
    throwIfAborted(signal);
    if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new TypeError('A valid image size limit is required.');
    if (!Number.isSafeInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 10) throw new TypeError('A valid image redirect limit is required.');
    let currentUrl = validateReturnedImageUrl(rawUrl);
    // No timer here: generation, including its download, ends on explicit
    // cancellation or a settled operation. Discovery has its own bounded timeout.
    for (let redirectCount = 0; ; redirectCount += 1) {
        throwIfAborted(signal);
        const response = await awaitWithAbort(fetchImpl(currentUrl.toString(), {
            method: 'GET', redirect: 'manual', signal,
            credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        }), signal);
        try {
            throwIfAborted(signal);
            if (response?.redirected || response?.type === 'opaqueredirect') throw new TypeError('Image redirect destination could not be validated.');
            const status = Number(response?.status) || 0;
            if ([301, 302, 303, 307, 308].includes(status)) {
                if (redirectCount >= maxRedirects) throw new RangeError('Image redirect limit exceeded.');
                const location = headerValue(response.headers, 'location');
                if (!location) throw new TypeError('Image redirect did not include a location.');
                // Validate BEFORE the next network operation, including URL
                // normalization and relative redirects against the current URL.
                currentUrl = validateReturnedImageUrl(location, currentUrl);
                discardBody(response);
                continue;
            }
            if (!response?.ok) throw new Error(`Failed to download generated image: HTTP ${status}`);
            const declaredMime = headerValue(response.headers, 'content-type').split(';', 1)[0].trim().toLowerCase();
            if (!['', 'application/octet-stream', 'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp', 'image/avif'].includes(declaredMime)) throw new TypeError('Unsupported image MIME type; supported raster image content is required.');
            const contentLength = Number(headerValue(response.headers, 'content-length'));
            if (Number.isFinite(contentLength) && contentLength > maxBytes) throw new RangeError('Image exceeds the size limit.');
            const bytes = await readProviderResponseBytes(response, maxBytes, signal);
            throwIfAborted(signal);
            const mimeType = canonicalRasterMime(bytes, declaredMime);
            return { imageData: bytesToBase64(bytes), mimeType, bytes: bytes.byteLength, ...(readRasterDimensions(bytes, mimeType) || {}) };
        } catch (error) {
            discardBody(response);
            throw error;
        }
    }
}

export const SAFE_IMAGE_DOWNLOAD_LIMITS = Object.freeze({ maxBytes: DEFAULT_MAX_BYTES, maxRedirects: DEFAULT_MAX_REDIRECTS });
