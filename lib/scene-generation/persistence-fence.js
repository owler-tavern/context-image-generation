/** Serialize whole-state writes through actual settlement, including readback. */
export function createPersistenceFence() {
    let tail = Promise.resolve();
    return operation => {
        const result = tail.then(operation, operation);
        tail = result.catch(() => undefined);
        return result;
    };
}
