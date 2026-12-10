import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as migration from '../lib/settings-migration-change.js';
import { migrateProviderSettings } from '../lib/providers/settings-migration.js';
import { rememberModelPreferences } from '../lib/model-preferences.js';
import { writeGlobalAvatarPreference } from '../lib/legacy-avatar-preference.js';
import { loadV25 } from './fixtures/v25-loader/loader.js';
import { loadV171 } from './fixtures/v171-loader/loader.js';

// Synthetic settings only: these are shape examples, never real user exports.
// Execute the current private loader verbatim; stub UI and startup side effects.
// Model-selector integration is deliberately outside this migration-only harness.
const source = await readFile(new URL('../index.js', import.meta.url), 'utf8');
const defaults = source.match(/const defaultSettings = \{[\s\S]*?\n\};/)[0];
const start = source.indexOf('async function loadSettings()');
const end = source.indexOf('\nfunction ', start + 30);
const loader = source.slice(start, end);
const noop = () => {};
const ui = new Proxy({}, { get: () => () => ui });
const effects = Object.fromEntries(['resumePendingSceneState', 'renderProviderDropdown', 'updateModelDropdown', 'toggleImageSizeVisibility', 'toggleProviderSpecificSettings', 'renderModelManager', 'renderSetupReadiness', 'renderSetupRuntimeIssue', 'renderCustomConnectionEditor', 'selectInitialSettingsTab', 'renderRetiredProviderNotice', 'fetchManagedProviderModels'].map(key => [key, noop]));
const dependencies = { ...migration, migrateProviderSettings, ...effects, $: () => ui, galleryRenderState: { markDirty: noop, refresh: noop } };
const runV3 = new Function('input', 'dependencies', `
const { ${Object.keys(dependencies).join(',')} } = dependencies;
const extensionName = 'context-image-generation';
const extension_settings = { [extensionName]: structuredClone(input) };
let saves = 0;
const saveSettingsDebounced = () => { saves++; };
${defaults}
${loader}
return loadSettings().then(() => ({ settings: structuredClone(extension_settings[extensionName]), saves }));
`);
const loadV3 = input => runV3(input, dependencies);
const synthetic = (provider = 'makersuite', model = 'gemini-2.5-flash-image') => ({
    provider, model, use_avatars: true, use_previous_image: true,
    previous_image_opt_in_version: 1, aspect_ratio: '3:4', image_size: '2K',
    provider_keys: { linkapi: 'SYNTHETIC-NOT-A-CREDENTIAL' }, linkapi_key: 'SYNTHETIC-NOT-A-CREDENTIAL',
    gallery: [{ id: 'synthetic-gallery-entry', url: '/synthetic/example.png' }],
    opaque_future: { nested: ['preserve', { value: 7 }] },
});

for (const [version, input] of [
    ['1.7.1-shape', synthetic()],
    ['2.5-shape', { ...synthetic('linkapi'), provider_contracts_version: 1, model_preferences: { linkapi: { 'gemini-2.5-flash-image': { aspect_ratio: '3:4' } } } }],
]) {
    test(`${version}: actual v3 loader second load is state- and save-idempotent`, async () => {
        const first = await loadV3(input);
        const second = await loadV3(first.settings);
        assert.deepEqual(second.settings, first.settings);
        assert.equal(second.saves, 0);
        for (const key of ['provider', 'model', 'use_avatars', 'use_previous_image', 'gallery', 'opaque_future', 'provider_keys']) assert.deepEqual(first.settings[key], input[key], key);
    });
    test(`${version}: upgrade then authentic 2.5 and main 1.7.1 rollback preserves compatible choices`, async () => {
        const { settings } = await loadV3(input);
        rememberModelPreferences(settings);
        for (const [name, load] of [['2.5', async x => ({ settings: await loadV25(x) })], ['main 1.7.1', loadV171]]) {
            const reverted = (await load(settings)).settings;
            for (const key of ['provider', 'model', 'use_avatars', 'use_previous_image', 'gallery', 'opaque_future', 'provider_keys', 'model_preferences']) assert.deepEqual(reverted[key], settings[key], `${name}: ${key}`);
            assert.deepEqual((await load(reverted)).settings, reverted);
            assert.deepEqual((await loadV3(reverted)).settings, (await loadV3((await loadV3(reverted)).settings)).settings);
        }
    });
}

