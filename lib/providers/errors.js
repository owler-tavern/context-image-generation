const PROVIDER_LABELS = {
    makersuite: 'Google AI Studio',
    linkapi: 'LinkAPI',
    tokenreply: 'TokenReply',
    openrouter: 'OpenRouter',
};

function getStatus(error, status) {
    const candidate = status ?? error?.status ?? error?.response?.status;
    return Number.isInteger(candidate) && candidate >= 100 && candidate <= 599 ? candidate : undefined;
}

function getRawMessage(error, responseText) {
    if (responseText) {
        try {
            const json = JSON.parse(responseText);
            const message = json?.error?.message || json?.message || json?.error;
            if (typeof message === 'string') return message;
        } catch { /* keep the exception message */ }
    }
    return error?.message || String(error || 'Unknown provider error');
}

function redact(text, activeSecrets = [], maxLength = 500, preserveLines = false) {
    let safeText = String(text || '');
    for (const secret of Array.isArray(activeSecrets) ? activeSecrets : []) {
        if (typeof secret !== 'string' || !secret) continue;
        const variants = new Set([secret, JSON.stringify(secret).slice(1, -1)]);
        try {
            const encoded = encodeURIComponent(secret);
            variants.add(encoded);
            // Decode percent escapes case-insensitively without changing literal characters.
            const pattern = encoded.split(/(%[0-9A-F]{2})/gu).map(part => {
                if (/^%[0-9A-F]{2}$/u.test(part)) {
                    return '%' + [...part.slice(1)].map(char => /[A-F]/u.test(char) ? `[${char}${char.toLowerCase()}]` : char).join('');
                }
                return part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
            }).join('');
            safeText = safeText.replace(new RegExp(pattern, 'gu'), '[redacted credential]');
        } catch { /* An unpaired surrogate has no URI encoding. */ }
        for (const value of variants) {
            safeText = safeText.split(value).join('[redacted credential]');
        }
    }
    return safeText
        .replace(/([?&](?:key|api[_-]?key|(?:access[_-]?)?token|auth|proxy[_-]?password)=)[^&#\s]*/giu, '$1[redacted]')
        .replace(/Bearer\s+[^\s,;]+/giu, '[redacted credential]')
        .replace(/\b(?:sk-(?:proj-)?|sk-ant-|sk-or-|xai-|hf_|r8_|gh[opurs]_|AIza|gsk_)[A-Za-z0-9._-]{8,}\b/gu, '[redacted credential]')
        .replace(/\b(?:api[_-]?key|proxy[_-]?password|secret|token)[_-][A-Za-z0-9._-]{12,}\b/giu, '[redacted credential]')
        .replace(/\b(?:api|key|secret|token)[_-][A-Za-z0-9._-]{12,}\b/giu, '[redacted credential]')
        .replace(/(api[_-]?key|proxy[_-]?password|secret|token)\s*[:=]\s*['"]?[^\s,'"}]+/giu, '$1=[redacted]')
        .replace(/data:[^\s,;]+;base64,[A-Za-z0-9+/=]{20,}/gu, 'data:[redacted]')
        .replace(/[A-Za-z0-9+/]{80,}={0,2}/gu, '[redacted payload]')
        .replace(preserveLines ? /[\t\v\f\r ]+/gu : /\s+/gu, ' ')
        .trim()
        .slice(0, maxLength);
}

/** Redact local Details text with the same rules as provider errors, before display truncation. */
export function redactLocalDetailsText(value, activeSecrets = [], maxLength = 102400) {
    if (typeof value !== 'string') return '';
    if (value.length > 1024 * 1024) return '[Text unavailable: too large.]';
    const limit = Number.isSafeInteger(maxLength) ? Math.max(0, Math.min(102400, maxLength)) : 102400;
    return redact(value, activeSecrets, limit, true);
}

function classify(message, status, error) {
    const text = String(message || '').toLowerCase();
    if (/experimental model route|preflight confirmation|experimental text-only generation/iu.test(text)) return 'preflight_required';
    if (/content policy|safety|blocked|prohibited|moderation|policy violation/iu.test(text)) return 'content_policy';
    if (status === 401 || status === 403 || /api[ _-]?key|unauthori[sz]ed|authentication|invalid key|bearer/iu.test(text)) return 'authentication';
    if (status === 429 || /rate[ -]?limit|too many requests|overloaded|temporarily busy|capacity/iu.test(text)) return 'rate_limit';
    if (status === 404 || /model\b.*(?:not found|unavailable|does not exist)|unknown model|no such model/iu.test(text)) return 'model_unavailable';
    if (/unsupported|not support|cannot use|invalid parameter|unknown parameter|reference image|image.*(?:size|input)|aspect[ -]?ratio/iu.test(text)) return 'unsupported_capability';
    if (typeof status === 'number' && status >= 500) return 'provider';
    if (!status && (error?.name === 'TypeError' || /network|fetch|timeout|timed out|aborted|offline|connection/iu.test(text))) return 'network';
    if (['HOST_GENERATION_ERROR', 'PROVIDER_GENERATION_ERROR'].includes(error?.code)) return 'provider_response';
    if (/no image|returned no image|instead of image|did not include an image|empty result/iu.test(text)) return 'empty_result';
    return 'unknown';
}

function userMessage(category, providerLabel) {
    const provider = providerLabel || 'Provider';
    return {
        authentication: `${provider} rejected the API key. Check it in extension settings.`,
        rate_limit: `${provider} is busy. Try again shortly.`,
        model_unavailable: 'This image model is unavailable. Choose another model in extension settings.',
        unsupported_capability: 'This model cannot use one of the selected image features.',
        content_policy: 'The provider declined this image request because of its content policy.',
        preflight_required: 'This model is unverified. Open Advanced → Manage models and enable “Allow experimental text-only generation” before generating.',
        network: `Could not reach ${provider}. Check your connection and try again.`,
        empty_result: `${provider} completed the request but returned no image.`,
        provider_response: 'Image generation failed. Try again or check provider settings.',
        provider: 'Image generation failed. Try again or check provider settings.',
        unknown: 'Image generation failed. Try again or check provider settings.',
    }[category];
}

export function normalizeProviderError(error, {
    providerId = error?.providerId || 'unknown',
    providerLabel = (Object.hasOwn(PROVIDER_LABELS, providerId) ? PROVIDER_LABELS[providerId] : providerId) || 'Provider',
    modelId,
    status,
    requestId,
    responseText,
    activeSecrets = [],
} = {}) {
    const safe = value => value == null ? value : redact(value, activeSecrets);
    providerId = safe(providerId);
    providerLabel = safe(providerLabel);
    modelId = safe(modelId);
    requestId = safe(requestId);
    if (error?.code === 'INVALID_RASTER_ARTIFACT') {
        const message = 'The provider returned an invalid image. Generate again or choose another model.';
        return { category: 'provider_response', code: error.code, userMessage: message,
            technicalMessage: 'Truncated or invalid raster image.', providerId, modelId, status: getStatus(error, status) };
    }
    if (error?.code === 'MODEL_CATALOG_CAPACITY') {
        const message = 'Saved model limit reached. Remove models before adding or refreshing.';
        return { category: 'capacity', code: 'MODEL_CATALOG_CAPACITY', userMessage: message, technicalMessage: message, providerId, modelId };
    }
    if (error?.code === 'SCENE_INPUT_TOO_LARGE') {
        const message = 'Scene text is too long to process. Shorten it and try again.';
        return { category: 'input', code: 'SCENE_INPUT_TOO_LARGE', userMessage: message, technicalMessage: message, providerId, modelId };
    }
    if (error?.code === 'PENDING_IMAGE_SAVE' || error?.code === 'PENDING_ARTIFACT_CAPACITY') {
        const capacity = error.code === 'PENDING_ARTIFACT_CAPACITY';
        const message = capacity ? 'Image recovery capacity is full. Wait for the current image, or save or discard a pending image before generating another.'
            : 'The image was generated but could not be saved. Use Save again or Download in Unsaved images.';
        return { category: capacity ? 'capacity' : 'persistence', code: error.code, userMessage: message, technicalMessage: message, providerId, modelId };
    }
    // Only the coordinator's typed cancellation is a user cancellation. A raw
    // AbortError from a failed save after commit remains an ordinary failure.
    if (error?.category === 'cancelled' && error?.code === 'ABORTED') {
        return {
            category: 'cancelled', code: 'ABORTED',
            userMessage: 'Image generation cancelled.',
            technicalMessage: 'Image generation cancelled.',
            providerId, modelId,
        };
    }
    if (error?.code === 'AVATAR_REFERENCES_UNAVAILABLE') {
        return {
            category: 'reference_unavailable',
            userMessage: 'The selected avatar references could not be loaded. Check the character or persona avatar and try again.',
            technicalMessage: safe(error.message),
            providerId,
            modelId,
            code: error.code,
        };
    }
    const resolvedStatus = getStatus(error, status);
    const rawMessage = getRawMessage(error, responseText);
    const category = classify(rawMessage, resolvedStatus, error);
    return {
        category,
        ...(['HOST_GENERATION_ERROR', 'PROVIDER_GENERATION_ERROR'].includes(error?.code) ? { code: error.code } : {}),
        userMessage: userMessage(category, providerLabel),
        technicalMessage: safe(rawMessage),
        status: resolvedStatus,
        providerId,
        modelId,
        ...(requestId || error?.requestId ? { requestId: requestId || safe(error.requestId) } : {}),
    };
}

export function attachNormalizedProviderError(error, context = {}) {
    const normalized = normalizeProviderError(error, context);
    // A fresh error prevents upstream causes, response bodies, and stacks from escaping.
    const output = new Error(normalized.technicalMessage);
    Object.assign(output, normalized);
    output.message = normalized.technicalMessage;
    output.name = 'ProviderError';
    return output;
}

export function getSafeProviderErrorLogFields(normalized) {
    return {
        category: normalized?.category,
        status: getStatus(normalized),
        providerId: normalized?.providerId,
        modelId: normalized?.modelId,
        requestId: normalized?.requestId,
    };
}
