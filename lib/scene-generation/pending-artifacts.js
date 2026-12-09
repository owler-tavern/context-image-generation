const MIB = 1024 * 1024;
const MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const MIME_ALLOWANCE = 2 * Math.max(...[...MIMES].map(m => m.length));
const PATH_ALLOWANCE = 2 * 2048;
const STATES = new Set(['reserved', 'ready', 'saving', 'save-indeterminate', 'failed']);
const capacityError = () => Object.assign(new Error('Pending image capacity is full.'), {
    code: 'PENDING_ARTIFACT_CAPACITY',
    userMessage: 'Save, download, or dismiss a pending image before generating another.',
});
const validSize = value => Number.isSafeInteger(value) && value > 0;
const clone = value => JSON.parse(JSON.stringify(value));
function artifactId() {
    if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
    // randomUUID is restricted to secure contexts; getRandomValues also works
    // in an HTTP host tab and still provides cryptographically random IDs.
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// This is a conservative cache accounting budget, not a cap on process heap usage.
export function createPendingArtifactStore({ maxEntries = 4, maxBytes = 96 * MIB, maxMetadataBytes = 64 * 1024, idFactory = artifactId } = {}) {
    if (![maxEntries, maxBytes, maxMetadataBytes].every(validSize) || typeof idFactory !== 'function') throw new TypeError('Invalid pending artifact store configuration.');
    const entries = new Map();
    const listeners = new Set();
    let used = 0;
    const view = entry => ({ id: entry.id, state: entry.state, ...(entry.filePath ? { filePath: entry.filePath } : {}) });
    const notify = () => {
        for (const fn of [...listeners]) {
            try { fn([...entries.values()].map(view)); } catch { /* A subscriber cannot roll back an ownership change. */ }
        }
    };
    const requireEntry = id => {
        const entry = entries.get(id);
        if (!entry) throw new Error('Unknown pending artifact.');
        return entry;
    };
    const remove = id => {
        const entry = entries.get(id);
        if (!entry) return false;
        used -= entry.bytes;
        entries.delete(id);
        notify();
        return true;
    };
    return {
        reserve({ maxImageBytes = 32 * MIB, metadata = {} } = {}) {
            if (!validSize(maxImageBytes)) throw new TypeError('Invalid image size bound.');
            let serialized;
            try { serialized = JSON.stringify(metadata); } catch { throw new TypeError('Invalid pending artifact metadata.'); }
            if (typeof serialized !== 'string' || serialized.length * 2 > maxMetadataBytes) throw new TypeError('Invalid pending artifact metadata.');
            const copied = JSON.parse(serialized);
            const bytes = 2 * Math.ceil(maxImageBytes / 3) * 4 + MIME_ALLOWANCE + maxMetadataBytes + PATH_ALLOWANCE;
            if (!Number.isSafeInteger(bytes) || entries.size >= maxEntries || bytes > maxBytes - used) throw capacityError();
            const id = idFactory();
            if (typeof id !== 'string' || !id || entries.has(id)) throw new Error('Invalid pending artifact identifier.');
            entries.set(id, { id, state: 'reserved', maxImageBytes, metadata: copied, metadataBytes: serialized.length * 2, bytes });
            used += bytes;
            notify();
            return id;
        },
        retain(id, { imageData, mimeType } = {}) {
            const entry = requireEntry(id);
            if (entry.state !== 'reserved' || entry.artifact) throw new Error('Pending artifact cannot be retained in this state.');
            if (typeof imageData !== 'string' || !imageData || imageData.length > Math.ceil(entry.maxImageBytes / 3) * 4
                || imageData.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(imageData) || !MIMES.has(mimeType)) throw new TypeError('Invalid pending image.');
            const padding = imageData.indexOf('=');
            if (padding !== -1 && (padding < imageData.length - 2 || !/^={1,2}$/.test(imageData.slice(padding)))) throw new TypeError('Invalid pending image.');
            const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
            if ((imageData.endsWith('==') && (alphabet.indexOf(imageData.at(-3)) & 15)) || (imageData.endsWith('=') && !imageData.endsWith('==') && (alphabet.indexOf(imageData.at(-2)) & 3))) throw new TypeError('Invalid pending image.');
            const decodedBytes = imageData.length / 4 * 3 - (imageData.endsWith('==') ? 2 : imageData.endsWith('=') ? 1 : 0);
            const bytes = imageData.length * 2 + mimeType.length * 2 + entry.metadataBytes + PATH_ALLOWANCE;
            if (decodedBytes > entry.maxImageBytes || bytes > entry.bytes) throw new RangeError('Pending image exceeds its reservation.');
            used -= entry.bytes - bytes;
            entry.bytes = bytes;
            entry.artifact = { imageData, mimeType };
            entry.state = 'ready';
            notify();
        },
        getArtifact(id) { const artifact = entries.get(id)?.artifact; return artifact ? { ...artifact } : null; },
        getMetadata(id) { return clone(requireEntry(id).metadata); },
        list() { return [...entries.values()].map(view); },
        setState(id, state) {
            const entry = requireEntry(id);
            if (!STATES.has(state) || (state === 'reserved' && entry.artifact) || (['ready', 'saving', 'save-indeterminate'].includes(state) && !entry.artifact)) throw new Error('Invalid pending artifact state.');
            entry.state = state;
            notify();
        },
        checkpoint(id, { filePath } = {}) {
            const entry = requireEntry(id);
            if (typeof filePath !== 'string' || !filePath.trim() || filePath.length > 2048) throw new TypeError('Invalid pending artifact path.');
            entry.filePath = filePath;
            notify();
        },
        release(id) { return remove(id); },
        discard(id) {
            const entry = entries.get(id);
            if (!entry) return false;
            if (entry.state === 'saving' || entry.state === 'save-indeterminate') throw new Error('Cannot discard an image while its save is unresolved.');
            return remove(id);
        },
        subscribe(fn) {
            if (typeof fn !== 'function') throw new TypeError('Invalid pending artifact subscriber.');
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        hasRetained() { return [...entries.values()].some(entry => !!entry.artifact); },
        clear() { entries.clear(); used = 0; notify(); },
    };
}
