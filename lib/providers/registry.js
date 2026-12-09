import { ownValue } from './safe-map.js';

const FLASH_2_IMAGE_SIZES = [
    { value: '512', label: '512px' },
    { value: '1K', label: '1K' },
    { value: '2K', label: '2K' },
    { value: '4K', label: '4K' },
];
const PRO_IMAGE_SIZES = [
    { value: '1K', label: '1K' },
    { value: '2K', label: '2K' },
    { value: '4K', label: '4K' },
];

import { normalizeProviderDefinition, normalizeProviderConnection, normalizeModelDefinition, normalizeModelCapabilities, normalizeCapabilityEvidence, capabilityIsSupported, unknownCapabilities } from './contracts.js';

export { normalizeProviderDefinition, normalizeProviderConnection, normalizeModelDefinition, normalizeModelCapabilities, normalizeCapabilityEvidence, capabilityIsSupported, unknownCapabilities };

const GEMINI_MODELS = [
    { id: 'gemini-2.5-flash-image', label: 'Nano Banana 🍌 (~$0.04/img)', variant: 'flash', referenceImages: { maxCount: 3 }, transport: 'host-chat-image', status: 'existing' },
    { id: 'gemini-3.1-flash-image-preview', label: 'Nano Banana 2 🍌 (Flash)', variant: 'flash2', imageSizeOptions: FLASH_2_IMAGE_SIZES, referenceImages: { maxCount: 4 }, supportsThinking: true, supportsGoogleSearch: true, transport: 'host-chat-image', status: 'existing' },
    { id: 'gemini-3-pro-image-preview', label: 'Nano Banana Pro 🍌 (~$0.14/img)', variant: 'pro', imageSizeOptions: PRO_IMAGE_SIZES, referenceImages: { maxCount: 14 }, transport: 'host-chat-image', status: 'existing' },
];

// These IDs are exposed by the installed SillyTavern Gemini host. They stay
// host-owned: a proxy catalog must independently advertise its exact IDs.
const HOST_GEMINI_FINAL_MODELS = [
    { id: 'gemini-3.1-flash-image', label: 'Nano Banana 2 🍌 (Flash, current host)', variant: 'flash2', imageSizeOptions: FLASH_2_IMAGE_SIZES, referenceImages: { maxCount: 4 }, supportsThinking: true, supportsGoogleSearch: true, transport: 'host-chat-image', status: 'existing' },
    { id: 'gemini-3-pro-image', label: 'Nano Banana Pro 🍌 (current host)', variant: 'pro', imageSizeOptions: PRO_IMAGE_SIZES, referenceImages: { maxCount: 14 }, transport: 'host-chat-image', status: 'existing' },
];

function openAiImagesProvider({ id, label, baseUrl, models, discovery, info, provenance }) {
    return {
        id,
        label,
        status: 'experimental',
        posture: 'experimental',
        credentialKey: id,
        ui: {
            requiresApiKey: true,
            credentialOwnership: 'extension',
            apiKeyLabel: `${label} API Key`,
            ...(discovery ? { modelDiscovery: discovery } : { modelDiscovery: false }),
            adapterRequired: true,
            advancedHelp: info,
        },
        transports: { openAiImages: { baseUrl } },
        models: models.map((model) => ({
            ...model,
            transport: 'openAiImages',
            status: 'experimental',
        })),
        ...(discovery ? { discovery } : {}),
        ...(provenance ? { provenance } : {}),
    };
}

const WAVE_1_PROVENANCE = {
    sourceLicense: 'MIT research reimplementation; no provider code copied',
    reviewedRevision: 'hosted-provider-inventory-luna.md (2026-08-24)',
};

