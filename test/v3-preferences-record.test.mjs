import assert from 'node:assert/strict';
import test from 'node:test';
import { rememberModelPreferences, restoreModelPreferences } from '../lib/model-preferences.js';
import { createGenerationRecord } from '../lib/scene-generation/generation-record.js';

test('model options survive refresh and remain scoped to a connection and model', () => {
    let settings = { provider: 'linkapi', model: 'first', aspect_ratio: '3:4', image_size: '2K',
        thinking_level: 'high', use_google_search: true, use_avatars: true, use_previous_image: false };
    rememberModelPreferences(settings);
    settings = JSON.parse(JSON.stringify(settings));
    settings.model = 'second';
    restoreModelPreferences(settings);
    assert.deepEqual([settings.aspect_ratio, settings.image_size, settings.thinking_level, settings.use_google_search], ['1:1', '', 'auto', false]);
    settings.provider = 'openai';
    settings.model = 'first';
    restoreModelPreferences(settings);
    assert.equal(settings.aspect_ratio, '1:1');
    settings.provider = 'linkapi';
    restoreModelPreferences(settings);
    assert.deepEqual([settings.aspect_ratio, settings.image_size, settings.thinking_level, settings.use_google_search], ['3:4', '2K', 'high', true]);
    assert.equal(settings.use_avatars, true);
    assert.equal(settings.use_previous_image, false);
    assert.equal(Object.hasOwn(settings.model_preferences.linkapi.first, 'use_avatars'), false);
});

test('durable generation records include only safe allowlisted descriptors', () => {
    const secret = 'sentinel-must-never-persist';
    const record = createGenerationRecord({
        invocation: 'wand', prompt: { sourceMessage: secret, messageContent: 'Cleaned scene', nearbyMessages: [secret] },
        messages: [secret],
        resolved: { providerId: 'linkapi', modelId: 'gemini-image', modelDefinition: { label: 'Gemini image' }, authorization: secret },
        options: { aspectRatio: '3:4', imageSize: '2K', systemInstruction: secret },
        references: [{ id: 'avatar', label: 'Character', role: 'host-avatar', src: secret }],
        referenceOmissions: [{ candidate: { id: 'previous', label: 'Previous image', role: 'legacy-previous', data: secret }, reason: 'provider-cap' }],
    }, { width: 768, height: 1024, imageData: secret }, 'artifact-1');
    assert.equal(record.schema, 1);
    assert.equal(record.artifactId, 'artifact-1');
    assert.equal(record.origin, 'wand');
    assert.equal(record.scene, 'Cleaned scene');
    assert.equal(record.result, 'generated');
    assert.deepEqual(record.dimensions.effective, { width: 768, height: 1024 });
    assert.deepEqual(record.references.used, [{ id: 'avatar', label: 'Character', role: 'host-avatar' }]);
    assert.deepEqual(record.references.omitted, [{ id: 'previous', label: 'Previous image', role: 'legacy-previous', reason: 'provider-cap' }]);
    assert.equal(JSON.stringify(record).includes(secret), false);
});
