import assert from 'node:assert/strict';
import { getProviderDefinition } from '../lib/providers/registry.js';
import { projectProviderUi, projectCustomConnectionProviderUi } from '../lib/providers/ui-projection.js';
import { resolveRouteReferenceCapability, withRouteReferenceCapability } from '../lib/providers/reference-capability.js';
import { resolveCustomModelRoute, migrateCustomConnections } from '../lib/providers/custom-connections.js';
import { createGenerationPlan } from '../lib/generation-plan.js';
import { buildGenerationMessages } from '../lib/rp/reference-message-parts.js';
import { buildGeminiProxyRequest } from '../lib/providers/gemini-proxy.js';
import { buildLinkApiNanoRequest } from '../lib/providers/linkapi-gemini-native.js';

for (const [id, count] of [['gemini-2.5-flash-image', 3], ['gemini-3.1-flash-image-preview', 4], ['gemini-3-pro-image-preview', 14], ['gemini-nano-banana-2.1', 4]]) {
    const ui = projectProviderUi('linkapi', id);
    assert.equal(ui.supportsReferenceImages, true);
    assert.equal(ui.referenceImageMaxCount, count);
}
assert.equal(projectProviderUi('linkapi', 'gpt-image-2-c').supportsReferenceImages, false);
for (const kind of ['manual', 'fetched']) {
    const model = { id: 'new-image-model', source: { kind }, transportId: 'sillyTavernGeminiProxy' };
    assert.equal(projectProviderUi('linkapi', model.id, { localEntries: [model] }).supportsReferenceImages, true);
    assert.equal(resolveRouteReferenceCapability({ model }).maxCount, 4);
    assert.deepEqual(resolveRouteReferenceCapability({ model: { ...model, transportId: 'openAiImages' } }), { maxCount: 16, state: 'unknown' });
    assert.equal(resolveRouteReferenceCapability({ model: { ...model, id: 'gemini-name-only', transportId: null } }), undefined);
}

const connection = { schema: 1, id: 'connection:11111111-1111-4111-8111-111111111111', label: 'LinkAPI custom', protocol: 'gemini-compatible', baseUrl: 'https://api.linkapi.ai', modelsPath: '/v1/models', enabled: true };
const store = migrateCustomConnections({ connections: { [connection.id]: connection }, models: { [connection.id]: [{ id: 'new-gemini', source: { kind: 'fetched' } }] } });
const model = store.models[connection.id][0];
const route = resolveCustomModelRoute(connection, model);
assert.ok(route);
const ui = projectCustomConnectionProviderUi(connection, model.id, { localEntries: [model] });
assert.equal(ui.supportsReferenceImages, true);
assert.equal(ui.referenceCapabilityState, 'supported');
assert.equal(ui.referenceImageMaxCount, 4);
const decorated = withRouteReferenceCapability(model, route);
assert.equal(decorated.routeEvidence.state, model.routeEvidence.state);
const plan = createGenerationPlan({ id: 'reference-check', invocation: 'wand', provider: { providerId: connection.id, modelId: model.id, capabilities: decorated.capabilities }, resolved: { providerId: connection.id, modelId: model.id, transportId: route.transportId, modelDefinition: decorated }, prompt: { sourceMessage: 'A scene' }, references: [{ id: 'avatar', role: 'host-avatar', assetId: 'avatar-image' }, { id: 'previous', role: 'legacy-previous', assetId: 'previous-image' }] });
assert.equal(plan.references.length, 2);
assert.equal(plan.resolved.capabilities.referenceImages.maxCount, 4);
const messages = buildGenerationMessages(plan, { 'avatar-image': { data: 'AAAA', mimeType: 'image/png' }, 'previous-image': { data: 'BBBB', mimeType: 'image/png' } });
const request = buildGeminiProxyRequest({ model: model.id, messages });
assert.equal(request.messages.flatMap((message) => Array.isArray(message.content) ? message.content : []).filter((part) => part.type === 'image_url').length, 2);
const native = buildLinkApiNanoRequest({ messages });
assert.equal(native.contents[0].parts.filter((part) => part.inlineData).length, 2);
const imagesConnection = { ...connection, protocol: 'openai-images', generationPath: '/v1/images/generations' };
assert.equal(projectCustomConnectionProviderUi(imagesConnection, 'text-model', { localEntries: [{ id: 'text-model' }] }).supportsReferenceImages, true);
assert.equal(projectCustomConnectionProviderUi(imagesConnection, 'text-model', { localEntries: [{ id: 'text-model' }] }).referenceCapabilityState, 'unknown');
const mixed = { ...imagesConnection, generationMethods: { 'openai-images': { baseUrl: 'https://linkapi.ai', generationPath: '/v1/images/generations' }, 'gemini-compatible': { baseUrl: 'https://api.linkapi.ai' } } };
const mixedModels = [{ id: 'arbitrary-name', transportId: 'sillytavern-gemini-proxy' }, { id: 'gemini-name-with-images-route', transportId: 'openai-images' }, { id: 'unassigned' }];
assert.equal(projectCustomConnectionProviderUi(mixed, mixedModels[0].id, { localEntries: mixedModels }).supportsReferenceImages, true);
assert.equal(projectCustomConnectionProviderUi(mixed, mixedModels[1].id, { localEntries: mixedModels }).supportsReferenceImages, true);
assert.equal(projectCustomConnectionProviderUi(mixed, mixedModels[2].id, { localEntries: mixedModels }).supportsReferenceImages, false);
const capped = createGenerationPlan({ id: 'cap-check', invocation: 'wand', provider: { providerId: connection.id, modelId: model.id, capabilities: decorated.capabilities }, references: Array.from({ length: 6 }, (_, index) => ({ id: `image-${index}`, role: 'host-avatar', assetId: `asset-${index}` })) });
assert.equal(capped.references.length, 4);
assert.equal(getProviderDefinition('linkapi').models.length, 5);
console.log('PASS: preset limits, Gemini and unverified Images controls, custom reload, plan reference retention, proxy/native serialization, unassigned route exclusion.');
