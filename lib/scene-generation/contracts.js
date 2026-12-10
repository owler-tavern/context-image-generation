export const GENERATION_SOURCES = Object.freeze(['wand', 'slash', 'retry', 'correction']);
export const DELIVERY_DESTINATIONS = Object.freeze(['message', 'preview-gallery']);

export function normalizeGenerationRequest(value = {}) {
    const source = String(value.source || '');
    const destination = String(value.destination || '');
    const prompt = String(value.prompt || '').trim();
    if (!GENERATION_SOURCES.includes(source)) throw new Error(`Unsupported generation source: ${source || 'missing'}`);
    if (!DELIVERY_DESTINATIONS.includes(destination)) throw new Error(`Unsupported delivery destination: ${destination || 'missing'}`);
    if (!prompt) throw new Error('Generation prompt is required');
    if (source === 'wand' && destination !== 'message') throw new Error('Wand generation requires message delivery');
    if (source === 'slash' && destination !== 'preview-gallery') throw new Error('Slash generation requires preview-gallery delivery');
    if (source === 'correction') {
        if (!value.originToken || typeof value.originToken !== 'object' || Array.isArray(value.originToken)) throw new Error('Correction requires an originating artifact.');
        const replaceScene = value.replaceScene === true;
        if (prompt.length > (replaceScene ? 102400 : 10240)) throw new Error(replaceScene ? 'The updated scene is too long.' : 'The requested change is too long.');
        return Object.freeze({ ...value, source, destination, prompt, replaceScene, useSource: value.useSource === true });
    }
    if (source === 'retry') {
        const originRunId = typeof value.originRunId === 'string' ? value.originRunId.trim() : '';
        if (!originRunId || originRunId.length > 160) throw new Error('Retry requires the original run ID');
        return Object.freeze({ ...value, source, destination, prompt, originRunId });
    }
    return Object.freeze({ ...value, source, destination, prompt });
}