const ALL_PROVIDERS = {
    makersuite: {
        id: 'makersuite',
        label: 'Google AI Studio',
        credentialKey: null,
        transportIds: ['host-chat-image'],
        ui: { requiresApiKey: false, credentialOwnership: 'sillytavern', modelDiscovery: { kind: 'host' }, adapterRequired: false },
        discovery: { kind: 'host' },
        models: [...GEMINI_MODELS, ...HOST_GEMINI_FINAL_MODELS],
    },
    linkapi: {
        id: 'linkapi',
        label: 'LinkAPI',
        credentialKey: 'linkapi',
        ui: {
            requiresApiKey: true,
            credentialOwnership: 'extension',
            apiKeyLabel: 'LinkAPI API Key',
            modelDiscovery: { endpoint: '/models', responseFormat: 'openai-list' },
            advancedHelp: 'Used only for image generation. Existing Gemini models use https://api.linkapi.ai (do not add /v1). Nano Banana 2.1 uses the native Gemini endpoint at https://linkapi.ai.',
            adapterRequired: true,
        },
        transports: {
            sillyTavernGeminiProxy: { baseUrl: 'https://api.linkapi.ai' },
            openAiImages: { baseUrl: 'https://linkapi.ai/v1' },
            'linkapi-gemini-native': { baseUrl: 'https://linkapi.ai/v1beta/models/gemini-nano-banana-2.1:generateContent' },
        },
        discovery: { kind: 'openai-list', endpoint: '/models', transportId: 'openAiImages', retryable: true },
        retainUnresolvedCatalogModels: true,
        // https://docs.linkapi.ai/ documents this exact model/Images route.
        // Catalog presence alone does not establish optional image capabilities.
        authoritativeCatalogRoutes: {
            'gpt-image-2': {
                transportId: 'openAiImages', endpoint: 'https://linkapi.ai/v1',
                routeEvidence: {
                    state: 'verified', source: 'official-docs', observedAt: '2026-09-05T00:00:00.000Z',
                    protocol: 'openai-images', requestShapeRevision: 'openai-images-v1',
                },
            },
        },
        models: GEMINI_MODELS.map((model) => ({ ...model, label: model.label.replace(/ \(~\$[^)]*\)/, ' (LinkAPI)').replace(' (Flash)', ' (LinkAPI)') , transport: 'sillyTavernGeminiProxy' })).concat([
            {
                id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 🍌 (LinkAPI)',
                variant: 'flash2', imageSizeOptions: FLASH_2_IMAGE_SIZES,
                referenceImages: { maxCount: 4 }, supportsThinking: true, supportsGoogleSearch: true,
                transport: 'linkapi-gemini-native', status: 'experimental',
                modelNote: 'New LinkAPI native route with the same Nano Banana 2 controls. Live generation is not yet verified.',
                routeEvidence: {
                    state: 'verified', source: 'built-in', observedAt: '2026-10-07T00:00:00.000Z',
                    protocol: 'gemini-native', requestShapeRevision: 'gemini-generate-content-v1',
                },
            },
            { id: 'gpt-image-2-c', label: 'ChatGPT Image 🖼️ (gpt-image-2-c)', variant: 'gptimage', transport: 'openAiImages', supportsReferenceImages: false, supportsSize: true, modelNote: 'ChatGPT models: text prompt only — avatar/reference images are not supported.', status: 'existing' },
        ]),
        catalogModelRoutes: {
            'gemini-nano-banana-2.1': { classification: 'accepted', modelId: 'gemini-nano-banana-2.1' },
            'gemini-2.5-flash-image': { classification: 'accepted', modelId: 'gemini-2.5-flash-image' },
            'gemini-3.1-flash-image-preview': { classification: 'accepted', modelId: 'gemini-3.1-flash-image-preview' },
            'gemini-3-pro-image-preview': { classification: 'accepted', modelId: 'gemini-3-pro-image-preview' },
            'gpt-image-2-c': { classification: 'accepted', modelId: 'gpt-image-2-c' },
        },
    },
    tokenreply: {
        id: 'tokenreply',
        label: 'TokenReply (Experimental)',
        status: 'experimental',
        credentialKey: 'tokenreply',
        ui: {
            requiresApiKey: true,
            credentialOwnership: 'extension',
            apiKeyLabel: 'TokenReply API Key',
            modelDiscovery: { endpoint: '/models', responseFormat: 'openai-list', experimental: true },
            advancedHelp: 'Experimental: TokenReply uses grok-imagine-image through https://api.tokenreply.com/v1/images/generations. Only text prompts are sent; image-size and reference-image options stay disabled until a live compatibility check verifies them.',
            adapterRequired: true,
        },
        transports: { openAiImages: { baseUrl: 'https://api.tokenreply.com/v1' } },
        discovery: { kind: 'openai-list', endpoint: '/models', transportId: 'openAiImages', retryable: true },
        models: [
            { id: 'grok-imagine-image', label: 'Grok Imagine Image (Experimental)', transport: 'openAiImages', supportsReferenceImages: false, modelNote: 'Experimental: TokenReply Grok uses a minimal text-only OpenAI Images request. Image size and reference images are not sent.', status: 'experimental' },
            { id: 'grok-imagine-image-quality', label: 'Grok Imagine Image Quality (Experimental)', transport: 'openAiImages', supportsReferenceImages: false, modelNote: 'Experimental: TokenReply Grok uses a minimal text-only OpenAI Images request. Image size and reference images are not sent.', status: 'experimental' },
        ],
        catalogModelRoutes: {
            'grok-imagine-image': { classification: 'accepted', modelId: 'grok-imagine-image' },
            'grok-imagine-image-quality': { classification: 'accepted', modelId: 'grok-imagine-image-quality' },
            'gemini-2.5-flash-image': { classification: 'unresolved', label: 'Nano Banana (Unverified)', note: 'Unverified: TokenReply has not supplied an evidenced Gemini image endpoint.' },
        },
    },
    openrouter: {
        id: 'openrouter',
        label: 'OpenRouter',
        credentialKey: null,
        transportIds: ['host-chat-image'],
        ui: { requiresApiKey: false, credentialOwnership: 'sillytavern', modelDiscovery: { kind: 'host' }, adapterRequired: false },
        discovery: { kind: 'host' },
        models: [
            { id: 'google/gemini-2.5-flash-image-preview', label: 'Nano Banana 🍌 (OpenRouter)', variant: 'flash', transport: 'host-chat-image', status: 'existing' },
            { id: 'google/gemini-3.1-flash-image-preview', label: 'Nano Banana 2 🍌 (OpenRouter)', variant: 'flash2', imageSizeOptions: FLASH_2_IMAGE_SIZES, supportsThinking: true, supportsGoogleSearch: true, transport: 'host-chat-image', status: 'existing' },
            { id: 'google/gemini-3-pro-image-preview', label: 'Nano Banana Pro 🍌 (OpenRouter)', variant: 'pro', imageSizeOptions: PRO_IMAGE_SIZES, transport: 'host-chat-image', status: 'existing' },
        ],
    },
    openai: openAiImagesProvider({
        id: 'openai',
        label: 'OpenAI GPT Image',
        baseUrl: 'https://api.openai.com/v1',
        models: [
            { id: 'gpt-image-2', label: 'GPT Image 2', supportsReferenceImages: false, modelNote: 'Experimental: strict Images generation is text-only until a model route proves reference support.' },
            { id: 'gpt-image-1.5', label: 'GPT Image 1.5', supportsReferenceImages: false },
            { id: 'gpt-image-1', label: 'GPT Image 1', supportsReferenceImages: false },
            { id: 'gpt-image-1-mini', label: 'GPT Image 1 Mini', supportsReferenceImages: false },
        ],
        info: 'Experimental: direct OpenAI Images requests use a browser-visible API key. Prefer a trusted SillyTavern/server route where available.',
        provenance: WAVE_1_PROVENANCE,
    }),

};

