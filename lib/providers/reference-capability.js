import { capabilityIsSupported, normalizeModelCapabilities } from './contracts.js';

/** Enable multimodal references by the selected Gemini route, not the model name.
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
    if (gemini) return { maxCount: Number.isInteger(count) && count > 0 ? count : 4 };
    if (capabilityIsSupported(capabilities.referenceImages) && Number.isInteger(count) && count > 0) return { maxCount: count };
    return undefined;
}

export function withRouteReferenceCapability(model, route = {}) {
    const capability = resolveRouteReferenceCapability({ model, ...route });
    if (!capability) return model;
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
