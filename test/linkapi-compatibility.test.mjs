import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTransport } from '../lib/providers/registry.js';
import { migrateProviderSettings } from '../lib/providers/settings-migration.js';

test('keeps LinkAPI on registry-declared Gemini and OpenAI image routes without a legacy recovery control', async () => {
    assert.equal(resolveTransport('linkapi', 'gemini-3.1-flash-image-preview'), 'sillyTavernGeminiProxy');
    assert.equal(resolveTransport('linkapi', 'gpt-image-2-c'), 'openAiImages');
});

test('removes the obsolete LinkAPI legacy flag during settings migration without changing the declared route', () => {
    const migrated = migrateProviderSettings({
        provider: 'linkapi',
        model: 'gpt-image-2-c',
        linkapi_use_legacy_routing: true,
    });

    assert.equal(Object.hasOwn(migrated, 'linkapi_use_legacy_routing'), false);
    assert.equal(resolveTransport(migrated.provider, migrated.model), 'openAiImages');
});
