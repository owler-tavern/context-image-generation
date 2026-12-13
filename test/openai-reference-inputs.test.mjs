import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationPlan } from '../lib/generation-plan.js';
import { dispatchProviderRoute } from '../lib/providers/dispatch.js';
import { resolveRouteReferenceCapability, withRouteReferenceCapability } from '../lib/providers/reference-capability.js';
import { projectProviderUi, projectCustomConnectionProviderUi } from '../lib/providers/ui-projection.js';
import { projectReferencePreferences } from '../lib/settings-ui.js';
import { buildGenerationMessages } from '../lib/rp/reference-message-parts.js';
import { buildOpenAiImagesEditRequest, openAiImagesEditEndpoint } from '../lib/providers/openai-images.js';
import { connectionRevision, resolveCustomModelRoute, migrateCustomConnections } from '../lib/providers/custom-connections.js';
import { projectReferenceReceipt } from '../lib/rp/reference-receipt.js';
import { normalizeModelCapabilities } from '../lib/providers/contracts.js';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
const references = [{ id: 'avatar', assetId: 'avatar', role: 'host-avatar', label: 'Character' }, { id: 'previous', assetId: 'previous', role: 'legacy-previous', label: 'previous image' }];
const assets = { avatar: { data: PNG, mimeType: 'image/png' }, previous: { data: PNG, mimeType: 'image/png' }, unrelated: { data: PNG, mimeType: 'image/png' } };
const connection = { schema: 1, id: 'connection:123e4567-e89b-42d3-a456-426614174000', label: 'Reference fixture', protocol: 'openai-images', baseUrl: 'https://gateway.example', modelsPath: '/v1/models', generationPath: '/v1/images/generations', credentialRef: null, enabled: true };

function fixture({ refs = references, images = assets, conn = connection, capabilities = {} } = {}) {
    const model = migrateCustomConnections({ connections: { [conn.id]: conn }, models: { [conn.id]: [{ id: 'unverified-image', transportId: 'openai-images', source: { kind: 'manual' }, capabilities }] } }).models[conn.id][0];
    const route = resolveCustomModelRoute(conn, model);
    const input = { id: 'reference-fixture', invocation: 'wand', provider: { providerId: conn.id, modelId: model.id }, resolved: { ...route, connectionId: conn.id, providerId: conn.id, modelId: model.id, modelDefinition: model, routeEvidence: model.routeEvidence }, prompt: { sourceMessage: 'A new corridor scene', descriptionText: 'Character has dark hair' }, references: refs, referencePlan: { selected: refs, omitted: [] }, canonSnapshot: { assets: images }, options: { systemInstruction: 'Illustrate the scene.', aspectRatio: '4:3' }, policy: { source: 'manual', routeConfirmationAccepted: true } };
    const initial = createGenerationPlan(input);
    return { plan: createGenerationPlan({ ...input, messages: buildGenerationMessages(initial, images) }), connection: { ...conn, providerId: conn.id, confirmedRevision: model.routeEvidence.revision || connectionRevision(conn) }, signal: new AbortController().signal };
}

test('unknown Images references are selectable without changing evidence, including custom reload', () => {
    const model = { id: 'gpt-image-2.6-flare-h', transportId: 'openAiImages', source: { kind: 'manual' } };
    const ui = projectProviderUi('linkapi', model.id, { localEntries: [model] });
    assert.equal(ui.supportsReferenceImages, true);
    assert.equal(ui.referenceCapabilityState, 'unknown');
    const preference = projectReferencePreferences({}, { state: ui.referenceCapabilityState, available: ui.supportsReferenceImages });
    assert.equal(preference.enabled, true);
    assert.match(preference.note, /unverified/);
    const { plan } = fixture();
    assert.equal(plan.resolved.capabilities.referenceImages.state, 'unknown');
    assert.equal(plan.resolved.capabilities.referenceImages.maxCount, undefined);
    assert.deepEqual(plan.references, references);
    assert.equal(plan.referencePlan.modelLimit.maxReferences, null);
    assert.equal(projectReferenceReceipt(plan).used.length, 2);
    const customUi = projectCustomConnectionProviderUi(connection, 'unverified-image', { localEntries: [{ id: 'unverified-image' }] });
    assert.equal(customUi.supportsReferenceImages, true);
    assert.equal(customUi.referenceCapabilityState, 'unknown');
    assert.equal(withRouteReferenceCapability(model).capabilities, undefined);
    assert.equal(resolveRouteReferenceCapability({ model: { id: 'unassigned' } }), undefined);
});

test('known unsupported references remain disabled even on Gemini routes', () => {
    const model = { id: 'unsupported', capabilities: { referenceImages: { state: 'unsupported', source: 'official-docs', confidence: 'high', maxCount: 4 } } };
    for (const transportId of ['openai-images', 'sillytavern-gemini-proxy']) assert.equal(resolveRouteReferenceCapability({ model, transportId }), undefined);
    assert.equal(projectReferencePreferences({}, { state: 'unsupported', available: true }).enabled, false);
    for (const state of ['unsupported', 'unknown']) {
        const raw = { referenceImages: { state, source: 'official-docs', confidence: 'high', maxCount: 4 } };
        assert.equal(normalizeModelCapabilities(raw, {}, { allowLegacyCurated: true }).referenceImages.state, state);
        const plan = createGenerationPlan({ id: 'evidence-edge', invocation: 'wand', resolved: { providerId: 'linkapi', modelId: 'evidence-edge', transportId: 'openai-images', capabilities: raw }, references });
        assert.equal(plan.resolved.capabilities.referenceImages.state, state);
        assert.equal(plan.references.length, state === 'unsupported' ? 0 : 2);
    }
});