export const ACTIVE_PROVIDER_IDS = Object.freeze(['makersuite', 'openrouter', 'openai', 'linkapi', 'tokenreply']);
export const PROVIDERS = Object.fromEntries(ACTIVE_PROVIDER_IDS.map(id => [id, ALL_PROVIDERS[id]]));

const BUILT_IN_ROUTE_EVIDENCE = Object.freeze({
    openAiImages: Object.freeze({ state: 'verified', source: 'built-in', observedAt: '2026-08-31T00:00:00.000Z', protocol: 'openai-images', requestShapeRevision: 'openai-images-v1' }),
    sillyTavernGeminiProxy: Object.freeze({ state: 'verified', source: 'built-in', observedAt: '2026-08-31T00:00:00.000Z', protocol: 'gemini-compatible', requestShapeRevision: 'st-gemini-proxy-v1' }),
    'host-chat-image': Object.freeze({ state: 'verified', source: 'built-in', observedAt: '2026-08-31T00:00:00.000Z', protocol: 'gemini-compatible', requestShapeRevision: 'st-gemini-proxy-v1' }),
});

for (const provider of Object.values(PROVIDERS)) {
    if (!Array.isArray(provider.models)) continue;
    provider.models = provider.models.map((model) => {
        const routeEvidence = model.routeEvidence || ownValue(BUILT_IN_ROUTE_EVIDENCE, model.transport);
        return routeEvidence ? { ...model, routeEvidence } : model;
    });
}

