import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createReplayDescriptor, compareReplayDescriptor, createReplayStore, fingerprintReplayBytes } from '../lib/scene-generation/replay-store.js';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
const digest = 'a'.repeat(64);
const descriptor = () => ({ source: 'wand', scene: 'A scene', instructionFingerprint: digest, options: { aspectRatio: '1:1', apiKey: 'secret' }, route: { connectionId: 'c', providerId: 'p', modelId: 'm', revision: 'r', apiKey: 'secret' }, target: { chatId: 'chat', messageId: '1', messageFingerprint: 'v1-12345678', markup: '<img>' }, references: [{ id: 'ref', fingerprint: digest, bytes: 'secret' }], credentials: 'secret', providerResponse: 'secret', systemPrompt: 'secret' });
test('allowlist strips private fields and clones stored descriptors', () => {
    const store = createReplayStore();
    store.begin('one', descriptor());
    const first = store.get('one');
    assert.doesNotMatch(JSON.stringify(first), /secret|markup|systemPrompt/);
    first.route.modelId = 'changed';
    assert.equal(store.get('one').route.modelId, 'm');
    assert.deepEqual(store.list(), [{ id: 'one', active: true }]);
});
test('completed entries expire on idle and get updates LRU', () => {
    let time = 0;
    const store = createReplayStore({ now: () => time, maxEntries: 2, idleMs: 10 });
    store.begin('a', descriptor()); store.complete('a');
    time = 2; store.begin('b', descriptor()); store.complete('b');
    time = 3; store.get('a');
    store.begin('c', descriptor()); store.complete('c');
    assert.equal(store.get('b'), null);
    time = 12; assert.ok(store.peek('a'));
    time = 13; assert.equal(store.peek('a'), null);
    assert.equal(store.peek('c'), null);
});
test('active entries are pinned and capacity fails without eviction', () => {
    let time = 0;
    const store = createReplayStore({ now: () => time, maxEntries: 1, maxActive: 1, idleMs: 1 });
    store.begin('active', descriptor()); time = 5;
    assert.ok(store.get('active'));
    assert.throws(() => store.begin('other', descriptor()), /capacity/);
    assert.ok(store.get('active'));
    assert.equal(store.complete('active'), true);
    store.begin('other', descriptor()); store.complete('other');
    assert.equal(store.get('active'), null);
    store.dispose(); assert.throws(() => store.get('other'), /disposed/);
});
test('changed route, target, reference bytes or settings require review', async () => {
    const base = createReplayDescriptor(descriptor());
    assert.deepEqual(compareReplayDescriptor(base, base), { matches: true, reason: null });
    for (const [field, mutate] of [
        ['route', (d) => { d.route.revision = 'other'; }],
        ['target', (d) => { d.target.messageFingerprint = 'v1-87654321'; }],
        ['references', (d) => { d.references[0].fingerprint = 'b'.repeat(64); }],
        ['settings', (d) => { d.instructionFingerprint = 'b'.repeat(64); }],
    ]) { const changed = structuredClone(base); mutate(changed); assert.equal(compareReplayDescriptor(base, changed).reason, field); }
    const changed = structuredClone(base); changed.references[0].fingerprint = '';
    assert.equal(compareReplayDescriptor(base, changed).reason, 'references');
    assert.notEqual(await fingerprintReplayBytes('one'), await fingerprintReplayBytes('two'));
});
test('bounds and duplicate ids are enforced', () => {
    assert.throws(() => createReplayStore({ maxEntries: 33 }), RangeError);
    assert.throws(() => createReplayStore({ idleMs: 1800001 }), RangeError);
    const store = createReplayStore(); store.begin('a', descriptor());
    assert.throws(() => store.begin('a', descriptor()), /exists/);
    assert.equal(store.remove('a'), true);
    store.begin('a', descriptor()); store.clear(); assert.equal(store.get('a'), null);
});

test('unsafe or oversized content fails closed without truncating replay values', () => {
    const input = descriptor();
    input.scene = 'x'.repeat(102401);
    assert.throws(() => createReplayDescriptor(input), /bounded scene/);
    input.scene = 'data:image/png;base64,AAAA';
    assert.throws(() => createReplayDescriptor(input), /bounded scene/);
    input.scene = 'A scene'; input.route.modelId = 'x'.repeat(257);
    assert.throws(() => createReplayDescriptor(input), /exceeds/);
    input.route.modelId = 'm'; input.target.messageId = 0; input.route.revision = 0;
    const clean = createReplayDescriptor(input);
    assert.deepEqual(compareReplayDescriptor(clean, clean), { matches: true, reason: null });
});
