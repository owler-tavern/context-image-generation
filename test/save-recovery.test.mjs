import test from 'node:test';
import assert from 'node:assert/strict';
import { createPendingArtifactStore } from '../lib/scene-generation/pending-artifacts.js';
import { createSaveRecoveryController } from '../lib/scene-generation/save-recovery.js';

const image = { imageData: 'YWJj', mimeType: 'image/png' };
function setup(options = {}) {
    let next = 0;
    const store = createPendingArtifactStore({ idFactory: () => `id-${++next}` });
    const controller = createSaveRecoveryController({ store, saveWaitMs: 5, ...options });
    const reserve = () => { const id = store.reserve({ maxImageBytes: 3 }); store.retain(id, image); return id; };
    return { store, controller, reserve };
}
function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('upload failure keeps image and exposes only a fixed safe error', async () => {
    const failures = [];
    const { store, controller, reserve } = setup({ onFailure: (...args) => failures.push(args) });
    const id = reserve();
    await assert.rejects(controller.deliver(id, () => { throw new Error('secret path and provider response'); }), error => {
        assert.equal(error.code, 'PENDING_IMAGE_SAVE');
        assert.equal(error.message.includes('secret'), false);
        assert.equal('cause' in error, false);
        return true;
    });
    assert.equal(store.list()[0].state, 'failed');
    assert.deepEqual(store.getArtifact(id), image);
    assert.equal(failures.length, 1);
    assert.equal(failures[0][1].code, 'PENDING_IMAGE_SAVE');
});

test('gallery failure retains checkpoint and retry reuses the known path', async () => {
    const { store, controller, reserve } = setup();
    const id = reserve(); let uploads = 0, galleries = 0;
    const persist = () => {
        let path = store.list().find(entry => entry.id === id).filePath;
        if (!path) { uploads++; path = '/saved/image.png'; store.checkpoint(id, { filePath: path }); }
        galleries++;
        if (galleries === 1) throw new Error('gallery failed');
        return { path, gallery: false };
    };
    await assert.rejects(controller.deliver(id, persist), { code: 'PENDING_IMAGE_SAVE' });
    assert.equal(store.list()[0].filePath, '/saved/image.png');
    assert.deepEqual(await controller.retry(id, persist), { path: '/saved/image.png', gallery: false });
    assert.equal(uploads, 1); assert.equal(galleries, 2); assert.deepEqual(store.list(), []);
});

test('deadline marks indeterminate while preserving the lease and blocking duplicate writes', async () => {
    const events = []; const gate = deferred(); let writes = 0;
    const { store, controller, reserve } = setup({ onIndeterminate: id => events.push(['indeterminate', id]), onSaved: (id, result) => events.push(['saved', id, result]) });
    const id = reserve();
    const save = controller.deliver(id, () => { writes++; return gate.promise; }, { earlyResult: 'early', markIndeterminate: value => events.push(['mark', value]) });
    assert.deepEqual(await controller.retry(id, () => { writes++; }), { status: 'busy' });
    await delay(25);
    assert.equal(store.list()[0].state, 'save-indeterminate');
    assert.deepEqual(store.getArtifact(id), image);
    assert.throws(() => store.discard(id), /unresolved/);
    assert.deepEqual(await controller.retry(id, () => { writes++; }), { status: 'busy' });
    assert.equal(writes, 1);
    gate.resolve({ ok: true });
    assert.deepEqual(await save, { ok: true });
    assert.deepEqual(events, [['mark', 'early'], ['indeterminate', id], ['saved', id, { ok: true }]]);
    assert.deepEqual(store.list(), []);
});

test('late failure settles once and remains retryable even if observers throw', async () => {
    const gate = deferred(); let failed = 0;
    const { store, controller, reserve } = setup({ onIndeterminate() { throw Error('observer'); }, onFailure() { failed++; throw Error('observer'); } });
    const id = reserve();
    const save = controller.deliver(id, () => gate.promise, { markIndeterminate() { throw Error('observer'); } });
    await delay(25);
    gate.reject(Error('private'));
    await assert.rejects(save, { code: 'PENDING_IMAGE_SAVE' });
    assert.equal(failed, 1); assert.equal(store.list()[0].state, 'failed');
    assert.equal(await controller.retry(id, () => 'saved'), 'saved');
    assert.deepEqual(store.list(), []);
});

test('reserved entries are refused and observer failures do not mask success', async () => {
    const { store, controller } = setup({ onSaved() { throw Error('observer'); } });
    const id = store.reserve({ maxImageBytes: 3 });
    assert.throws(() => controller.retry(id, () => {}), /not ready/);
    store.retain(id, image);
    assert.equal(await controller.deliver(id, () => false), false);
    assert.deepEqual(store.list(), []);
});
