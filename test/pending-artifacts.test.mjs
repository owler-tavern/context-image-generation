import test from 'node:test';
import assert from 'node:assert/strict';
import { createPendingArtifactStore } from '../lib/scene-generation/pending-artifacts.js';

const make = options => { let next = 0; return createPendingArtifactStore({ maxEntries: 4, maxBytes: 5000, maxMetadataBytes: 64, idFactory: () => `id-${++next}`, ...options }); };
const image = { imageData: 'YWJj', mimeType: 'image/png', extra: 'private-extra' };

test('full budget and competing reservations refuse before dispatch without eviction', () => {
    const store = make({ maxBytes: 4300 }); let dispatched = 0;
    const dispatch = () => { const id = store.reserve({ maxImageBytes: 30 }); dispatched++; return id; };
    const first = dispatch();
    assert.throws(dispatch, { code: 'PENDING_ARTIFACT_CAPACITY' });
    assert.equal(dispatched, 1);
    store.retain(first, image);
    assert.throws(dispatch, { code: 'PENDING_ARTIFACT_CAPACITY' });
    assert.equal(store.getArtifact(first).imageData, image.imageData);
    assert.equal(store.discard(first), true);
    assert.equal(store.discard(first), false);
    dispatch(); assert.equal(dispatched, 2);
});

test('retained result shrinks reservation but concurrent results remain bounded', () => {
    const store = make({ maxBytes: 8600 });
    const a = store.reserve({ maxImageBytes: 30 });
    const b = store.reserve({ maxImageBytes: 30 });
    assert.throws(() => store.reserve({ maxImageBytes: 30 }), { code: 'PENDING_ARTIFACT_CAPACITY' });
    store.retain(a, image); store.retain(b, image);
    assert.equal(store.hasRetained(), true);
    assert.equal(store.release(a), true); assert.equal(store.release(a), false);
    assert.ok(store.reserve({ maxImageBytes: 30 }));
    assert.deepEqual(store.getArtifact(b), { imageData: 'YWJj', mimeType: 'image/png' });
});

test('metadata is bounded and copied; events and lists omit image payload', () => {
    const store = make(); const events = [];
    const unsubscribe = store.subscribe(value => events.push(value));
    const metadata = { nested: { label: 'safe' } };
    const id = store.reserve({ maxImageBytes: 3, metadata });
    metadata.nested.label = 'changed';
    const copy = store.getMetadata(id); copy.nested.label = 'changed again';
    assert.equal(store.getMetadata(id).nested.label, 'safe');
    store.retain(id, image);
    assert.equal(JSON.stringify([events, store.list()]).includes(image.imageData), false);
    assert.equal(JSON.stringify(events).includes('private-extra'), false);
    unsubscribe();
    assert.throws(() => store.reserve({ maxImageBytes: 3, metadata: { x: 'a'.repeat(100) } }), /metadata/);
    assert.throws(() => store.reserve({ maxImageBytes: 3, metadata: { x: 1n } }), /metadata/);
});

test('save states block discard until settled, and checkpoint is bounded', () => {
    const store = make(); const id = store.reserve({ maxImageBytes: 3 }); store.retain(id, image);
    store.setState(id, 'saving'); assert.throws(() => store.discard(id), /unresolved/);
    store.setState(id, 'save-indeterminate'); assert.throws(() => store.discard(id), /unresolved/);
    store.checkpoint(id, { filePath: '/image.png' });
    assert.equal(store.list()[0].filePath, '/image.png');
    assert.throws(() => store.checkpoint(id, { filePath: 'x'.repeat(2049) }), /path/);
    store.setState(id, 'failed'); assert.equal(store.discard(id), true);
    const late = store.reserve({ maxImageBytes: 3 }); store.retain(late, image);
    store.setState(late, 'save-indeterminate'); assert.equal(store.release(late), true);
});

test('retain enforces canonical base64, MIME and decoded-size bound', () => {
    const store = make(); const id = store.reserve({ maxImageBytes: 2 });
    for (const bad of [{ imageData: '%%%', mimeType: 'image/png' }, { imageData: 'YR==', mimeType: 'image/png' }, { imageData: 'YQ==', mimeType: 'image/svg+xml' }, image]) assert.throws(() => store.retain(id, bad));
    store.retain(id, { imageData: 'YWI=', mimeType: 'image/jpeg' });
    assert.throws(() => store.retain(id, image));
    store.clear(); assert.equal(store.hasRetained(), false);
    assert.throws(() => createPendingArtifactStore({ maxBytes: Infinity }), /configuration/);
});
