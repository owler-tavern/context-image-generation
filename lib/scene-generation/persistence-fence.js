/** Serialize whole-state writes through actual settlement, including readback. */
export function createPersistenceFence() {
    let tail = Promise.resolve();
    return operation => {
        const result = tail.then(operation, operation);
        tail = result.catch(() => undefined);
        return result;
    };
}

export function createKeyedPersistenceFence() {
    const fences = new Map();
    return (key, operation) => {
        if (typeof key !== 'string' || !key) return Promise.reject(new TypeError('A captured persistence key is required.'));
        let entry = fences.get(key);
        if (!entry) { entry = { enqueue: createPersistenceFence(), pending: 0 }; fences.set(key, entry); }
        entry.pending++;
        return entry.enqueue(operation).finally(() => {
            if (--entry.pending === 0 && fences.get(key) === entry) fences.delete(key);
        });
    };
}
