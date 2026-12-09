import { validateCustomConnection } from './custom-connections.js';

// Only presets whose old generation route used the supported Images protocol.
const COMPATIBLE = Object.freeze({
    pollinations: ['Pollinations', 'https://gen.pollinations.ai'],
    nanogpt: ['NanoGPT', 'https://nano-gpt.com'],
    together: ['Together AI', 'https://api.together.xyz'],
    routeway: ['Routeway', 'https://api.routeway.ai'],
    navy: ['Navy.ai', 'https://api.navy'],
});
const RETIRED = new Set([...Object.keys(COMPATIBLE), 'zai', 'arliai', 'fal', 'replicate', 'civitai', 'pixai', 'kie', 'midjourney', 'custom-api', 'novelai', 'stability', 'naistera', 'chutes']);

/** Produce a disabled, credential-free draft only on explicit request. */
export function convertLegacyProviderToCustom(providerId, connectionId) {
    const preset = Object.hasOwn(COMPATIBLE, providerId) && COMPATIBLE[providerId];
    if (!preset) return { valid: false, reason: 'unsupported-legacy-provider' };
    const result = validateCustomConnection({ schema: 1, id: connectionId, label: preset[0], protocol: 'openai-images',
        baseUrl: preset[1], modelsPath: '/v1/models', generationPath: '/v1/images/generations', credentialRef: null, enabled: false });
    return result.valid ? { valid: true, connection: result.connection } : { valid: false, reason: 'invalid-connection-id' };
}

/** Remove only the explicitly selected retired provider's own stored key. */
export function clearLegacyProviderKey(settings, providerId) {
    if (!RETIRED.has(providerId)) return { ...settings };
    const keys = { ...(settings?.provider_keys || {}) };
    delete keys[providerId];
    return { ...settings, provider_keys: keys };
}
