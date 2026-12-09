/** Helpers for retained scene records. A scoped key never relies on chat filename alone. */
function safeComponent(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= 1024
        && !/[\x00-\x1f\x7f\\/]/.test(value) && value !== '.' && value !== '..';
}

export function scenePendingRecordKey(entry) {
    const target = entry?.target;
    const body = target?.requestBody;
    if (!body || typeof body !== 'object' || Array.isArray(body) || !safeComponent(entry?.chatId) || target?.chatId !== entry.chatId) return null;
    const group = target.groupId != null && target.groupId !== '';
    if (group && !safeComponent(target.groupId)) return null;
    const keys = group ? ['id'] : ['avatar_url', 'file_name'];
    if (Object.keys(body).length !== keys.length || !keys.every(key => Object.hasOwn(body, key) && safeComponent(body[key]))) return null;
    if ((group ? body.id : body.file_name) !== entry.chatId) return null;
    return `scene:${JSON.stringify(group ? ['group', target.groupId, body.id] : ['character', body.avatar_url, body.file_name])}`;
}

function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
    return JSON.stringify(value === undefined ? null : value);
}

function records(store) {
    const pending = store?.pending;
    return pending && typeof pending === 'object' && !Array.isArray(pending) ? pending : {};
}

export function findScenePendingRecord(store, expected) {
    const scoped = scenePendingRecordKey(expected);
    if (!scoped) return null;
    const pending = records(store);
    // A scoped record is authoritative; an older legacy record cannot supersede it.
    if (Object.hasOwn(pending, scoped)) return canonical(pending[scoped]) === canonical(expected) ? { key: scoped, entry: pending[scoped] } : null;
    const key = expected.chatId;
    if (Object.hasOwn(pending, key) && canonical(pending[key]) === canonical(expected)) return { key, entry: pending[key] };
    return null;
}

/** Return null on invalid identity or failed comparison; never change the supplied store. */
export function queueScenePendingRecord(store, entry, expected) {
    const key = scenePendingRecordKey(entry);
    if (!key) return null;
    const pending = records(store);
    let found = null;
    if (expected !== undefined) {
        if (scenePendingRecordKey(expected) !== key) return null;
        found = findScenePendingRecord(store, expected);
        if (!found || (found.key !== key && Object.hasOwn(pending, key))) return null;
    }
    const next = { ...pending };
    if (found && found.key !== key) delete next[found.key];
    next[key] = structuredClone(entry);
    return { schema: 1, pending: next };
}

/** Remove only the precise record read by the caller. */
export function removeScenePendingRecord(store, expected) {
    const found = findScenePendingRecord(store, expected);
    if (!found) return null;
    const pending = { ...records(store) };
    delete pending[found.key];
    return { schema: 1, pending };
}
