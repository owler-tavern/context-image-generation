import test from 'node:test';
import assert from 'node:assert/strict';
import { projectGenerationSettings } from '../lib/scene-generation/settings-projection.js';

test('general generation settings exclude all key stores before accessing or cloning them', () => {
    const settings = { provider: 'linkapi', model: 'image', gallery: [], use_avatars: true };
    for (const field of ['provider_keys', 'linkapi_key', 'custom_connection_keys', 'rp_library']) {
        Object.defineProperty(settings, field, { enumerable: true, get() { throw new Error('Private field was accessed'); } });
    }
    const result = projectGenerationSettings(settings);
    assert.deepEqual(result, { provider: 'linkapi', model: 'image', gallery: [], use_avatars: true });
    result.gallery.push({ id: 'new' });
    assert.deepEqual(settings.gallery, []);
});

test('uncloneable settings fail closed without deleting live credentials', () => {
    const settings = { provider_keys: { linkapi: 'active', openai: 'inactive' }, linkapi_key: 'active' };
    settings.cycle = settings;
    assert.throws(() => projectGenerationSettings(settings), TypeError);
    assert.equal(settings.provider_keys.linkapi, 'active');
    assert.equal(settings.provider_keys.openai, 'inactive');
    assert.equal(settings.linkapi_key, 'active');
});
