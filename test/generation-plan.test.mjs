import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationPlan } from '../lib/generation-plan.js';
import { buildReferenceMessageParts } from '../lib/rp/reference-message-parts.js';
import { projectReferenceReceipt } from '../lib/rp/reference-receipt.js';

const baseInput = {
    id: 'plan-1',
    invocation: 'wand',
    target: { chatId: 'chat.jsonl', messageId: 2, messageFingerprint: 'v1-abcd' },
    provider: {
        providerId: 'makersuite',
        modelId: 'gemini-image',
        transport: 'sillyTavernGeminiProxy',
        capabilities: { referenceImages: { maxCount: 2 } },
    },
    prompt: {
        sourceMessage: 'Ava enters the room.',
        focusText: 'enters the room',
        nearbyMessages: [{ text: 'The rain falls.', speaker: 'Sam' }],
        intent: 'scene',
    },
    identities: [{ id: 'character:ava.png', label: 'Ava', kind: 'character', matchedBy: 'focus' }],
    references: [
        { id: 'look:ava', role: 'identity-look', identityId: 'character:ava.png', assetId: 'asset:ava' },
        { id: 'avatar:ava', role: 'host-avatar', identityId: 'character:ava.png', assetId: 'asset:avatar' },
        { id: 'scene:old', role: 'prior-scene', identityId: null, assetId: 'asset:scene' },
    ],
    options: { aspectRatio: '1:1', imageSize: '1K', systemInstruction: 'Draw the scene.' },
    policy: { source: 'manual', idempotencyKey: 'manual:plan-1' },
};

test('creates an immutable plan snapshot and trims only to a known positive reference cap', () => {
    const plan = createGenerationPlan(baseInput);
    baseInput.prompt.sourceMessage = 'mutated';
    baseInput.options.aspectRatio = '16:9';
    assert.equal(plan.prompt.sourceMessage, 'Ava enters the room.');
    assert.equal(plan.options.aspectRatio, '1:1');
    assert.equal(plan.references.length, 2);
    assert.equal(plan.references[0].id, 'avatar:ava');
    assert.equal(Object.isFrozen(plan), true);
    assert.equal(Object.isFrozen(plan.prompt), true);
    assert.throws(() => { plan.prompt.focusText = 'changed'; }, TypeError);
});

test('accepts Director as a first-class generation invocation', () => {
    const plan = createGenerationPlan({ ...baseInput, id: 'director-invocation', invocation: 'director' });
    assert.equal(plan.invocation, 'director');
});

test('captures an immutable complete route snapshot', () => {
    const modelDefinition = {
        id: 'image-model', providerId: 'fixture', connectionId: 'fixture:primary', transportId: 'openAiImages', endpointClass: 'fixture-openai-images',
        source: { kind: 'manual' },
        routeEvidence: { state: 'verified', source: 'official-docs', observedAt: '2026-08-30T00:00:00.000Z', protocol: 'openai-images', requestShapeRevision: 'openai-images-v1' },
    };
    const plan = createGenerationPlan({
        ...baseInput,
        id: 'route-snapshot',
        resolved: {
            connectionId: 'fixture:primary', providerId: 'fixture', modelId: 'image-model', transportId: 'openAiImages',
            endpoint: 'https://fixture.example/v1', endpointClass: 'fixture-openai-images', modelDefinition,
        },
    });

    modelDefinition.connectionId = 'fixture:mutated';
    modelDefinition.endpointClass = 'mutated';
    modelDefinition.routeEvidence.state = 'unverified';
    assert.equal(plan.resolved.connectionId, 'fixture:primary');
    assert.equal(plan.resolved.endpoint, 'https://fixture.example/v1');
    assert.equal(plan.resolved.endpointClass, 'fixture-openai-images');
    assert.equal(plan.resolved.modelDefinition.connectionId, 'fixture:primary');
    assert.equal(plan.resolved.modelDefinition.endpointClass, 'fixture-openai-images');
    assert.equal(plan.resolved.modelDefinition.routeEvidence.state, 'verified');
});

test('captures route confirmation as a generation policy decision', () => {
    const plan = createGenerationPlan({
        ...baseInput,
        id: 'configured-route-confirmation',
        policy: { routeConfirmationAccepted: true },
    });
    assert.equal(plan.policy.routeConfirmationAccepted, true);
});

