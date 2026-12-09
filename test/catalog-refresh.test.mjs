import assert from 'node:assert/strict';
import test from 'node:test';
import {
    assertCatalogAdmission, bumpCatalogAuthRevision, CATALOG_FRESH_MS, catalogRefreshRevision, createCatalogRefreshController,
} from '../lib/providers/catalog-refresh.js';
import { DISCOVERY_MAX_CATALOG_ENTRIES, discoverCustomConnectionModels, discoverProviderModels } from '../lib/providers/model-discovery.js';

const response = data => new Response(JSON.stringify(data));

test('automatic refresh appends models after reload and keeps the selected model and last successful catalog', async () => {
    let clock = 1;
    let catalog = ['original'];
    let requests = 0;
    let settings = { model: 'original', records: ['manual'] };
    let controller = createCatalogRefreshController({ now: () => clock });
    const refresh = (force = false) => controller.refresh({
        connectionId: 'linkapi',
        revision: catalogRefreshRevision('linkapi-v1', 0),
        state: settings.refresh,
        force,
        discover: async () => {
            requests++;
            if (!catalog) throw new Error('offline');
            return { models: catalog };
        },
        commit: ({ result, state }) => {
            if (!result.warning) settings.records = [...new Set([...settings.records, ...result.models])];
            settings.refresh = state;
        },
    });
    assert.equal((await refresh()).status, 'refreshed');
    settings = JSON.parse(JSON.stringify(settings));
    controller = createCatalogRefreshController({ now: () => clock });
    assert.equal((await refresh()).status, 'fresh');
    assert.equal(requests, 1);
    clock += CATALOG_FRESH_MS;
    catalog = ['original', 'new'];
    assert.equal((await refresh()).status, 'refreshed');
    assert.equal(settings.model, 'original');
    assert.deepEqual(settings.records, ['manual', 'original', 'new']);
    const lastGood = settings.refresh.lastSuccessAt;
    catalog = null;
    assert.equal((await refresh(true)).status, 'failed');
    assert.equal((await refresh()).status, 'backoff');
    assert.equal(settings.refresh.lastSuccessAt, lastGood);
    assert.deepEqual(settings.records, ['manual', 'original', 'new']);
});

test('same-revision work coalesces and a key change fences an obsolete result', async () => {
    const controller = createCatalogRefreshController();
    const settings = {};
    const writes = [];
    let resolveOld;
    const oldResult = new Promise(resolve => { resolveOld = resolve; });
    const options = {
        connectionId: 'custom-1',
        revision: catalogRefreshRevision('same-route', 0),
        discover: async () => oldResult,
        commit: ({ result }) => writes.push(result.models),
    };
    const pending = controller.refresh(options);
    assert.equal(controller.refresh({ ...options, force: true }), pending);
    await Promise.resolve();
    const revision = catalogRefreshRevision('same-route', bumpCatalogAuthRevision(settings, 'custom-1'));
    const refreshed = await controller.refresh({ ...options, revision, discover: async () => ({ models: ['new'] }) });
    resolveOld({ models: ['old'] });
    assert.equal(refreshed.status, 'refreshed');
    assert.equal((await pending).status, 'stale');
    assert.deepEqual(writes, [['new']]);
});

test('storage capacity refusal preserves the last good timestamp and records', async () => {
    const controller = createCatalogRefreshController({ now: () => 100 });
    const current = [{ id: 'manual' }];
    const proposed = [{ id: 'too-long', details: 'x'.repeat(2 * 1024 * 1024) }];
    let retained = current;
    const outcome = await controller.refresh({
        connectionId: 'openai', revision: 'rev', state: { revision: 'rev', lastSuccessAt: 80 }, force: true,
        discover: async () => ({ models: proposed }),
        commit: ({ result }) => {
            if (result.warning) return;
            assertCatalogAdmission(retained, result.models);
            retained = result.models;
        },
    });
    assert.equal(outcome.result.warning.code, 'MODEL_CATALOG_CAPACITY');
    assert.equal(outcome.state.lastSuccessAt, 80);
    assert.equal(retained, current);
});

test('host inventory sends no provider credential or prompt and does not authorize discovered IDs', async () => {
    for (const providerId of ['makersuite', 'openrouter']) {
        const result = await discoverProviderModels({
            providerId,
            apiKey: 'must-not-be-sent',
            getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
            fetchImpl: async (url, request) => {
                assert.equal(url, '/api/backends/chat-completions/status');
                assert.equal(request.method, 'POST');
                assert.deepEqual(JSON.parse(request.body), { chat_completion_source: providerId });
                assert.equal(request.headers.Authorization, undefined);
                return response({ data: [
                    { id: 'new', architecture: { output_modalities: ['image'] } },
                    { id: 'vision-only', architecture: { input_modalities: ['image'], output_modalities: ['text'] } },
                ] });
            },
        });
        assert.equal(result.evidence.partial, true);
        assert.deepEqual(result.models.map(model => model.id), providerId === 'openrouter' ? ['new'] : ['new', 'vision-only']);
        assert.ok(result.models.every(model => model.capabilities.imageGeneration.state === 'unknown' && !model.transportId));
    }
});

test('Custom Gemini catalog follows bounded tokens on the same endpoint, and absent catalog is manual-only', async () => {
    const options = {
        connection: {
            schema: 1, id: 'connection:11111111-1111-4111-8111-111111111111', label: 'Gemini', protocol: 'gemini-compatible',
            baseUrl: 'https://catalog.example', modelsPath: '/v1beta/models', enabled: true, credentialRef: null,
        },
        authPreset: 'none',
    };
    const urls = [];
    const result = await discoverCustomConnectionModels({ ...options, fetchImpl: async (url, request) => {
        assert.equal(request.method, 'GET');
        urls.push(url);
        return urls.length === 1
            ? response({ models: [{ name: 'models/first' }], nextPageToken: 'next page' })
            : response({ models: [{ name: 'models/second' }] });
    } });
    assert.deepEqual(urls, ['https://catalog.example/v1beta/models', 'https://catalog.example/v1beta/models?pageToken=next+page']);
    assert.deepEqual(result.models.map(model => model.id), ['models/first', 'models/second']);
    const stalled = await discoverCustomConnectionModels({ ...options, fetchImpl: () => response({ models: [{ name: 'models/first' }], nextPageToken: 'repeated' }) });
    assert.ok(stalled.warning);
    assert.deepEqual(stalled.models, []);
    const missing = await discoverCustomConnectionModels({ ...options, fetchImpl: () => new Response(null, { status: 404 }) });
    assert.equal(missing.warning?.code, 'DISCOVERY_MANUAL_ONLY');
});

test('host status rejects an oversized catalog before projecting returned IDs', async () => {
    const catalog = Array.from({ length: DISCOVERY_MAX_CATALOG_ENTRIES + 1 }, (_, index) => ({ id: `host-model-${index}` }));
    const result = await discoverProviderModels({
        providerId: 'makersuite', getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
        fetchImpl: () => response({ data: catalog }),
    });
    assert.deepEqual(result.models, []);
    assert.equal(result.warning.code, 'DISCOVERY_PROVIDER_FAILED');
    assert.equal(result.evidence.returnedCount, 0);
});
