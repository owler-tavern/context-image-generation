export function ownValue(map, key) {
    return map != null && typeof key === 'string' && Object.hasOwn(map, key) ? map[key] : undefined;
}

export function isSafeMapKey(key) {
    return typeof key === 'string' && key.length > 0 && !['__proto__', 'constructor', 'prototype'].includes(key);
}