test('copies direct resolved route evidence into the immutable route snapshot', () => {
    const routeEvidence = { state: 'configured', source: 'user-configured-protocol', observedAt: '2026-08-30T00:00:00.000Z', protocol: 'openai-images', requestShapeRevision: 'openai-images-v1' };
    const plan = createGenerationPlan({
        ...baseInput,
        id: 'direct-route-evidence',
        resolved: { connectionId: 'fixture:primary', providerId: 'fixture', modelId: 'image-model', transportId: 'openAiImages', routeEvidence },
    });
    routeEvidence.state = 'unverified';
    assert.equal(plan.resolved.routeEvidence.state, 'configured');
    assert.equal(Object.isFrozen(plan.resolved.routeEvidence), true);
});

test('unknown caps admit no references and preserve omission reasons', () => {
    const plan = createGenerationPlan({
        ...baseInput,
        provider: { ...baseInput.provider, capabilities: { referenceImages: {} } },
    });
    assert.deepEqual(plan.references, []);
    assert.deepEqual(plan.referenceOmissions.map((item) => [item.candidate.id, item.reason]), [
        ['avatar:ava', 'unknown-cap'],
        ['scene:old', 'unknown-cap'],
    ]);
});



test('zero-capability routes receive no references and retain provider-agnostic plan fields', () => {
    const plan = createGenerationPlan({
        ...baseInput,
        provider: { ...baseInput.provider, capabilities: { referenceImages: { maxCount: 0 } } },
    });
    assert.deepEqual(plan.references, []);
    assert.equal(plan.invocation, 'wand');
    assert.equal(plan.policy.idempotencyKey, 'manual:plan-1');
});




test('retains the bounded scene interpretation on the provider-facing plan', () => {
    const plan = createGenerationPlan({
        ...baseInput,
        scene: {
            sourcePassage: 'Ava raises the lantern.',
            prompt: 'Ava raises the lantern.\nLocation: library.',
            state: { schema: 1, sceneFacts: { location: 'library' } },
            inspection: { title: 'Scene interpretation', confidence: 'high', lines: ['Focus: Ava raises the lantern.'], warnings: [] },
        },
    });

    assert.equal(plan.scene.sourcePassage, 'Ava raises the lantern.');
    assert.equal(plan.scene.state.sceneFacts.location, 'library');
    assert.equal(Object.isFrozen(plan.scene), true);
});



test('reference plan selection order and cap are authoritative without cast heuristics', () => {
    const references = [
        { id: 'a', role: 'host-avatar', identityId: 'a', assetId: 'a' },
        { id: 'b', role: 'host-avatar', identityId: 'b', assetId: 'b' },
        { id: 'previous', role: 'legacy-previous', assetId: 'previous' },
        { id: 'old-look', role: 'identity-look', assetId: 'old' },
    ];
    const plan = createGenerationPlan({ ...baseInput, references,
        prompt: { sourceMessage: 'Only A appears.' },
        options: { castOverrides: [{ identityId: 'b', action: 'exclude' }] },
        referencePlan: { selected: [references[1], references[0], references[2], references[3]], omitted: [] },
        canonSnapshot: { references: [references[3]], assets: {}, omissions: [] },
    });
    assert.deepEqual(plan.references.map(item => item.id), ['b', 'a']);
    assert.deepEqual(plan.referencePlan.selected.map(item => item.id), ['b', 'a']);
    assert.deepEqual(plan.referencePlan.omitted.map(item => [item.id, item.reason]), [['previous', 'provider-cap']]);
    assert.equal('castOverrides' in plan.options, false);
    references[1].id = 'changed';
    assert.equal(plan.references[0].id, 'b');
});

test('final plan records unavailable assets and preserves incoming order without mention ranking', () => {
    const references = [{ id: 'b', role: 'host-avatar', assetId: 'b' }, { id: 'a', role: 'host-avatar', assetId: 'a' }];
    const plan = createGenerationPlan({ ...baseInput, references, availableReferenceIds: ['a'],
        prompt: { sourceMessage: 'b' }, referencePlan: { selected: references, omitted: [] } });
    assert.deepEqual(plan.references.map(item => item.id), ['a']);
    assert.deepEqual(plan.referencePlan.omitted.map(item => [item.id, item.reason]), [['b', 'asset-unavailable']]);
    assert.deepEqual(buildReferenceMessageParts(plan, {}).filter(part => part.type === 'image_url'), []);
});

test('historical saved looks never enter the generated request', () => {
    const look = { id: 'look:old', role: 'identity-look', assetId: 'old' };
    const plan = createGenerationPlan({ ...baseInput, references: [look], canonSnapshot: { references: [look], assets: { old: { data: 'AAAA' } } } });
    assert.deepEqual(plan.references, []);
    assert.deepEqual(buildReferenceMessageParts(plan, plan.referenceAssets), []);
});
