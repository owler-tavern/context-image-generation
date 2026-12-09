import { ownValue, isSafeMapKey } from './providers/safe-map.js';
const defaults = Object.freeze({ aspect_ratio: '1:1', image_size: '', thinking_level: 'auto', use_google_search: false });
function project(settings) { return Object.fromEntries(Object.keys(defaults).map(key => [key, typeof settings?.[key] === typeof defaults[key] ? settings[key] : defaults[key]])); }
export function rememberModelPreferences(settings) {
    if (!isSafeMapKey(settings.provider) || !isSafeMapKey(settings.model)) return;
    settings.model_preferences = { ...settings.model_preferences, [settings.provider]: { ...ownValue(settings.model_preferences, settings.provider), [settings.model]: project(settings) } };
}
export function restoreModelPreferences(settings) {
    const saved = ownValue(ownValue(settings.model_preferences, settings.provider), settings.model);
    Object.assign(settings, project(saved || defaults));
}
