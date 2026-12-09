const EVENTS = new Set(['generation-failed', 'openai-failed', 'recovery-deferred', 'avatar-unavailable', 'previous-image-unavailable', 'gallery-save-failed', 'legacy-link-pending', 'generation-duplicate', 'message-target-missing', 'image-saved', 'extension-started', 'settings-load-failed', 'extension-ready', 'scene-retry-exhausted', 'host-image-unavailable']);
const CATEGORIES = new Set(['authentication', 'rate_limit', 'model_unavailable', 'unsupported_capability', 'content_policy', 'preflight_required', 'network', 'empty_result', 'provider', 'provider_response', 'unknown', 'input', 'persistence', 'capacity', 'reference_unavailable', 'cancelled']);

// Debug output is opt-in and contains only fixed events and allowlisted scalars.
export function createDiagnosticLogger({ enabled = () => false, sink = console } = {}) {
    const write = (level, event, fields = {}) => {
        if (!enabled() || !EVENTS.has(event)) return;
        const safe = { event };
        if (CATEGORIES.has(fields?.category)) safe.category = fields.category;
        if (Number.isInteger(fields?.status) && fields.status >= 100 && fields.status <= 599) safe.status = fields.status;
        sink[level]?.('[Context Image Generation]', safe);
    };
    return Object.freeze({ info: (event, fields) => write('info', event, fields), warn: (event, fields) => write('warn', event, fields), error: (event, fields) => write('error', event, fields) });
}