export function getProviderDefinitions() {
    return Object.values(PROVIDERS);
}

export function getNormalizedProviderDefinitions() {
    return getProviderDefinitions().map((provider) => normalizeProviderDefinition(provider));
}

export function getProviderDefinition(providerId) {
    return ownValue(PROVIDERS, providerId);
}

export function getNormalizedProviderDefinition(providerId) {
    const provider = getProviderDefinition(providerId);
    return provider ? normalizeProviderDefinition(provider) : undefined;
}

export function getModelDefinition(providerId, modelId) {
    const provider = getProviderDefinition(providerId);
    return (provider?.models || []).find((candidate) => candidate.id === modelId);
}

export function resolveTransport(providerId, modelId) {
    return getModelDefinition(providerId, modelId)?.transport;
}

export function getReferenceImageCapability(providerId, modelId) {
    const capability = getModelDefinition(providerId, modelId)?.referenceImages;
    return Number.isInteger(capability?.maxCount) && capability.maxCount > 0
        ? { maxCount: capability.maxCount }
        : undefined;
}

export function resolveProviderRoute(providerId, modelId) {
    const provider = getProviderDefinition(providerId);
    const model = getModelDefinition(providerId, modelId);
    return { provider, model, transport: model?.transport };
}

const ADAPTER_IDS = {
    'linkapi-gemini-native': 'linkapi-gemini-native',
    openAiImages: 'openai-images',
    sillyTavernGeminiProxy: 'sillytavern-gemini-proxy',
    'host-chat-image': 'host-chat-image',
};

export function resolveAdapterId(transportId) {
    return typeof transportId === 'string' ? ownValue(ADAPTER_IDS, transportId) || null : null;
}

/** Validate a resolved provider/model before any transport can run. */
export function validateProviderRoute({ providerId, modelId, transportId, endpoint, modelDefinition, adapterRegistry } = {}) {
    const provider = getProviderDefinition(providerId);
    if (!provider) throw new Error(`Provider route is unresolved: ${providerId || 'unknown'}.`);
    if (provider.available === false || provider.posture === 'future-server' || provider.status === 'future-server') {
        throw new Error(`${provider.label || provider.id} is unavailable until a server adapter is available.`);
    }
    const model = modelDefinition || getModelDefinition(providerId, modelId);
    if (!model) throw new Error(`Model route is unresolved: ${providerId || 'unknown'}/${modelId || 'unknown'}.`);
    if (model.id !== modelId || (model.providerId && model.providerId !== providerId)) throw new Error(`Model route is forged for ${providerId}/${modelId}.`);
    const declaredTransport = model.transportId || model.transport;
    const allowedTransports = Array.isArray(provider.transportIds) && provider.transportIds.length
        ? provider.transportIds
        : Object.keys(provider.transports || {});
    if (!declaredTransport || allowedTransports.length && !allowedTransports.includes(declaredTransport)) {
        throw new Error(`Transport route is not allowlisted for ${providerId}/${modelId}.`);
    }
    const expectedAdapter = resolveAdapterId(declaredTransport);
    if (!expectedAdapter || !transportId || expectedAdapter !== transportId) {
        throw new Error(`Transport route is unresolved for ${providerId}/${modelId}.`);
    }
    const curatedEndpoint = ownValue(provider.transports, declaredTransport)?.baseUrl;
    if (curatedEndpoint && endpoint !== curatedEndpoint) throw new Error(`Endpoint route is not curated for ${providerId}/${modelId}.`);
    if (adapterRegistry && typeof adapterRegistry.has === 'function' && !adapterRegistry.has(expectedAdapter)) {
        throw new Error(`Transport adapter is not registered: ${expectedAdapter}.`);
    }
    return { provider, model, adapterId: expectedAdapter, endpoint: ownValue(provider.transports, declaredTransport)?.baseUrl };
}

export function requiresAdapterRoute(route) {
    return route.provider?.ui?.adapterRequired === true;
}