test('actual v3 loader requires previous-image opt-in once and preserves explicit global avatar choice', async () => {
    const input = { ...synthetic(), use_avatars: false, use_char_avatar: true };
    delete input.previous_image_opt_in_version;
    const first = await loadV3(input);
    assert.equal(first.settings.use_previous_image, false);
    assert.equal(first.settings.previous_image_opt_in_version, 1);
    assert.equal(first.settings.use_avatars, false);
    assert.equal((await loadV3(first.settings)).saves, 0);
    // A deliberate v3 global edit must reconcile historical split flags before rollback.
    writeGlobalAvatarPreference(first.settings, false);
    assert.equal((await loadV171(first.settings)).settings.use_avatars, false);
    assert.equal((await loadV25(first.settings)).use_avatars, false);
});

test('main 1.7.1 keeps a modern local model when its legacy provider_models mirror exists', async () => {
    const input = synthetic('linkapi', 'synthetic-new-image-model');
    input.provider_models = { linkapi: [{ id: input.model, transport: 'openAiImages' }] };
    assert.equal((await loadV171((await loadV3(input)).settings)).settings.model, input.model);
});

test('main 1.7.1 fallback characterizes loss for a modern model without a legacy mirror', async () => {
    const input = synthetic('linkapi', 'synthetic-new-image-model');
    const reverted = (await loadV171((await loadV3(input)).settings)).settings;
    assert.notEqual(reverted.model, input.model);
    assert.equal(reverted.provider, input.provider);
    assert.equal(reverted.model, 'gemini-2.5-flash-image');
});

test('main 1.7.1 retains unknown custom provider strings but has no selectable UI for them', async () => {
    const input = synthetic('custom:synthetic', 'synthetic-custom-model');
    const reverted = (await loadV171((await loadV3(input)).settings)).settings;
    assert.equal(reverted.provider, input.provider);
    assert.equal(reverted.model, input.model);
    const { projectProviderUi } = await import('./fixtures/v171-loader/lib/providers/ui-projection.js');
    assert.equal(projectProviderUi(input.provider, input.model), undefined);
});

// Hash canonical LF text so Windows CRLF and Linux LF checkouts verify the same pinned source.
const canonicalLfBytes = bytes => Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');

// Validate the pinned dependency bytes using Git's blob-object hash, without Git.
test('vendored main loader dependency provenance remains pinned', async () => {
    const { createHash } = await import('node:crypto');
    const provenance = JSON.parse(await readFile(new URL('./fixtures/v171-loader/provenance.json', import.meta.url), 'utf8'));
    assert.equal(provenance.commit, '23d82eca5b175c19efc013ab1ccae6153701a50e');
    assert.equal(provenance.manifest.version, '1.7.1');
    for (const [path, expected] of Object.entries(provenance.gitBlobs)) {
        if (path === 'index.js') continue; // upstream blob records the origin of extracted declarations.
        const bytes = await readFile(new URL(`./fixtures/v171-loader/${path}`, import.meta.url));
        for (const checkoutBytes of [canonicalLfBytes(bytes), Buffer.from(canonicalLfBytes(bytes).toString('utf8').replace(/\n/g, '\r\n'))]) {
            const canonical = canonicalLfBytes(checkoutBytes);
            assert.equal(createHash('sha1').update(`blob ${canonical.length}\0`).update(canonical).digest('hex'), expected, path);
        }
    }
    const loaderBytes = await readFile(new URL('./fixtures/v171-loader/loader.js', import.meta.url));
    for (const checkoutBytes of [canonicalLfBytes(loaderBytes), Buffer.from(canonicalLfBytes(loaderBytes).toString('utf8').replace(/\n/g, '\r\n'))]) {
        assert.equal(createHash('sha256').update(canonicalLfBytes(checkoutBytes)).digest('hex'), provenance.loaderCanonicalLfSha256);
    }
});

test('supported v3 manual-model writer supplies the legacy mirror required by main rollback', async () => {
    const { setProviderModelRecords } = await import('../lib/providers/model-record-store.js');
    const { rememberImageModel } = await import('../lib/setup-connection-state.js');
    const settings = (await loadV3(synthetic('linkapi'))).settings;
    const id = 'synthetic-new-image-model';
    setProviderModelRecords(settings, 'linkapi', [{ id, providerId: 'linkapi', source: { kind: 'manual' }, transportId: 'openai-images' }]);
    rememberImageModel(settings, id);
    assert.equal(settings.provider_models.linkapi[0].id, id);
    assert.equal((await loadV171(settings)).settings.model, id);
});
