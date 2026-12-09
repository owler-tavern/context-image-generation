import test from 'node:test';
import assert from 'node:assert/strict';
import { getProviderDefinition, getProviderDefinitions, validateProviderRoute } from '../lib/providers/registry.js';
import { migrateProviderSettings } from '../lib/providers/settings-migration.js';
import { projectProviderOptions } from '../lib/providers/ui-projection.js';
import { clearLegacyProviderKey, convertLegacyProviderToCustom } from '../lib/providers/legacy-provider.js';
import { projectProviderUi } from '../lib/providers/ui-projection.js';

test('only five built-ins resolve; Custom API is a non-provider editor choice', () => {
    assert.deepEqual(getProviderDefinitions().map(p => p.id), ['makersuite', 'openrouter', 'openai', 'linkapi', 'tokenreply']);
    assert.equal(getProviderDefinition('pollinations'), undefined);
    assert.throws(() => validateProviderRoute({ providerId: 'pollinations' }), /unresolved/);
    const choice = projectProviderOptions({ includeCustomChoice: true }).at(-1);
    assert.deepEqual(choice, { id: 'custom', label: 'Custom API', status: 'choice', action: 'create-connection' });
    assert.equal(getProviderDefinition(choice.id), undefined);
});

test('host-owned Google and OpenRouter show catalog refresh without an extension key', () => {
    for (const providerId of ['makersuite', 'openrouter']) {
        const ui = projectProviderUi(providerId, 'unlisted');
        assert.equal(ui.requiresApiKey, false);
        assert.equal(ui.supportsModelDiscovery, true);
        assert.equal(ui.modelDiscovery.kind, 'host');
        assert.equal(ui.modelDiscovery.refreshEnabled, true);
    }
});

for (const version of ['1.7.1', '2.5.0']) {
    test(`${version} retired settings remain intact and selection stays inactive through migration`, () => {
        const old = { version, provider: 'pollinations', model: 'flux', provider_keys: { pollinations: 'legacy-key', linkapi: 'active-key' },
            provider_models: { pollinations: [{ id: 'flux', arbitrary: 'retain' }] },
            connections: { 'pollinations:default': { providerId: 'pollinations', untouched: { arbitrary: true } } },
            model_records: { pollinations: [{ id: 'flux', arbitrary: 'retain' }] },
            model_discovery: { pollinations: { arbitrary: 'retain' } },
        };
        const before = structuredClone(old), migrated = migrateProviderSettings(old);
        assert.deepEqual(old, before);
        for (const field of ['provider', 'model']) assert.equal(migrated[field], old[field]);
        for (const field of ['provider_keys', 'provider_models', 'connections', 'model_records', 'model_discovery']) assert.deepEqual(migrated[field].pollinations ?? migrated[field]['pollinations:default'], old[field].pollinations ?? old[field]['pollinations:default']);
        assert.deepEqual(migrateProviderSettings(migrated), migrated);
    });
}

test('conversion is explicit, disabled and credential-free; clearing is scoped', () => {
    const id = 'connection:123e4567-e89b-42d3-a456-426614174000';
    const result = convertLegacyProviderToCustom('pollinations', id);
    assert.equal(result.valid, true);
    assert.equal(result.connection.enabled, false);
    assert.equal(result.connection.credentialRef, null);
    assert.equal(result.connection.generationPath, '/v1/images/generations');
    assert.equal(convertLegacyProviderToCustom('zai', id).valid, false);
    const settings = { provider: 'pollinations', provider_keys: { pollinations: 'legacy-key', linkapi: 'active-key', zai: 'other' } };
    const cleared = clearLegacyProviderKey(settings, 'pollinations');
    assert.deepEqual(cleared.provider_keys, { linkapi: 'active-key', zai: 'other' });
    assert.equal(settings.provider_keys.pollinations, 'legacy-key');
    assert.deepEqual(clearLegacyProviderKey(settings, 'linkapi'), settings);
});
