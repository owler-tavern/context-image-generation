import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createProductionGenerationEntrypoints,
    registerProductionGenerationEntrypoints,
} from '../lib/scene-generation/production-entrypoints.js';
import { normalizeGenerationRequest } from '../lib/scene-generation/contracts.js';
import { handleImageArrowNavigation } from '../lib/rp/image-navigation.js';

function createAuthorityHarness(fakeKernel) {
    const fakeMessageDelivery = { deliver: async () => true };
    const fakePreviewDelivery = { deliver: async ({ artifact }) => `data:${artifact.mimeType};base64,${artifact.imageData}` };
    const rendered = [];
    const handlers = {};
    const entrypoints = createProductionGenerationEntrypoints({
        kernel: fakeKernel,
        messageDelivery: fakeMessageDelivery,
        previewGalleryDelivery: fakePreviewDelivery,
        onMessageRendered: async (messageId) => { rendered.push(messageId); },
    });
    registerProductionGenerationEntrypoints(entrypoints, {
        registerWand: (handler) => { handlers.wand = handler; },
        registerSlash: (handler) => { handlers.slash = handler; },
        registerCharacterMessageRendered: (handler) => { handlers.characterRendered = handler; },
        registerUserMessageRendered: (handler) => { handlers.userRendered = handler; },
    });

    return {
        clickWand: () => handlers.wand({ prompt: 'current scene', sender: 'Mira', messageId: 2, focusText: null, target: { chatId: 'chat', messageId: 2, messageFingerprint: 'fp' } }),
        runSlash: (prompt) => handlers.slash(prompt),
        clickRetry: (input) => entrypoints.generateFromRetry(input),
        navigatePastLastImage: async () => handleImageArrowNavigation({ owned: true, direction: 'next', currentIndex: 1, mediaLength: 2 }),
        renderMessageWithAutoPreviouslyEnabled: async () => {
            await handlers.characterRendered(7);
            await handlers.userRendered(8);
            return { auto_generate: 'all', dispatched: false };
        },
        rendered,
    };
}

test('only explicit wand, slash and Retry actions reach the injected generation authority', async () => {
    const dispatched = [];
    const fakeArtifact = { imageData: 'AA==', mimeType: 'image/png' };
    const fakeKernel = { generate: async request => (dispatched.push(request.source), { artifact: fakeArtifact, plan: {}, request }) };
    const harness = createAuthorityHarness(fakeKernel);
    await harness.clickWand();
    await harness.runSlash('a moonlit castle');
    await harness.clickRetry({ originRunId: 'run:1', destination: 'message', prompt: 'current scene' });
    await harness.navigatePastLastImage();
    await harness.renderMessageWithAutoPreviouslyEnabled();

    assert.deepEqual(dispatched, ['wand', 'slash', 'retry']);
    assert.deepEqual(harness.rendered, [7, 8]);

});

test('wand and slash each reach the fake kernel exactly once', async () => {
    const counts = { wand: 0, slash: 0 };
    const fakeKernel = {
        generate: async (request) => {
            counts[request.source] += 1;
            return { artifact: { imageData: 'AA==', mimeType: 'image/png' }, plan: {}, request };
        },
    };
    const harness = createAuthorityHarness(fakeKernel);

    await harness.clickWand();
    await harness.runSlash('castle');

    assert.deepEqual(counts, { wand: 1, slash: 1 });
});

test('Retry preserves the originating run and routes delivery through the kernel', async () => {
    const requests = [];
    const fakeKernel = {
        async generate(request, { deliver }) {
            requests.push(request);
            const artifact = { imageData: 'AA==', mimeType: 'image/png' };
            return { deliveryResult: await deliver({ artifact, request }) };
        },
    };
    const harness = createAuthorityHarness(fakeKernel);

    await assert.rejects(harness.clickRetry({ destination: 'message', prompt: 'scene' }), /original run ID/u);
    await assert.rejects(harness.clickRetry({ originRunId: 'run:1', destination: 'attachment', prompt: 'scene' }), /Unsupported delivery destination/u);

    const target = { chatId: 'chat', messageId: 2, messageFingerprint: 'fp' };
    assert.equal(await harness.clickRetry({ originRunId: 'run:1', destination: 'message', prompt: 'scene', target }), true);
    assert.equal(await harness.clickRetry({ originRunId: 'run:2', destination: 'preview-gallery', prompt: 'scene' }), 'data:image/png;base64,AA==');
    assert.deepEqual(requests.map(({ source, originRunId, destination }) => [source, originRunId, destination]), [
        ['retry', 'run:1', 'message'],
        ['retry', 'run:2', 'preview-gallery'],
    ]);
    assert.deepEqual(requests[0].target, target);
});

test('rejected source values never reach a provider dispatcher', async () => {
    let dispatches = 0;
    const fakeDispatcher = async () => { dispatches += 1; };

    for (const source of ['settings', 'swipe', 'automation', 'iteration', 'cinematic', 'director']) {
        await assert.rejects(async () => {
            const request = normalizeGenerationRequest({ source, destination: 'message', prompt: 'x' });
            await fakeDispatcher(request);
        }, /Unsupported generation source/u);
    }

    assert.equal(dispatches, 0);
});
