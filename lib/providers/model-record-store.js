import { ownValue, isSafeMapKey } from './safe-map.js';
import { migrateCustomConnections } from './custom-connections.js';
import { toLegacyModelEntries, MAX_SAVED_MODELS_PER_PROVIDER } from './model-manager.js';

export function getProviderModelEntries(settings, providerId) {
    if (!isSafeMapKey(providerId)) return [];
    const custom = migrateCustomConnections(ownValue(settings, 'custom_connections'));
    if (ownValue(custom.connections, providerId)) return ownValue(custom.models, providerId) || [];
    const records = ownValue(ownValue(settings, 'model_records'), providerId);
    if (Array.isArray(records)) return records;
    const entries = ownValue(ownValue(settings, 'provider_models'), providerId);
    return Array.isArray(entries) ? entries : [];
}

export const getProviderModelRecords = getProviderModelEntries;

export function setProviderModelRecords(settings, providerId, records) {
    if (!isSafeMapKey(providerId)) throw new TypeError('Invalid provider ID for model records.');
    const previous = getProviderModelEntries(settings, providerId);
    if (Array.isArray(records) && records.length > MAX_SAVED_MODELS_PER_PROVIDER && records.length > previous.length) {
        throw Object.assign(new Error('Saved model limit reached. Remove models before adding or refreshing.'), { code: 'MODEL_CATALOG_CAPACITY' });
    }
    const custom = migrateCustomConnections(ownValue(settings, 'custom_connections'));
    if (ownValue(custom.connections, providerId)) {
        settings.custom_connections = migrateCustomConnections({
            ...custom,
            models: { ...custom.models, [providerId]: records },
        });
        return;
    }
    if (!Object.hasOwn(settings, 'model_records') || !settings.model_records || typeof settings.model_records !== 'object' || Array.isArray(settings.model_records)) settings.model_records = {};
    if (!Object.hasOwn(settings, 'provider_models') || !settings.provider_models || typeof settings.provider_models !== 'object' || Array.isArray(settings.provider_models)) settings.provider_models = {};
    settings.model_records[providerId] = records;
    settings.provider_models[providerId] = toLegacyModelEntries(records);
}
