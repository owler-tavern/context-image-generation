import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunCoordinator } from '../lib/generation-coordinator.js';
import { createSceneGenerationKernel } from '../lib/scene-generation/kernel.js';
import { attachNormalizedProviderError, normalizeProviderError } from '../lib/providers/errors.js';

const plan = { id: 'cancel-fixture', idempotencyKey: 'cancel-fixture' };

test('explicit coordinator cancellation survives repeated provider normalization', async () => {
    const coordinator = createRunCoordinator();
    let started;
    const running = new Promise(resolve => { started = resolve; });
    let settle;
    const pending = coordinator.enqueue(plan, async () => { started(); return new Promise(resolve => { settle = resolve; }); });
    await running;
    assert.equal(coordinator.cancel('run:1'), true);
    await assert.rejects(pending, error => {
        assert.equal(error.name, 'AbortError');
        const normalized = attachNormalizedProviderError(error);
        assert.equal(normalized.category, 'cancelled');
        assert.equal(normalizeProviderError(normalized).userMessage, 'Image generation cancelled.');
        return true;
    });
    settle({});
    assert.equal(coordinator.get('run:1').state, 'cancelled');
});

test('an AbortError after commit is a failed save, not user cancellation', async () => {
    const coordinator = createRunCoordinator();
    await assert.rejects(coordinator.enqueue(plan, async (_signal, { beginCommit }) => {
        beginCommit();
        throw Object.assign(new Error('save aborted'), { name: 'AbortError' });
    }), error => {
        assert.notEqual(normalizeProviderError(error).category, 'cancelled');
        return true;
    });
    assert.equal(coordinator.get('run:1').state, 'failed');
    assert.equal(coordinator.cancel('run:1'), false);
});

test('an unrequested pre-commit AbortError remains a provider failure', async () => {
    const coordinator = createRunCoordinator();
    await assert.rejects(coordinator.enqueue(plan, async signal => {
        assert.equal(signal.aborted, false);
        throw Object.assign(new Error('download timeout'), { name: 'AbortError' });
    }), error => {
        assert.notEqual(normalizeProviderError(error).category, 'cancelled');
        return true;
    });
    assert.equal(coordinator.get('run:1').state, 'failed');
});

test('a cancellation-shaped persistence error remains failed after commit', async () => {
    const coordinator = createRunCoordinator();
    await assert.rejects(coordinator.enqueue(plan, async (_signal, { beginCommit }) => {
        beginCommit();
        throw Object.assign(new Error('persistence aborted'), { name: 'AbortError', category: 'cancelled', code: 'ABORTED' });
    }), error => {
        assert.notEqual(normalizeProviderError(error).category, 'cancelled');
        return true;
    });
    assert.equal(coordinator.get('run:1').state, 'failed');
});

test('a provider that ignores abort cannot deliver its late result after cancellation', async () => {
    const coordinator = createRunCoordinator({ maxConcurrent: 1 });
    let release, started;
    const dispatchStarted = new Promise(resolve => { started = resolve; });
    const response = new Promise(resolve => { release = resolve; });
    let deliveries = 0;
    const kernel = createSceneGenerationKernel({
        capture: async () => ({}), collectReferences: async () => ({}),
        createCoordinationPlan: () => plan, createPlan: () => plan,
        generationKey: () => 'cancel-fixture', coordinateEarly: (_key, execute, capturedPlan) => coordinator.enqueue(capturedPlan, execute),
        dispatch: async () => { started(); return response; },
    });
    const pending = kernel.generate({ source: 'wand', destination: 'message', prompt: 'scene' }, { deliver: async () => { deliveries++; } });
    await dispatchStarted;
    coordinator.cancel('run:1');
    await assert.rejects(pending, { name: 'AbortError' });
    // This queued sentinel can start only after the cancelled operation itself
    // finishes, not merely after its caller receives the cancellation notice.
    const drained = coordinator.enqueue({ id: 'barrier', idempotencyKey: 'barrier' }, async () => 'drained');
    assert.equal(coordinator.get('run:2').state, 'queued');
    release({ imageData: 'late paid bytes', mimeType: 'image/png' });
    assert.equal(await drained, 'drained');
    assert.equal(deliveries, 0);
    assert.equal(coordinator.get('run:1').state, 'cancelled');
});
