function abortError() {
    const error = new Error('The operation was aborted.');
    error.name = 'AbortError';
    return error;
}

function readWithAbort(reader, signal) {
    if (!signal) return reader.read();
    if (signal.aborted) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
        const onAbort = () => { signal.removeEventListener('abort', onAbort); reject(abortError()); };
        signal.addEventListener('abort', onAbort, { once: true });
        Promise.resolve().then(() => { if (signal.aborted) throw abortError(); return reader.read(); }).then(value => {
            signal.removeEventListener('abort', onAbort);
            resolve(value);
        }, error => {
            signal.removeEventListener('abort', onAbort);
            reject(error);
        });
    });
}

// Cancellation is best-effort: a stream may reject or never settle its cancel
// promise. Neither case should replace or delay the original read failure.
function cancelReader(reader) {
    try { Promise.resolve(reader.cancel?.()).catch(() => {}); } catch { /* Preserve the original failure. */ }
}

/** Read a response incrementally; never trust Content-Length as the bound. */
export async function readProviderResponseBytes(response, maxBytes, signal) {
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new TypeError('A valid response size limit is required.');
    if (signal?.aborted) throw abortError();
    if (!response?.body?.getReader) throw new TypeError('Bounded provider response stream is required.');
    const reader = response.body.getReader();
    let bytes = new Uint8Array(0);
    let total = 0;
    try {
        while (true) {
            const { done, value } = await readWithAbort(reader, signal);
            if (signal?.aborted) throw abortError();
            if (done) break;
            if (!(value instanceof Uint8Array)) throw new TypeError('Invalid provider response stream chunk.');
            if (value.byteLength > maxBytes - total) throw new RangeError('Provider response exceeds the size limit.');
            if (!value.byteLength) continue;
            const needed = total + value.byteLength;
            if (needed > bytes.length) {
                // Growth is capped; only owned bytes are retained, never the
                // stream's backing buffers or one object per incoming chunk.
                const capacity = Math.min(maxBytes, Math.max(needed, 4096, bytes.length * 2));
                const grown = new Uint8Array(capacity);
                grown.set(bytes.subarray(0, total));
                bytes = grown;
            }
            bytes.set(value, total);
            total = needed;
        }
        return bytes.subarray(0, total);
    } catch (error) {
        cancelReader(reader);
        throw error;
    } finally {
        try { reader.releaseLock?.(); } catch { /* Do not mask the read result. */ }
    }
}
