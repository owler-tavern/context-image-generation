import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunCoordinator } from '../lib/generation-coordinator.js';
import { createSceneGenerationKernel } from '../lib/scene-generation/kernel.js';
import { createPendingArtifactStore } from '../lib/scene-generation/pending-artifacts.js';
import { createSaveRecoveryController } from '../lib/scene-generation/save-recovery.js';

const image = { imageData: 'YWJj', mimeType: 'image/png' };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const req = (id, chat = id) => ({ source: 'wand', destination: 'message', prompt: 'scene', id, chat });
function fixture({ maxEntries = 4, dispatch: customDispatch, onSaved, onFailure } = {}) {
    let ids = 0, dispatches = 0;
    const store = createPendingArtifactStore({ maxEntries, maxBytes: 100000, maxMetadataBytes: 128, idFactory: () => `pending-${++ids}` });
    const controller = createSaveRecoveryController({ store, saveWaitMs: 5, onSaved, onFailure });
    const coordinator = createRunCoordinator({ maxConcurrent: 2, resourceKey: plan => plan.target.chatId });
    const recovery = {
        reserve: () => store.reserve({ maxImageBytes: 3 }),
        retain: (id, artifact) => store.retain(id, artifact),
        release: id => store.release(id),
        failed: id => { if (store.list().some(entry => entry.id === id)) store.setState(id, 'failed'); },
        deliver: (...args) => controller.deliver(...args),
    };
    const kernel = createSceneGenerationKernel({
        capture: async request => ({ request }),
        collectReferences: async () => ({}),
        createPlan: ({ request }) => ({ id: request.id, idempotencyKey: request.id, target: { chatId: request.chat, messageId: request.id } }),
        generationKey: request => request.id,
        coordinate: (_key, execute, plan) => coordinator.enqueue(plan, execute),
        dispatch: async (...args) => { dispatches++; return customDispatch ? customDispatch(...args) : image; },
        artifactRecovery: recovery,
    });
    return { store, controller, coordinator, kernel, dispatches: () => dispatches };
}
const generate = (f, request, deliver) => f.kernel.generate(request, { deliver });
const waitFor = (subscribe, predicate) => new Promise(resolve => {
    const unsubscribe = subscribe(event => { if (predicate(event)) { unsubscribe(); resolve(event); } });
});

test('capacity blocks paid dispatch, and failed upload retries the retained bytes without regeneration', { timeout: 2000 }, async () => {
    const f = fixture({ maxEntries: 1 });
    await assert.rejects(generate(f, req('one'), async () => { throw Error('upload'); }), { code: 'PENDING_IMAGE_SAVE' });
    const [{ id, state }] = f.store.list(); assert.equal(state, 'failed');
    assert.deepEqual(f.store.getArtifact(id), image);
    await assert.rejects(generate(f, req('two'), async () => true), { code: 'PENDING_ARTIFACT_CAPACITY' });
    assert.equal(f.dispatches(), 1);
    let saved; await f.controller.retry(id, async () => { saved = f.store.getArtifact(id); return true; });
    assert.deepEqual(saved, image); assert.equal(f.dispatches(), 1); assert.equal(f.store.list().length, 0);
});

test('hung writes release slots but retain chat fence until actual completion and reconcile once', { timeout: 2000 }, async () => {
    const writes = [deferred(), deferred()]; const saved = []; const failed = [];
    const f = fixture({ onSaved: id => saved.push(id), onFailure: id => failed.push(id) });
    const a = generate(f, req('a', 'chat-a'), () => writes[0].promise);
    const b = generate(f, req('b', 'chat-b'), () => writes[1].promise);
    await Promise.all([a, b]);
    assert.equal(f.store.list().filter(x => x.state === 'save-indeterminate').length, 2);
    let sameStarted = false;
    const same = generate(f, req('same', 'chat-a'), async () => { sameStarted = true; return true; });
    const third = generate(f, req('c', 'chat-c'), async () => true);
    await third; assert.equal(f.dispatches(), 3); assert.equal(sameStarted, false);
    const sameRunning = waitFor(f.coordinator.subscribe, e => e.to === 'running' && e.runId === 'run:3');
    writes[0].resolve(true); await sameRunning; await same;
    writes[1].reject(Error('late failure'));
    await waitFor(f.coordinator.subscribe, e => e.to === 'failed' && e.runId === 'run:2');
    assert.equal(f.dispatches(), 4);
    assert.equal(saved.filter(x => x === 'pending-1').length, 1);
    assert.equal(failed.filter(x => x === 'pending-2').length, 1);
    assert.deepEqual(f.store.list().map(x => x.state), ['failed']);
    assert.equal(f.store.release('pending-1'), false);
});

