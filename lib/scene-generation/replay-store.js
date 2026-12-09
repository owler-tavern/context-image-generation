// Session-only replay data. Callers must provide SHA-256 fingerprints of the
// materialized reference bytes, never the bytes themselves.
const HASH = /^[a-f0-9]{64}$/i;
const text = (value, limit = 1024) => {
    if (typeof value !== 'string') return '';
    if (value.length > limit || /data:[^\s"']+/i.test(value) || /<[^>]*>/.test(value)) throw new TypeError('Replay field is not safe or exceeds its limit');
    return value;
};
const hash = (value) => typeof value === 'string' && HASH.test(value) ? value.toLowerCase() : '';
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const scalar = (value) => typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) ? value : text(value, 256);
const keys = (value, allowed) => Object.fromEntries(allowed.filter((key) => Object.hasOwn(object(value), key)).map((key) => [key, scalar(value[key])]));

export { fingerprintReplayBytes } from './replay-fingerprint.js';

export function createReplayDescriptor(input = {}) {
    if (typeof input.scene !== 'string' || input.scene.length > 102400 || /data:[^\s"']+/i.test(input.scene) || /<[^>]*>/.test(input.scene)) throw new TypeError('Replay requires a cleaned, bounded scene');
    if (Array.isArray(input.references) && input.references.length > 64) throw new RangeError('Too many replay references');
    const source = input.source === 'wand' || input.source === 'slash' ? input.source : '';
    if (!source) throw new TypeError('Replay source must be wand or slash');
    const target = object(input.target);
    const route = object(input.route);
    const references = Array.isArray(input.references) ? input.references : [];
    return {
        source,
        scene: input.scene,
        instructionFingerprint: hash(input.instructionFingerprint),
        options: keys(input.options, ['aspectRatio', 'imageSize', 'quality', 'style', 'seed', 'width', 'height', 'steps', 'guidanceScale', 'negativePrompt', 'thinkingLevel', 'useGoogleSearch']),
        route: keys(route, ['connectionId', 'providerId', 'modelId', 'transportId', 'revision']),
        target: { ...keys(target, ['chatId', 'messageId']), messageFingerprint: /^v1-[a-f0-9]{8}$/.test(target.messageFingerprint || '') ? target.messageFingerprint : '' },
        references: references.slice(0, 64).map((reference) => ({
            ...keys(reference, ['id', 'role', 'assetId', 'identityId', 'source', 'mimeType']),
            fingerprint: hash(reference?.fingerprint),
        })),
    };
}

export function compareReplayDescriptor(original, current) {
    const a = createReplayDescriptor(original);
    const b = createReplayDescriptor(current);
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    if (a.route.revision == null || a.route.revision === '' || b.route.revision == null || b.route.revision === '' || !same(a.route, b.route)) return { matches: false, reason: 'route' };
    if (a.source !== b.source || a.target.chatId == null || a.target.chatId === '' || b.target.chatId == null || b.target.chatId === '' ||
        (a.source === 'wand' && (a.target.messageId == null || a.target.messageId === '' || b.target.messageId == null || b.target.messageId === '' || !a.target.messageFingerprint || !b.target.messageFingerprint)) ||
        !same(a.target, b.target)) return { matches: false, reason: 'target' };
    if (a.references.some((ref) => !ref.fingerprint) || b.references.some((ref) => !ref.fingerprint) || !same(a.references, b.references)) return { matches: false, reason: 'references' };
    if (!a.instructionFingerprint || !b.instructionFingerprint || a.instructionFingerprint !== b.instructionFingerprint || a.scene !== b.scene || !same(a.options, b.options)) return { matches: false, reason: 'settings' };
    return { matches: true, reason: null };
}

export function createReplayStore({ now = Date.now, maxEntries = 32, idleMs = 30 * 60 * 1000, maxActive = 32 } = {}) {
    if (!Number.isInteger(maxEntries) || maxEntries < 0 || maxEntries > 32 || !Number.isFinite(idleMs) || idleMs < 0 || idleMs > 30 * 60 * 1000 || !Number.isInteger(maxActive) || maxActive < 1 || maxActive > 32) throw new RangeError('Invalid replay store bounds');
    const active = new Map();
    const completed = new Map();
    let disposed = false;
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const assertOpen = () => { if (disposed) throw new Error('Replay store disposed'); };
    const prune = () => {
        const time = now();
        for (const [id, entry] of completed) if (time - entry.touched >= idleMs) completed.delete(id);
    };
    return Object.freeze({
        begin(id, descriptor) {
            assertOpen();
            if (typeof id !== 'string' || !id || id.length > 256) throw new TypeError('Replay id required');
            prune();
            if (active.has(id) || completed.has(id)) throw new Error('Replay id already exists');
            if (active.size >= maxActive) throw new Error('Replay active capacity reached');
            active.set(id, createReplayDescriptor(descriptor));
        },
        complete(id) {
            assertOpen();
            if (!active.has(id)) return false;
            const descriptor = active.get(id);
            active.delete(id);
            prune();
            if (maxEntries) {
                completed.set(id, { descriptor, touched: now() });
                while (completed.size > maxEntries) completed.delete(completed.keys().next().value);
            }
            return true;
        },
        get(id) {
            assertOpen(); prune();
            if (active.has(id)) return clone(active.get(id));
            const entry = completed.get(id);
            if (!entry) return null;
            completed.delete(id); entry.touched = now(); completed.set(id, entry);
            return clone(entry.descriptor);
        },
        peek(id) {
            assertOpen(); prune();
            const entry = active.get(id) || completed.get(id)?.descriptor;
            return entry ? clone(entry) : null;
        },
        remove(id) { assertOpen(); return active.delete(id) || completed.delete(id); },
        clear() { assertOpen(); active.clear(); completed.clear(); },
        dispose() { active.clear(); completed.clear(); disposed = true; },
        list() {
            assertOpen(); prune();
            return [...active.keys()].map((id) => ({ id, active: true })).concat([...completed.keys()].map((id) => ({ id, active: false })));
        },
    });
}
