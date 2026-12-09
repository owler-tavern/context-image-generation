import test from 'node:test';
import assert from 'node:assert/strict';
import { getProviderDefinition, getModelDefinition, resolveAdapterId } from '../lib/providers/registry.js';
import { classifyDiscoveredModel, discoverProviderModels } from '../lib/providers/model-discovery.js';
import { normalizeProviderDefinition } from '../lib/providers/contracts.js';
import { getProviderModelEntries, setProviderModelRecords } from '../lib/providers/model-record-store.js';

const evidence = { state: 'verified', source: 'built-in', observedAt: '2026-08-31T00:00:00.000Z', protocol: 'openai-images', requestShapeRevision: 'openai-images-v1' };

test('prototype names cannot select providers or adapters', () => {
    for (const id of ['__proto__', 'constructor', 'prototype', 'toString']) {
        assert.equal(getProviderDefinition(id), undefined);
        assert.equal(getModelDefinition(id, 'x'), undefined);
        assert.equal(resolveAdapterId(id), null);
    }
});

test('catalog routes and transport evidence must be own entries', () => {
    const route = { transportId: 'openAiImages', endpoint: 'https://fixture', routeEvidence: evidence };
    const provider = { authoritativeCatalogRoutes: Object.create({ image: route }), catalogModelRoutes: Object.create({ image: { classification: 'accepted' } }), transports: { openAiImages: { baseUrl: 'https://fixture' } } };
    assert.equal(classifyDiscoveredModel(provider, { id: 'image' }).classification, 'rejected');
    provider.authoritativeCatalogRoutes = { image: route };
    provider.transports = Object.create({ openAiImages: { baseUrl: 'https://fixture' } });
    assert.equal(classifyDiscoveredModel(provider, { id: 'image' }).classification, 'rejected');
    provider.transports = { openAiImages: { baseUrl: 'https://fixture' } };
    provider.authoritativeCatalogRoutes = JSON.parse('{"__proto__":{"transportId":"openAiImages","endpoint":"https://fixture","routeEvidence":{"state":"verified","source":"built-in","observedAt":"2026-08-31T00:00:00.000Z","protocol":"openai-images","requestShapeRevision":"openai-images-v1"}}}');
    assert.equal(classifyDiscoveredModel(provider, { id: '__proto__' }).classification, 'rejected');
    provider.authoritativeCatalogRoutes = { image: route, toString: route };
    assert.equal(classifyDiscoveredModel(provider, { id: 'image' }).classification, 'accepted');
    assert.equal(classifyDiscoveredModel(provider, { id: 'toString' }).classification, 'accepted');
    for (const id of ['constructor', 'prototype']) {
        provider.authoritativeCatalogRoutes = { [id]: route };
        assert.equal(classifyDiscoveredModel(provider, { id }).classification, 'rejected');
    }
});

test('discovery ignores inherited transport map entries and parsers', async () => {
    let called = false;
    const result = await discoverProviderModels({ providerId: 'fixture', provider: { discovery: { kind: 'native', transportId: 'openAiImages', endpoint: '/models', parserId: 'inherited' }, transports: Object.create({ openAiImages: { baseUrl: 'https://fixture' } }) }, fetchImpl: async () => { called = true; } });
    assert.equal(called, false);
    assert.equal(result.warning.code, 'DISCOVERY_MISCONFIGURED');
});

test('native discovery does not invoke inherited parsers', async () => {
    let inheritedCalled = false;
    const provider = { discovery: { kind: 'native', transportId: 'openAiImages', endpoint: '/models', parserId: 'fixture' }, transports: { openAiImages: { baseUrl: 'https://fixture' } } };
    const fetchImpl = async () => new Response(JSON.stringify({ data: [] }), { status: 200 });
    const inherited = Object.create({ fixture: () => { inheritedCalled = true; return []; } });
    const result = await discoverProviderModels({ providerId: 'fixture', provider, fetchImpl, nativeParsers: inherited });
    assert.equal(inheritedCalled, false);
    assert.equal(result.warning.code, 'DISCOVERY_FAILED');
    let ownCalled = false;
    const positive = await discoverProviderModels({ providerId: 'fixture', provider, fetchImpl, nativeParsers: { fixture: () => { ownCalled = true; return []; } } });
    assert.equal(ownCalled, true);
    assert.equal(positive.warning, undefined);
});