test('trial selection has a client limit without claiming it is a verified model limit', () => {
    const refs = Array.from({ length: 18 }, (_, i) => ({ id: `ref-${i}`, assetId: 'avatar', role: 'host-avatar' }));
    const { plan } = fixture({ refs });
    assert.equal(plan.references.length, 16);
    assert.equal(plan.referencePlan.modelLimit.maxReferences, null);
    assert.equal(plan.referenceOmissions.length, 2);
    assert.equal(plan.referenceOmissions[0].reason, 'client-limit');
    assert.match(projectReferenceReceipt(plan).omitted[0].reason, /extension reference upload limit/);
});

test('selected avatars and previous images POST exact multipart bytes to same-origin edits', async () => {
    const calls = [];
    const config = fixture({ conn: { ...connection, credentialRef: 'custom:123e4567-e89b-42d3-a456-426614174000' } });
    await dispatchProviderRoute({ ...config, transportContext: { apiKey: 'fixture-secret', requestOpenAiImages: () => assert.fail('text callback cannot drop references'), fetchImpl: async (url, init) => { calls.push({ url, init }); return Response.json({ data: [{ b64_json: PNG }] }); } } });
    assert.equal(calls.length, 1);
    const { url, init } = calls[0];
    assert.equal(url, 'https://gateway.example/v1/images/edits');
    assert.equal(init.headers.Authorization, 'Bearer fixture-secret');
    assert.equal(Object.hasOwn(init.headers, 'Content-Type'), false);
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.equal(init.redirect, 'error');
    assert.equal(init.body.get('model'), 'unverified-image');
    assert.match(init.body.get('prompt'), /Illustrate the scene\.[\s\S]*dark hair[\s\S]*corridor scene[\s\S]*4:3/);
    assert.equal(init.body.has('size'), false);
    assert.equal(init.body.has('response_format'), false);
    const files = init.body.getAll('image[]');
    assert.equal(files.length, 2);
    for (const [i, file] of files.entries()) {
        assert.equal(file.name, `reference-${i + 1}.png`);
        assert.equal(file.type, 'image/png');
        assert.deepEqual(Buffer.from(await file.arrayBuffer()), Buffer.from(PNG, 'base64'));
    }
});

test('no references preserves minimal JSON generations, even with unrelated captured assets', async () => {
    const calls = [];
    await dispatchProviderRoute({ ...fixture({ refs: [] }), transportContext: { fetchImpl: async (url, init) => { calls.push({ url, init }); return Response.json({ data: [{ b64_json: PNG }] }); } } });
    assert.equal(calls[0].url, 'https://gateway.example/v1/images/generations');
    assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
    assert.deepEqual(Object.keys(JSON.parse(calls[0].init.body)), ['model', 'prompt']);
    assert.equal(Object.hasOwn(calls[0].init.headers, 'Authorization'), false);
});

test('provider rejection is surfaced once without a fallback that drops references', async () => {
    let calls = 0;
    await assert.rejects(dispatchProviderRoute({ ...fixture(), transportContext: { fetchImpl: async () => { calls++; return Response.json({ error: { message: 'unsupported references' } }, { status: 400 }); } } }));
    assert.equal(calls, 1);
});

test('missing, malformed and URL-only references fail before any network request', async () => {
    for (const images of [{}, { avatar: { url: 'https://other.example/private.png' } }, { avatar: { data: 'not-valid-base64', mimeType: 'image/png' } }]) {
        let calls = 0;
        await assert.rejects(dispatchProviderRoute({ ...fixture({ refs: references.slice(0, 1), images }), transportContext: { fetchImpl: async () => { calls++; throw new Error('unexpected network'); } } }));
        assert.equal(calls, 0);
    }
    const abort = new AbortController(); abort.abort();
    await assert.rejects(buildOpenAiImagesEditRequest({ plan: fixture().plan, prompt: 'scene', signal: abort.signal }), { name: 'AbortError' });
});

test('nonstandard custom paths stay exact without images and reject reference endpoint guessing', async () => {
    const conn = { ...connection, protocol: 'gemini-compatible', generationPath: undefined, generationMethods: { 'gemini-compatible': { baseUrl: 'https://gemini.example' }, 'openai-images': { baseUrl: 'https://images.example', generationPath: '/custom/create' } } };
    delete conn.generationPath;
    const calls = [];
    const transportContext = { fetchImpl: async (url, init) => { calls.push(url); return Response.json({ data: [{ b64_json: PNG }] }); } };
    await dispatchProviderRoute({ ...fixture({ refs: [], conn }), transportContext });
    assert.deepEqual(calls, ['https://images.example/custom/create']);
    await assert.rejects(dispatchProviderRoute({ ...fixture({ conn }), transportContext }), /standard \/images\/generations/);
    assert.equal(calls.length, 1);
    for (const endpoint of ['https://example.com/v1/images/generations?redirect=x', 'https://user:password@example.com/v1/images/generations']) assert.throws(() => openAiImagesEditEndpoint(endpoint));
});
