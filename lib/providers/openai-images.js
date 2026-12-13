import { readDeclaredRasterMime } from './raster-image.js';
import { decodeGenerationArtifact } from './artifact-decoder.js';

const REFERENCE_MAX_BYTES = 10 * 1024 * 1024;
const REFERENCE_TOTAL_MAX_BYTES = 32 * 1024 * 1024;
const REFERENCE_EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Only derive a sibling endpoint; never guess another origin or custom path. */
export function openAiImagesEditEndpoint(generationEndpoint) {
    const url = new URL(generationEndpoint);
    if (!/\/images\/generations\/?$/u.test(url.pathname) || url.username || url.password || url.search || url.hash) {
        throw new Error('Image references require a standard /images/generations path so its /images/edits endpoint can be selected.');
    }
    url.pathname = url.pathname.replace(/\/generations\/?$/u, '/edits');
    return url.href;
}

/** Upload captured local bytes only. Missing images must never become text-only. */
export async function buildOpenAiImagesEditRequest({ plan, prompt, size, signal }) {
    const references = plan.references || [];
    if (!references.length || references.length > 16) throw new Error('Image edits require between 1 and 16 reference images.');
    const request = buildOpenAiImagesRequest({ model: plan.resolved.modelId, prompt, size, capabilities: plan.resolved.capabilities || {} });
    const form = new FormData();
    for (const [key, value] of Object.entries(request)) form.append(key, String(value));
    let totalBytes = 0;
    for (const [index, reference] of references.entries()) {
        const asset = Object.hasOwn(plan.referenceAssets || {}, reference.assetId) ? plan.referenceAssets[reference.assetId] : null;
        if (!asset?.data || typeof asset.data !== 'string') throw new Error('A selected reference image is unavailable. Retry after reviewing your references.');
        const decoded = await decodeGenerationArtifact({ imageData: asset.data, mimeType: asset.mimeType }, { signal, maxBytes: REFERENCE_MAX_BYTES });
        const extension = REFERENCE_EXTENSIONS[decoded.mimeType];
        if (!extension) throw new Error('Image references on this route must be PNG, JPEG or WebP.');
        totalBytes += decoded.bytes;
        if (totalBytes > REFERENCE_TOTAL_MAX_BYTES) throw new Error('Combined reference images exceed the 32 MiB upload limit.');
        const bytes = Uint8Array.from(atob(decoded.imageData), character => character.charCodeAt(0));
        form.append('image[]', new Blob([bytes], { type: decoded.mimeType }), `reference-${index + 1}.${extension}`);
    }
    return form;
}
/**
 * Build the shared, OpenAI-compatible Images API request body.
 *
 * @param {{ model: string, prompt: string, size?: string, responseFormat: 'b64_json' }} input
 * @returns {{ model: string, prompt: string, n: 1, response_format: 'b64_json', size?: string }}
 */
function positivelyEvidenced(capability) {
    return capability?.state === 'supported'
        && ['official-docs', 'curated-fixture', 'live-sanitized'].includes(capability.source)
        && (capability.source !== 'live-sanitized' || typeof capability.observedAt === 'string');
}

export function buildOpenAiImagesRequest({ model, prompt, size, responseFormat, capabilities }) {
    const request = {
        model,
        prompt,
    };

    // Calls made through a resolved plan always pass capabilities. The
    // capability-free shape remains as a compatibility helper for older
    // integrations and unit callers; runtime dispatch never uses it.
    const strict = capabilities !== undefined;
    if ((!strict || positivelyEvidenced(capabilities?.multipleOutputs))) request.n = 1;
    if ((!strict || positivelyEvidenced(capabilities?.responseFormat)) && responseFormat) request.response_format = responseFormat;
    if ((!strict || positivelyEvidenced(capabilities?.sizes)) && size) {
        request.size = size;
    }

    return request;
}

/**
 * Normalize OpenAI-compatible Images API response data.
 *
 * @param {{ data?: Array<{ b64_json?: string, url?: string }> }} response
 * @returns {{ b64: string | null, url: string | null }}
 */
export function parseOpenAiImagesResponse(response) {
    const image = response?.data?.[0];

    if (typeof image?.b64_json === 'string' && image.b64_json) {
        const mimeType = readDeclaredRasterMime(image);
        return { b64: image.b64_json, url: null, ...(mimeType !== undefined ? { mimeType } : {}) };
    }

    if (typeof image?.url === 'string' && image.url) {
        return { b64: null, url: image.url };
    }

    throw new Error('OpenAI Images response did not include an image URL or base64 payload.');
}
