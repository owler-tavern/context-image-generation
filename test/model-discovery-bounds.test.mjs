import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCustomDiscoveryModelRecords } from '../lib/providers/model-manager.js';
import { getProviderModelEntries, setProviderModelRecords } from '../lib/providers/model-record-store.js';
import { discoverProviderModels, discoverCustomConnectionModels, DISCOVERY_MAX_CATALOG_ENTRIES, DISCOVERY_MAX_RESPONSE_BYTES, DISCOVERY_MAX_ERROR_BYTES } from '../lib/providers/model-discovery.js';

const connection = { schema: 1, id: 'connection:123e4567-e89b-42d3-a456-426614174000', label: 'Gateway', protocol: 'openai-images', baseUrl: 'https://gateway.example', modelsPath: '/models', generationPath: '/images', credentialRef: 'custom:123e4567-e89b-42d3-a456-426614174000', enabled: true };
const savedModels = [{ id: 'saved', connectionId: connection.id, transportId: 'openai-images' }];
const options = { connection, authPreset: 'bearer', credential: 'secret', savedModels };
const res = body => new Response(body, { status: 200 });

test('custom discovery rejects oversized bytes and excessive entry counts without losing saved catalog', async () => {
    for (const body of ['x'.repeat(DISCOVERY_MAX_RESPONSE_BYTES + 1), JSON.stringify({data: Array.from({length: DISCOVERY_MAX_CATALOG_ENTRIES + 1}, (_, i) => ({id: `m${i}`}))}), '{"data": [']) {
        const result = await discoverCustomConnectionModels({ ...options, fetchImpl: async () => res(body) });
        assert.deepEqual(result.models.map(x => x.id), ['saved']);
        assert.ok(result.warning);
        assert.doesNotMatch(JSON.stringify(result), /secret|"data":/);
    }
});

test('built-in discovery bounds streaming catalog and provider error bodies', async () => {
    for (const [status, size] of [[200, DISCOVERY_MAX_RESPONSE_BYTES + 1], [401, DISCOVERY_MAX_ERROR_BYTES + 1]]) {
        let cancelled = false;
        const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(size)); }, cancel() { cancelled = true; } });
        const result = await discoverProviderModels({ providerId: 'tokenreply', fetchImpl: async () => new Response(stream, {status}) });
        assert.ok(result.warning);
        assert.equal(cancelled, true);
        if (status === 401) assert.equal(result.warning.code, 'DISCOVERY_AUTH_FAILED');
    }
});

test('discovery deadline bounds uncooperative fetch and stalled stream while preserving saved models', async () => {
    for (const fetchImpl of [() => new Promise(() => {}), async () => res(new ReadableStream({ pull() { return new Promise(() => {}); } }))]) {
        const start = Date.now();
        const result = await discoverCustomConnectionModels({ ...options, discoveryTimeoutMs: 20, fetchImpl });
        assert.ok(Date.now() - start < 2000);
        assert.deepEqual(result.models.map(x => x.id), ['saved']);
        assert.ok(result.warning);
    }
});

test('caller cancellation propagates through a stalled fetch and stream', async () => {
    for (const fetchImpl of [() => new Promise(() => {}), async () => res(new ReadableStream({ pull() { return new Promise(() => {}); } }))]) {
        const controller = new AbortController();
        const pending = discoverCustomConnectionModels({ ...options, signal: controller.signal, fetchImpl });
        controller.abort();
        await assert.rejects(pending, { name: 'AbortError' });
    }
});

test('missing stream is rejected instead of reading unbounded json', async () => {
    let called = false;
    const result = await discoverCustomConnectionModels({ ...options, fetchImpl: async () => ({ok: true, json: async () => { called = true; return {data: []}; }}) });
    assert.equal(called, false);
    assert.deepEqual(result.models.map(x => x.id), ['saved']);
    assert.ok(result.warning);
});