test('model maps ignore inherited values and reject dangerous mutation keys', () => {
    const settings = { model_records: Object.create({ inherited: [{ id: 'bad' }] }), provider_models: {} };
    assert.deepEqual(getProviderModelEntries(settings, 'inherited'), []);
    for (const id of ['__proto__', 'constructor', 'prototype']) {
        assert.throws(() => setProviderModelRecords(settings, id, [{ id: 'bad' }]), TypeError);
        assert.deepEqual(getProviderModelEntries(settings, id), []);
    }
    setProviderModelRecords(settings, 'toString', [{ id: 'legitimate' }]);
    assert.equal(getProviderModelEntries(settings, 'toString')[0].id, 'legitimate');
    assert.equal(Object.prototype.polluted, undefined);
    const json = JSON.parse('{"model_records":{"__proto__":[{"id":"bad"}]}}');
    assert.deepEqual(getProviderModelEntries(json, '__proto__'), []);
});


test('provider metadata discards forbidden keys and inherited map entries', () => {
    const input = JSON.parse('{"id":"fixture","transports":{"__proto__":{"baseUrl":"https://bad"},"constructor":{"baseUrl":"https://bad"},"prototype":{"baseUrl":"https://bad"},"openAiImages":{"baseUrl":"https://good","metadata":{"__proto__":{"polluted":true},"constructor":{"polluted":true},"prototype":{"polluted":true},"ok":"yes"}}},"transportIds":["__proto__","constructor","prototype","openAiImages"],"ui":{"modelDiscovery":{"__proto__":{"polluted":true},"nested":{"__proto__":{"polluted":true},"ok":"yes"}}}}');
    const normalized = normalizeProviderDefinition(input);
    assert.deepEqual(normalized.transportIds, ['openAiImages']);
    assert.deepEqual(Object.keys(normalized.transports), ['openAiImages']);
    assert.deepEqual(normalized.transports.openAiImages.metadata, { ok: 'yes' });
    assert.deepEqual(normalized.ui.modelDiscovery, { nested: { ok: 'yes' } });
    assert.equal(Object.getPrototypeOf(normalized.transports), Object.prototype);
    assert.equal(normalized.transports.polluted, undefined);
    assert.equal(normalized.ui.modelDiscovery.polluted, undefined);
    assert.equal(Object.prototype.polluted, undefined);
    const inherited = normalizeProviderDefinition({ id: 'fixture', transports: Object.create({ openAiImages: { baseUrl: 'https://bad' } }) });
    assert.deepEqual(inherited.transportIds, []);
    assert.deepEqual(inherited.transports, {});
});

test('provider lookup does not coerce object or symbol IDs', () => {
    const hostile = { [Symbol.toPrimitive]() { throw new Error('must not coerce'); } };
    assert.equal(getProviderDefinition(hostile), undefined);
    assert.equal(getProviderDefinition(Symbol('provider')), undefined);
});


test('model record containers must be own properties when reading and writing', () => {
    const inheritedRecords = { fixture: [{ id: 'inherited' }] };
    const settings = Object.create({ model_records: inheritedRecords, provider_models: { legacy: [{ id: 'inherited' }] }, custom_connections: { connections: { fixture: {} }, models: { fixture: [{ id: 'custom' }] } } });
    assert.deepEqual(getProviderModelEntries(settings, 'fixture'), []);
    assert.deepEqual(getProviderModelEntries(settings, 'legacy'), []);
    setProviderModelRecords(settings, 'fixture', [{ id: 'own' }]);
    assert.equal(Object.hasOwn(settings, 'model_records'), true);
    assert.equal(Object.hasOwn(settings, 'provider_models'), true);
    assert.equal(getProviderModelEntries(settings, 'fixture')[0].id, 'own');
    assert.equal(inheritedRecords.fixture[0].id, 'inherited');
});
