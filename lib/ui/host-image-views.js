import { ARTIFACT_LIMITS } from '../providers/artifact-decoder.js';

// Views retain only visible, validated artifacts. Reservations account for the
// largest permissible image before a read starts, including concurrent reads.
export function createHostImageViews({
    read,
    maxBytes = 64 * 1024 * 1024,
    maxEntries = 12,
    maxConcurrent = 2,
    createObjectURL = blob => URL.createObjectURL(blob),
    revokeObjectURL = url => URL.revokeObjectURL(url),
    IntersectionObserverImpl = globalThis.IntersectionObserver,
} = {}) {
    if (typeof read !== 'function' || !Number.isSafeInteger(maxBytes) || maxBytes < 0 || !Number.isSafeInteger(maxEntries) || maxEntries < 0 || !Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1) throw new TypeError('Invalid host image view limits.');
    const entries = new Set();
    const byElement = new Map();
    let usedBytes = 0;
    let active = 0;
    let disposed = false;
    let pumping = false;
    const observer = typeof IntersectionObserverImpl === 'function' ? new IntersectionObserverImpl(changes => {
        for (const change of changes) {
            const entry = byElement.get(change.target);
            if (!entry || entry.forceVisible) continue;
            setVisible(entry, Boolean(change.isIntersecting));
        }
    }) : null;
    function clearSource(entry) {
        if (entry.url) { revokeObjectURL(entry.url); entry.url = null; }
        entry.img.removeAttribute('src');
    }
    function release(entry) {
        entry.generation += 1;
        entry.controller?.abort();
        entry.controller = null;
        clearSource(entry);
        if (entry.reserved) { usedBytes -= entry.reserved; entry.reserved = 0; }
    }
    function setVisible(entry, visible) {
        if (entry.visible === visible) return;
        entry.visible = visible;
        if (!visible) { release(entry); entry.failed = false; }
        pump();
    }
    function remove(entry) {
        if (!entries.delete(entry)) return;
        byElement.delete(entry.img);
        observer?.unobserve(entry.img);
        entry.visible = false;
        release(entry);
        pump();
    }
    function pump() {
        if (pumping || disposed) return;
        pumping = true;
        try {
            for (const entry of [...entries].sort((a, b) => Number(b.forceVisible) - Number(a.forceVisible))) {
                if (active >= maxConcurrent || usedBytes + ARTIFACT_LIMITS.maxBytes > maxBytes || [...entries].filter(candidate => candidate.reserved).length >= maxEntries) break;
                if (!entry.visible || entry.controller || entry.url || entry.failed) continue;
                if (entry.evicted && [...entries].some(candidate => candidate !== entry && candidate.forceVisible && candidate.group !== entry.group)) continue;
                entry.evicted = false;
                entry.reserved = ARTIFACT_LIMITS.maxBytes;
                usedBytes += entry.reserved;
                active += 1;
                const generation = ++entry.generation;
                const controller = new AbortController();
                entry.controller = controller;
                Promise.resolve().then(() => {
                    if (controller.signal.aborted || entry.generation !== generation) throw new Error('Image view was cancelled.');
                    return read(entry.item, { signal: controller.signal });
                }).then(artifact => {
                    if (!entries.has(entry) || !entry.visible || entry.generation !== generation || controller.signal.aborted) return;
                    if (!artifact || typeof artifact.imageData !== 'string' || typeof artifact.mimeType !== 'string') throw new TypeError('Invalid host image artifact.');
                    const encoded = artifact.imageData;
                    if (encoded.length > Math.ceil(ARTIFACT_LIMITS.maxBytes / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/u.test(encoded) || encoded.length % 4 !== 0) throw new TypeError('Invalid host image artifact.');
                    const binary = atob(encoded);
                    if (!binary.length || binary.length > ARTIFACT_LIMITS.maxBytes) throw new RangeError('Invalid host image size.');
                    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
                    const blob = new Blob([bytes], { type: artifact.mimeType });
                    const url = createObjectURL(blob);
                    usedBytes -= entry.reserved - bytes.length;
                    entry.reserved = bytes.length;
                    entry.url = url;
                    entry.img.src = url;
                }).catch(() => {
                    if (entries.has(entry) && entry.generation === generation) {
                        entry.failed = true;
                        release(entry);
                    }
                }).finally(() => {
                    active -= 1;
                    if (entry.generation === generation) entry.controller = null;
                    pump();
                });
            }
        } finally { pumping = false; }
    }
    return {
        bind(img, item, { group = 'gallery', forceVisible = false } = {}) {
            if (disposed) throw new Error('Host image views are disposed.');
            if (!img || typeof img.removeAttribute !== 'function') throw new TypeError('An image element is required.');
            const existing = byElement.get(img);
            if (existing) remove(existing);
            img.removeAttribute('src');
            if (forceVisible) {
                while (usedBytes + ARTIFACT_LIMITS.maxBytes > maxBytes || [...entries].filter(candidate => candidate.reserved).length >= maxEntries) {
                    const victim = [...entries].find(candidate => candidate.group !== group && candidate.reserved);
                    if (!victim) break;
                    release(victim);
                    victim.evicted = true;
                }
            }
            const entry = { img, item, group, forceVisible, visible: Boolean(forceVisible || !observer), generation: 0, controller: null, reserved: 0, url: null, failed: false, evicted: false };
            entries.add(entry);
            byElement.set(img, entry);
            if (!forceVisible) observer?.observe(img);
            pump();
            return () => remove(entry);
        },
        clear(group) {
            for (const entry of [...entries]) if (group === undefined || entry.group === group) remove(entry);
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            for (const entry of [...entries]) remove(entry);
            observer?.disconnect();
        },
    };
}
