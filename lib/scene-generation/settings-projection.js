// General scene state must never carry connection credential stores.
const PRIVATE_FIELDS = new Set(['rp_library', 'provider_keys', 'linkapi_key', 'custom_connection_keys', 'legacy_gallery_archive', 'extra_story_tools', 'story_memory', 'cinematic_automation', 'cinematic_automation_sessions', 'visible_canon_pending']);

export function projectGenerationSettings(settings = {}) {
    const projection = {};
    for (const key of Object.keys(settings)) {
        if (PRIVATE_FIELDS.has(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) continue;
        projection[key] = settings[key];
    }
    // Fail closed on uncloneable settings rather than returning a live host object.
    return JSON.parse(JSON.stringify(projection));
}