test('ignored abort after dispatch retains paid bytes and never attaches', { timeout: 2000 }, async () => {
    const output = deferred(); const dispatched = deferred(); let attachments = 0;
    const f = fixture({ dispatch: async () => { dispatched.resolve(); return output.promise; } });
    const run = generate(f, req('cancel'), async () => { attachments++; return true; });
    await dispatched.promise;
    const cancelled = assert.rejects(run, { name: 'AbortError' });
    assert.equal(f.coordinator.cancel('run:1'), true); await cancelled;
    const failed = waitFor(f.store.subscribe, entries => entries.some(e => e.state === 'failed'));
    output.resolve(image); await failed;
    assert.equal(attachments, 0); assert.deepEqual(f.store.getArtifact(f.store.list()[0].id), image);
});

test('default admission preserves one full output bound and admits another only after actual shrink', () => {
    const store = createPendingArtifactStore();
    const first = store.reserve({ maxImageBytes: 32 * 1024 * 1024 });
    assert.throws(() => store.reserve({ maxImageBytes: 32 * 1024 * 1024 }), error => error.code === 'PENDING_ARTIFACT_CAPACITY');
    store.retain(first, { imageData: 'iVBORw0KGgo=', mimeType: 'image/png' });
    assert.ok(store.reserve({ maxImageBytes: 32 * 1024 * 1024 }));
});

test('decoded bytes survive later dispatch bookkeeping failure and can be saved without regeneration', { timeout: 2000 }, async () => {
    let deliveries = 0;
    const f = fixture({ dispatch: async (_plan, _signal, context) => {
        context.retainArtifact(image);
        throw new Error('optional bookkeeping failed');
    } });
    await assert.rejects(generate(f, req('bookkeeping'), async () => { deliveries++; }), { code: 'PENDING_IMAGE_SAVE' });
    const [{ id, state }] = f.store.list();
    assert.equal(state, 'failed');
    assert.deepEqual(f.store.getArtifact(id), image);
    assert.equal(deliveries, 0);
    assert.equal(f.dispatches(), 1);
    let saved;
    await f.controller.retry(id, async () => { saved = f.store.getArtifact(id); return true; });
    assert.deepEqual(saved, image);
    assert.equal(f.dispatches(), 1);
    assert.equal(f.store.list().length, 0);
});


test('cancelling a queued run cannot release another operation’s chat fence', { timeout: 2000 }, async () => {
    const f = fixture(); const write = deferred();
    await generate(f, req('owner', 'shared'), () => write.promise);
    const queuedB = waitFor(f.coordinator.subscribe, event => event.runId === 'run:2' && event.to === 'queued');
    const b = generate(f, req('b', 'shared'), async () => true);
    await queuedB;
    const rejected = assert.rejects(b, { name: 'AbortError' });
    const queuedC = waitFor(f.coordinator.subscribe, event => event.runId === 'run:3' && event.to === 'queued');
    let cStarted = false;
    const c = generate(f, req('c', 'shared'), async () => { cStarted = true; return true; });
    await queuedC;
    assert.equal(f.coordinator.cancel('run:2'), true);
    await rejected;
    assert.equal(cStarted, false);
    assert.equal(f.coordinator.get('run:3').state, 'queued');
    assert.equal(f.dispatches(), 1);
    const cRunning = waitFor(f.coordinator.subscribe, event => event.runId === 'run:3' && event.to === 'running');
    write.resolve(true); await cRunning; await c;
    assert.equal(cStarted, true);
    assert.equal(f.dispatches(), 2);
});

test('synchronous queued cancellation returns the original rejected promise', { timeout: 2000 }, async () => {
    const coordinator = createRunCoordinator(); let called = false;
    coordinator.subscribe(event => { if (event.to === 'queued') coordinator.cancel(event.runId); });
    const result = coordinator.enqueue({ id: 'cancel-in-observer' }, async () => { called = true; });
    assert.ok(result instanceof Promise);
    assert.equal(result.runId, 'run:1');
    await assert.rejects(result, { name: 'AbortError' });
    assert.equal(called, false);
});
