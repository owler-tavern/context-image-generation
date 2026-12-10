import test from 'node:test';
import assert from 'node:assert/strict';
import { loadExtensionSettings } from '../lib/settings-migration-change.js';
import { migrateProviderSettings } from '../lib/providers/settings-migration.js';
import { rememberModelPreferences } from '../lib/model-preferences.js';
import { loadV25 } from './fixtures/v25-loader/loader.js';

// This exercises v3's actual public migration modules; the private v3 host
// loader and its UI/startup effects are covered separately by browser tests.
function forward(settings) {
    return migrateProviderSettings(loadExtensionSettings({}, structuredClone(settings)).settings);
}

for (const [version, provider, model] of [
    ['1.7.1', 'makersuite', 'gemini-2.5-flash-image'],
    ['2.5.0', 'linkapi', 'gemini-2.5-flash-image'],
]) {
    test(`${version} v3 migration modules to authentic v2.5 loader preserve selected settings`, async () => {
        const old = {
            provider, model, linkapi_key: 'fixture-linkapi-key',
            provider_keys: { linkapi: 'fixture-linkapi-key', openai: 'fixture-openai-key' },
            use_avatars: true, use_previous_image: true, previous_image_opt_in_version: 1,
            aspect_ratio: '3:4', image_size: '2K', thinking_level: 'high', use_google_search: true,
        };
        const upgraded = forward(old);
        rememberModelPreferences(upgraded);
        const v3Preference = structuredClone(upgraded.model_preferences);
        const reverted = await loadV25(upgraded);
        for (const key of ['provider', 'model', 'use_avatars', 'use_previous_image']) assert.equal(reverted[key], old[key], key);
        assert.deepEqual(reverted.provider_keys, old.provider_keys);
        assert.equal(reverted.linkapi_key, old.linkapi_key);
        assert.deepEqual(reverted.model_preferences, v3Preference);
        assert.deepEqual(await loadV25(reverted), reverted);
        assert.deepEqual(forward(forward(upgraded)), forward(upgraded));
    });
}

test('v2.5 preserves unknown v3 preference data without using it to change selected options', async () => {
    const old = { provider: 'linkapi', model: 'gemini-2.5-flash-image', provider_keys: { linkapi: 'fixture-key' },
        use_avatars: false, use_previous_image: false, previous_image_opt_in_version: 1, aspect_ratio: '1:1',
        model_preferences: { linkapi: { 'gemini-2.5-flash-image': { aspect_ratio: '9:16', image_size: '4K' } } },
        v3_future: { nested: ['opaque', { enabled: true }] } };
    const result = await loadV25(forward(old));
    assert.equal(result.aspect_ratio, '1:1');
    assert.deepEqual(result.model_preferences, old.model_preferences);
    assert.deepEqual(result.v3_future, old.v3_future);
});

test('v2.5 requires explicit previous-image opt-in during migration', async () => {
    const result = await loadV25(forward({ provider: 'makersuite', model: 'gemini-2.5-flash-image', use_previous_image: true }));
    assert.equal(result.use_previous_image, false);
    assert.equal(result.previous_image_opt_in_version, 1);
});

test('v2.5 split avatar flags take precedence over a later global choice on downgrade', async () => {
    const result = await loadV25(forward({ provider: 'makersuite', model: 'gemini-2.5-flash-image', use_avatars: false, use_char_avatar: true, previous_image_opt_in_version: 1 }));
    assert.equal(result.use_avatars, true);
    assert.equal(Object.hasOwn(result, 'use_char_avatar'), false);
});

test('explicit global avatar changes survive the historical loader without creating legacy flags', async () => {
    const { writeGlobalAvatarPreference } = await import('../lib/legacy-avatar-preference.js');
    for (const enabled of [false, true]) {
        const settings = forward({ provider: 'makersuite', model: 'gemini-2.5-flash-image', use_avatars: !enabled,
            use_char_avatar: !enabled, use_user_avatar: !enabled, previous_image_opt_in_version: 1 });
        writeGlobalAvatarPreference(settings, enabled);
        assert.equal((await loadV25(settings)).use_avatars, enabled);
        const again = structuredClone(settings);
        writeGlobalAvatarPreference(settings, enabled);
        assert.deepEqual(settings, again);
    }
    const clean = { use_avatars: false };
    writeGlobalAvatarPreference(clean, true);
    assert.deepEqual(clean, { use_avatars: true });
});
