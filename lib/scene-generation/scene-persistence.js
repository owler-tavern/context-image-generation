export const SCENE_STATE_SCHEMA = 1;
export const SCENE_STATE_METADATA_KEY = 'contextImageGenerationStoryState';
function isRecord(value) { return Boolean(value) && typeof value === 'object' && !Array.isArray(value); }
function clone(value) { return value === undefined ? undefined : structuredClone(value); }
export function createSceneArtifactMetadata(snapshot = {}) { return { schema: 1, sourcePassage: String(snapshot.sourcePassage || '').slice(0, 12000), prompt: String(snapshot.prompt || '').slice(0, 16000) }; }
export function sceneStatePendingKey(entry) {
    return String(entry?.chatId ?? '').trim();
}

export function createSceneStatePending({ chatId, epoch = 0, state, target } = {}) {
    const id = sceneStatePendingKey({ chatId });
    if (!id) throw new TypeError('A chat ID is required for pending scene state.');
    return {
        schema: SCENE_STATE_SCHEMA,
        chatId: id,
        epoch: Number.isInteger(epoch) ? epoch : 0,
        state: clone(state || { schema: SCENE_STATE_SCHEMA, durableIdentityFacts: {}, sceneFacts: {} }),
        target: clone(target || null),
    };
}

function stable(value) {
    if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
    if (isRecord(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
    return JSON.stringify(value === undefined ? null : value);
}

/**
 * Persists accepted state only for the captured chat/message. Pending state is
 * retained on uncertain reads so a reload can retry without leaking into a
 * different chat.
 */
export async function persistAcceptedSceneState({ pending, isCurrent, getState, setState, savePending, readPending, saveChat, readback, removePending, scheduleRetry } = {}) {
    if (!pending || typeof isCurrent !== 'function' || typeof getState !== 'function' || typeof setState !== 'function') return { status: 'indeterminate', reason: 'invalid-input' };
    if (!isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
    try {
        await savePending?.(clone(pending));
        if (!isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
        if (readPending) {
            const pendingRead = await readPending(clone(pending));
            if (!isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
            if (pendingRead?.status === 'indeterminate') {
                scheduleRetry?.();
                return { status: 'indeterminate', verification: pendingRead };
            }
            if (pendingRead?.status === 'confirmed-absent') {
                scheduleRetry?.();
                return { status: 'confirmed-absent', verification: pendingRead };
            }
        }
        const previous = clone(getState());
        setState(clone(pending.state));
        const saved = await saveChat?.(clone(pending.target), clone(pending));
        if (saved?.saved === false || !isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
        const verification = await readback?.(clone(pending));
        if (!isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
        if (verification?.status === 'confirmed') {
            await removePending?.(clone(pending));
            if (!isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
            return { status: 'confirmed', verification };
        }
        if (verification?.status === 'indeterminate') {
            scheduleRetry?.();
            return { status: 'indeterminate', verification };
        }
        if (isCurrent(pending) && stable(getState()) === stable(pending.state)) setState(previous);
        scheduleRetry?.();
        return { status: 'confirmed-absent', verification };
    } catch (error) {
        if (!isCurrent(pending)) return { status: 'stale', reason: 'chat-changed' };
        scheduleRetry?.();
        return { status: 'indeterminate', error };
    }
}