test('built-in and custom discovery reject redirected and opaque redirect responses without reading or retrying', async () => {
    for (const custom of [false, true]) for (const kind of ['redirected', 'opaque', 'status']) {
        let calls = 0;
        let cancelled = 0;
        let reads = 0;
        const fetchImpl = async (_url, init) => {
            calls++;
            assert.equal(init.redirect, 'error');
            assert.equal(init.credentials, 'omit');
            assert.equal(init.referrerPolicy, 'no-referrer');
            assert.match(init.headers.Authorization, /secret/);
            return { ok: kind !== 'status', status: kind === 'status' ? 302 : 200, redirected: kind === 'redirected', type: kind === 'opaque' ? 'opaqueredirect' : 'basic', body: { cancel() { cancelled++; }, getReader() { reads++; throw new Error('body must not be read'); } } };
        };
        const result = custom
            ? await discoverCustomConnectionModels({ ...options, fetchImpl })
            : await discoverProviderModels({ providerId: 'tokenreply', apiKey: 'secret', fetchImpl });
        assert.equal(calls, 1);
        assert.equal(cancelled, 1);
        assert.equal(reads, 0);
        assert.equal(result.warning.code, 'DISCOVERY_REDIRECTED');
        assert.doesNotMatch(JSON.stringify(result), /secret/);
        if (custom) assert.deepEqual(result.models.map(model => model.id), ['saved']);
    }
});

test('opaque fetch failures retry with redirect blocking on every attempt', async () => {
    let calls = 0;
    const result = await discoverProviderModels({ providerId: 'tokenreply', apiKey: 'secret', sleep: async () => {}, fetchImpl: async (_url, init) => { calls++; assert.equal(init.redirect, 'error'); throw new TypeError('Failed to fetch'); } });
    assert.equal(calls, 3);
    assert.ok(result.warning);
});

test('late fetch response is cancelled after explicit cancellation or deadline', async () => {
    for (const timeout of [false, true]) for (const custom of [false, true]) {
        let resolveFetch;
        let cancelled = 0;
        const controller = new AbortController();
        const fetchImpl = () => new Promise(resolve => { resolveFetch = resolve; });
        const common = { fetchImpl, signal: controller.signal, discoveryTimeoutMs: timeout ? 10 : 1000 };
        const pending = custom ? discoverCustomConnectionModels({ ...options, ...common }) : discoverProviderModels({ providerId: 'tokenreply', ...common });
        if (timeout) assert.ok((await pending).warning);
        else { controller.abort(); await assert.rejects(pending, { name: 'AbortError' }); }
        resolveFetch({ body: { cancel() { cancelled++; return new Promise(() => {}); } } });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(cancelled, 1);
    }
});


test('invalid custom catalog IDs preserve prior catalog through merge and settings persistence', async () => {
    for (const invalid of ['x'.repeat(241), 'invalid\u0001model']) {
        const settings = { custom_connections: { schema: 1, connections: { [connection.id]: connection }, models: { [connection.id]: savedModels } } };
        const current = getProviderModelEntries(settings, connection.id);
        assert.deepEqual(current.map(model => model.id), ['saved']);
        const result = await discoverCustomConnectionModels({ ...options, savedModels: current, fetchImpl: async () => res(JSON.stringify({data: [{id: invalid}]})) });
        assert.equal(result.warning.code, 'DISCOVERY_EMPTY');
        assert.equal(result.evidence.acceptedCount, 0);
        assert.equal(result.evidence.rejectedCount, 1);
        const merged = mergeCustomDiscoveryModelRecords(current, result, connection);
        setProviderModelRecords(settings, connection.id, merged);
        assert.deepEqual(getProviderModelEntries(settings, connection.id).map(model => model.id), ['saved']);
    }
});

test('asynchronous native parser obeys the discovery deadline and caller cancellation', async () => {
    for (const viaRegistry of [false, true]) for (const timeout of [false, true]) {
        let entered;
        const enteredPromise = new Promise(resolve => { entered = resolve; });
        const parser = () => { entered(); return new Promise(() => {}); };
        const controller = new AbortController();
        const provider = { id: 'native-test', discovery: { kind: 'native', endpoint: '/models', transportId: 'native', parserId: 'test' }, transports: { native: { baseUrl: 'https://example.test' } }, models: [] };
        const pending = discoverProviderModels({ provider, signal: controller.signal, discoveryTimeoutMs: timeout ? 20 : 1000, fetchImpl: async () => res('{"models":[]}'), ...(viaRegistry ? { nativeParsers: {test: parser} } : {parser}) });
        await enteredPromise;
        if (timeout) assert.ok((await pending).warning);
        else { controller.abort(); await assert.rejects(pending, {name: 'AbortError'}); }
    }
});
