/** Bounded, serialized retries for already-retained scene state. */
export function createScenePersistenceRetries({ attempt, onExhausted = () => {}, onCapacity = () => {}, delays = [1500, 3000, 6000, 12000, 24000], setTimer = setTimeout, clearTimer = clearTimeout, now = Date.now, maxEntries = 128 } = {}) {
    if (typeof attempt !== 'function' || !Number.isSafeInteger(maxEntries) || maxEntries < 1 || !Array.isArray(delays) || !delays.length || delays.some((delay) => !Number.isFinite(delay) || delay < 0)) {
        throw new TypeError('An attempt function and non-empty finite retry delays are required.');
    }
    const entries = new Map();
    let timer = null;
    let active = null;
    let disposed = false;
    let capacityNotified = false;

    function arm() {
        if (timer !== null) { clearTimer(timer); timer = null; }
        if (disposed || active) return;
        let next = null;
        for (const entry of entries.values()) {
            if (entry.due !== null && (!next || entry.due < next.due)) next = entry;
        }
        if (!next) return;
        timer = setTimer(() => { timer = null; void run(next); }, Math.max(0, next.due - now()));
    }

    async function run(entry) {
        if (disposed || entries.get(entry.key) !== entry || active) return;
        entry.due = null;
        entry.attempts += 1;
        active = entry;
        let result;
        try { result = await attempt(entry.key); }
        catch (error) { result = { status: 'indeterminate', error }; }
        active = null;
        if (!disposed && entries.get(entry.key) === entry) {
            if (['confirmed', 'stale', 'nothing-to-do'].includes(result?.status)) {
                entries.delete(entry.key);
            } else if (entry.attempts >= delays.length) {
                entry.exhausted = true;
                try { onExhausted(entry.key, { status: ['confirmed-absent', 'indeterminate'].includes(result?.status) ? result.status : 'indeterminate' }); } catch { /* An observer must not interrupt retries or expose its error. */ }
            } else {
                entry.due = now() + delays[entry.attempts];
            }
        }
        arm();
    }

    function schedule(key) {
        if (disposed || key == null || key === '') return false;
        if (entries.has(key)) return false;
        if (entries.size >= maxEntries) {
            if (!capacityNotified) {
                capacityNotified = true;
                try { onCapacity(); } catch { /* Observers cannot disrupt recovery. */ }
            }
            return false;
        }
        entries.set(key, { key, attempts: 0, due: now() + delays[0], exhausted: false });
        arm();
        return true;
    }
    function cancel(key) {
        const entry = entries.get(key);
        if (!entry) return false;
        entries.set(key, { ...entry, due: null, cancelled: true });
        arm();
        return true;
    }
    function reset(key) {
        if (disposed || key == null || key === '') return false;
        if (!entries.has(key) && entries.size >= maxEntries) {
            const inactive = [...entries.values()].find(entry => entry !== active && entry.due === null && (entry.cancelled || entry.exhausted));
            if (!inactive) return schedule(key);
            entries.delete(inactive.key);
        }
        entries.delete(key);
        capacityNotified = false;
        return schedule(key);
    }
    function cancelAll() {
        for (const key of entries.keys()) cancel(key);
    }
    function dispose() {
        disposed = true;
        entries.clear();
        arm();
    }
    return { schedule, cancel, cancelAll, reset, dispose };
}
