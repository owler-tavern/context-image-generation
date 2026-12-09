import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyArtifactReceipt, validateArtifactFilePath, readHostArtifactJson } from '../lib/scene-generation/artifact-receipts.js';
import { getMessageFingerprint } from '../lib/rp-target.js';

const id = 'cig_1';
const url = '/fake/image.png';
const headers = () => ({ 'Content-Type': 'application/json', 'X-CSRF-Token': 'token' });
const response = value => new Response(JSON.stringify(value), { status: 200 });
const gallery = entries => ({ extension_settings: { 'context-image-generation': { gallery: entries } } });
const run = (payload, extras = {}) => verifyArtifactReceipt({ kind: 'gallery', id, url, getHeaders: headers, fetchImpl: async () => response(payload), ...extras });
const message = { name: 'A', mes: 'Hello', send_date: 'today', extra: { media: [{ cig_artifact_id: id, url }] } };
const target = { messageId: 0, messageFingerprint: getMessageFingerprint(message) };
const chat = { chatId: 'chat', requestBody: { avatar_url: 'Character #1.png', file_name: '100% story' } };

test('gallery requires an existing entry with exact id and path', async () => {
    assert.deepEqual(await run({ settings: JSON.stringify(gallery([{ id, url }])) }), { status: 'confirmed' });
    assert.deepEqual(await run(gallery([])), { status: 'confirmed-absent' });
    assert.deepEqual(await run(gallery([{ id, url: '/fake/other.png' }])), { status: 'confirmed-absent' });
    assert.deepEqual(await run(gallery([{ url }])), { status: 'confirmed-absent' });
    assert.deepEqual(await run(gallery([]), { id: undefined }), { status: 'indeterminate' });
});

test('captured single and group requests use exact bodies and target fingerprint', async () => {
    const calls = [];
    const fetchImpl = async (endpoint, options) => { calls.push([endpoint, options]); return response({ chat: [{}, message] }); };
    const base = { kind: 'message', id, url, target, chat, getHeaders: headers, fetchImpl };
    assert.deepEqual(await verifyArtifactReceipt(base), { status: 'confirmed' });
    assert.deepEqual(await verifyArtifactReceipt({ ...base, target: { ...target, messageFingerprint: 'wrong' } }), { status: 'confirmed-absent' });
    assert.deepEqual(await verifyArtifactReceipt({ ...base, target: { ...target, messageId: 1 } }), { status: 'confirmed-absent' });
    const group = { chatId: 'g', groupId: 'g', requestBody: { id: 'g' } };
    assert.deepEqual(await verifyArtifactReceipt({ ...base, chat: group }), { status: 'confirmed' });
    assert.equal(calls[0][0], '/api/chats/get');
    assert.deepEqual(JSON.parse(calls[0][1].body), chat.requestBody);
    assert.equal(calls[3][0], '/api/chats/group/get');
    assert.deepEqual(JSON.parse(calls[3][1].body), group.requestBody);
    assert.equal(calls[0][1].redirect, 'error');
    assert.equal(calls[0][1].credentials, 'same-origin');
});

test('unsafe inputs never cause I/O', async () => {
    let calls = 0;
    const fetchImpl = async () => { calls++; return response({}); };
    for (const bad of ['//evil/x.png', 'https://evil/x.png', '/api/settings/get.png', '/user/images/../x.png', '/user/images/%2e%2e/x.png', '/fake/x.png?q=1', '/fake/\\x.png', '/fake/x.png#frag']) {
        assert.throws(() => validateArtifactFilePath(bad), TypeError);
        assert.equal((await verifyArtifactReceipt({ kind: 'gallery', id, url: bad, getHeaders: headers, fetchImpl })).status, 'indeterminate');
    }
    assert.equal(validateArtifactFilePath('gallery/cig_1.png'), 'gallery/cig_1.png');
    for (const badChat of [{}, { requestBody: { avatar_url: '../x', file_name: 'a' } }, { groupId: 'g', requestBody: { id: 'g', extra: 'x' } }]) {
        assert.equal((await verifyArtifactReceipt({ kind: 'message', id, url, chat: badChat, target, getHeaders: headers, fetchImpl })).status, 'indeterminate');
    }
    assert.equal(calls, 0);
});

