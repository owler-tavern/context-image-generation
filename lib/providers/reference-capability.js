import { capabilityIsSupported, normalizeModelCapabilities } from './contracts.js';

/** Enable reference attempts by the selected adapter, not the model name.
 * This is adapter support, not a claim of live provider verification.
 */
export function resolveRouteReferenceCapability({ model, transportId, protocol } = {}) {
    if (!model?.id) return undefined;
    const transport = transportId || model.transportId || model.transport;
    const gemini = protocol === 'gemini-compatible'
        || ['sillyTavernGeminiProxy', 'sillytavern-gemini-proxy', 'linkapi-gemini-native'].includes(transport);
    const capabilities = normalizeModelCapabilities(model.capabilities, model, {
        allowLegacyCurated: !model.source || model.source === 'built-in' || model.source?.kind === 'built-in',
    });
    const count = capabilities.maxReferenceImages;
    if (capabilities.referenceImages.state === 'unsupported') return undefined;
    if (gemini) return { maxCount: Number.isInteger(count) && count > 0 ? count : 4 };
    if (capabilityIsSupported(capabilities.referenceImages) && Number.isInteger(count) && count > 0) return { maxCount: count };
    if (protocol === 'openai-images' || ['openAiImages', 'openai-images'].includes(transport)) {
        return { maxCount: 16, state: 'unknown' };
    }
    return undefined;
}

export function withRouteReferenceCapability(model, route = {}) {
    const capability = resolveRouteReferenceCapability({ model, ...route });
    // An adapter's ability to send images does not verify a gateway/model.
    if (!capability || capability.state === 'unknown') return model;
    return {
        ...model,
        capabilities: {
            ...normalizeModelCapabilities(model.capabilities, model, { allowLegacyCurated: !model.source || model.source?.kind === 'built-in' }),
            referenceImages: { state: 'supported', source: 'curated-fixture', confidence: 'high', maxCount: capability.maxCount,
                note: 'Enabled by the multimodal route. Live provider acceptance has not been verified.' },
            maxReferenceImages: capability.maxCount,
        },
    };
}
