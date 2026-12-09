import { canonicalRasterMime } from '../providers/raster-image.js';
const text = (v, n = 256) => typeof v === 'string' ? v.slice(0, n) : '';
function encode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}
const copy = refs => refs.map(({ bytes, ...ref }) => bytes ? { ...ref, imageData: encode(bytes) } : { ...ref });
/** In-memory completed-request previews. maxBytes bounds binary payload, not total JS heap. */
export function createReferencePreviewCache({ now = Date.now, maxEntries = 8, maxBytes = 8 * 1024 * 1024, idleMs = 600000, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    if (![now, setTimer, clearTimer].every(v => typeof v === 'function') || ![maxEntries, maxBytes, idleMs].every(v => Number.isSafeInteger(v) && v > 0)) throw new TypeError('Invalid reference preview cache configuration.');
    const entries = new Map(), listeners = new Set();
    let bytes = 0, disposed = false, timer = null;
    const notify = (id, reason) => { for (const listener of [...listeners]) { try { listener({ id, reason }); } catch { /* A subscriber cannot break cache cleanup. */ } } };
    const cancelTimer = () => { if (timer !== null) { clearTimer(timer); timer = null; } };
    const removeEntry = (id, reason) => { const entry = entries.get(id); if (!entry) return false; bytes -= entry.bytes; entries.delete(id); if (reason) notify(id, reason); return true; };
    const expire = time => { for (const [id, entry] of entries) if (time - entry.touched >= idleMs) removeEntry(id, 'expired'); };
    const schedule = () => {
        cancelTimer(); if (disposed || !entries.size) return;
        let deadline = Infinity; for (const entry of entries.values()) deadline = Math.min(deadline, entry.touched + idleMs);
        timer = setTimer(() => { timer = null; if (disposed) return; expire(now()); schedule(); }, Math.max(0, deadline - now()));
        timer?.unref?.();
    };
    const read = (id, touch) => {
        if (disposed) return null;
        const time = now(); expire(time);
        const entry = entries.get(id);
        if (entry && touch) { entry.touched = time; entries.delete(id); entries.set(id, entry); }
        schedule(); return entry ? copy(entry.references) : null;
    };
    return Object.freeze({
        put(id, input) {
            if (disposed) throw new Error('Reference preview cache is disposed.');
            if (typeof id !== 'string' || !id || id.length > 256 || !Array.isArray(input)) throw new TypeError('Invalid reference preview entry.');
            const time = now(); expire(time); const replaced = removeEntry(id);
            let retained = 0;
            const references = input.slice(0, 16).map(source => {
                const descriptor = { id: text(source?.id), role: text(source?.role, 40), label: text(source?.label), mimeType: '' };
                const unavailable = reason => ({ ...descriptor, available: false, reason });
                const data = source?.imageData;
                if (typeof data !== 'string' || !data) return unavailable('missing');
                if (data.length > Math.ceil(maxBytes / 3) * 4) return unavailable('too-large');
                if (data.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(data)) return unavailable('invalid');
                const size = data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
                if (size > maxBytes || size > maxBytes - retained) return unavailable('too-large');
                try {
                    const binary = atob(data); if (btoa(binary) !== data) return unavailable('invalid');
                    const raster = Uint8Array.from(binary, c => c.charCodeAt(0));
                    const mimeType = canonicalRasterMime(raster, source?.mimeType); retained += size;
                    return { ...descriptor, mimeType, bytes: raster, available: true };
                } catch { return unavailable('invalid'); }
            });
            while (entries.size && (entries.size >= maxEntries || bytes + retained > maxBytes)) removeEntry(entries.keys().next().value, 'evicted');
            entries.set(id, { references, bytes: retained, touched: time }); bytes += retained;
            schedule(); notify(id, replaced ? 'updated' : 'added'); return copy(references);
        },
        get(id) { return read(id, true); }, peek(id) { return read(id, false); },
        remove(id) { if (disposed) return false; expire(now()); const removed = removeEntry(id, 'removed'); schedule(); return removed; },
        clear() { if (disposed) return; for (const id of [...entries.keys()]) removeEntry(id, 'cleared'); schedule(); },
        dispose() { if (disposed) return; disposed = true; cancelTimer(); for (const id of [...entries.keys()]) removeEntry(id, 'disposed'); listeners.clear(); },
        stats() { if (!disposed) { expire(now()); schedule(); } return { entries: entries.size, bytes }; },
        subscribe(listener) { if (typeof listener !== 'function') throw new TypeError('Invalid reference preview listener.'); if (disposed) return () => {}; listeners.add(listener); return () => listeners.delete(listener); },
    });
}