test('malformed, oversized, and stalled reads are indeterminate', async () => {
    const invalid = new Response(new Uint8Array([0xff]));
    assert.equal((await run(null, { fetchImpl: async () => invalid })).status, 'indeterminate');
    const huge = new Response(new Uint8Array(32 * 1024 * 1024 + 1));
    assert.equal((await run(null, { fetchImpl: async () => huge })).status, 'indeterminate');
    assert.equal((await run(null, { fetchImpl: () => new Promise(() => {}), timeoutMs: 20 })).status, 'indeterminate');
    const stalled = new Response(new ReadableStream({ pull() { return new Promise(() => {}); } }));
    assert.equal((await run(null, { fetchImpl: async () => stalled, timeoutMs: 20 })).status, 'indeterminate');
    assert.equal((await run(null, { fetchImpl: async () => new Response('{') })).status, 'indeterminate');
});

test('message receipt requires exact media id and URL and accepts messages envelope', async () => {
    const check = media => verifyArtifactReceipt({ kind: 'message', id, url, chat, target, getHeaders: headers, fetchImpl: async () => response({ messages: [{}, { ...message, extra: { media } }] }) });
    assert.equal((await check([{ cig_artifact_id: id, url: '/fake/other.png' }])).status, 'confirmed-absent');
    assert.equal((await check([{ cig_artifact_id: 'other', url }])).status, 'confirmed-absent');
    assert.equal((await check([{ cig_artifact_id: id, url }])).status, 'confirmed');
});

test('a late response is cancelled after an uncooperative fetch times out', async () => {
    let release;
    let cancelled = false;
    const fetchImpl = () => new Promise(resolve => { release = resolve; });
    const outcome = await run(null, { fetchImpl, timeoutMs: 20 });
    assert.equal(outcome.status, 'indeterminate');
    release({ body: { cancel() { cancelled = true; } } });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(cancelled, true);
});


test('shared host reader limits endpoints and preserves captured JSON filenames', async () => {
    let calls = 0;
    const fetchImpl = async (endpoint, options) => {
        calls++;
        assert.equal(endpoint, '/api/chats/get');
        assert.deepEqual(JSON.parse(options.body), chat.requestBody);
        return response({ messages: [{}, message] });
    };
    assert.deepEqual(await readHostArtifactJson({ endpoint: '/api/chats/get', body: chat.requestBody, fetchImpl, getHeaders: headers }),
        { status: 'confirmed', payload: { messages: [{}, message] } });
    for (const endpoint of ['/api/chats/save', 'https://example.test/api/chats/get', '//evil']) {
        assert.deepEqual(await readHostArtifactJson({ endpoint, body: chat.requestBody, fetchImpl, getHeaders: headers }), { status: 'indeterminate' });
    }
    assert.deepEqual(await readHostArtifactJson({ endpoint: '/api/chats/get', body: { avatar_url: '../x', file_name: 'safe' }, fetchImpl, getHeaders: headers }), { status: 'indeterminate' });
    assert.equal(calls, 1);
});


test('scene confirmation is reported only when the same message receipt includes the expected state', async () => {
    const state = { schema: 1, sceneFacts: { location: 'forest' } };
    const base = { kind: 'message', id, url, target, chat, getHeaders: headers, expectedSceneState: state };
    const matching = await verifyArtifactReceipt({ ...base, fetchImpl: async () => response([{ chat_metadata: { contextImageGenerationStoryState: state } }, message]) });
    assert.deepEqual(matching, { status: 'confirmed', sceneStateConfirmed: true });
    const absent = await verifyArtifactReceipt({ ...base, fetchImpl: async () => response([{}, message]) });
    assert.deepEqual(absent, { status: 'confirmed', sceneStateConfirmed: false });
    const different = await verifyArtifactReceipt({ ...base, fetchImpl: async () => response([{ chat_metadata: { contextImageGenerationStoryState: { schema: 1 } } }, message]) });
    assert.deepEqual(different, { status: 'confirmed', sceneStateConfirmed: false });
});
