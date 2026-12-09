import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRANSPORTS } from '../lib/providers/dispatch.js';
import { mergeFetchedModelRecords, updateLocalModelEntries, mergeFetchedModelEntries } from '../lib/providers/model-manager.js';

const plan = { resolved: { providerId: 'linkapi', modelId: 'x' }, options: {} };
const generate = (response) => DEFAULT_TRANSPORTS['host-chat-image'].generate({ plan, connection: {}, signal: new AbortController().signal, transportContext: { fetchImpl: async () => response, apiKey: 'secret-example' } });

test('host response is bounded and rejects malformed JSON and UTF-8 without echoing input', async () => {
    for (const response of [new Response(new Uint8Array([0xff])), new Response('{secret-example'), new Response(new Uint8Array(48 * 1024 * 1024 + 1))]) {
        await assert.rejects(generate(response), error => !error.message.includes('secret-example') && /invalid generation JSON|size limit/.test(error.message));
    }
});

test('host response errors classify safely for policy and authentication', async () => {
    for (const [status, body, category] of [[200, {error: {message: 'content policy secret-example'}}, 'content_policy'], [403, {error: {message: 'content policy secret-example'}}, 'content_policy'], [403, {error: {message: 'bad secret-example'}}, 'authentication']]) {
        await assert.rejects(generate(new Response(JSON.stringify(body), {status})), error => error.category === category && !JSON.stringify(error).includes('secret-example') && !error.message.includes('secret-example'));
    }
    await assert.rejects(generate(new Response(new Uint8Array(65537), {status: 403})), /size limit/);
});

test('catalog capacity rejects repeated new entries without deleting saved records', () => {
    const saved = Array.from({length: 1000}, (_, i) => ({id: `m${i}`, source: 'manual'}));
    assert.throws(() => mergeFetchedModelRecords(saved, ['new'], 'linkapi'), {code: 'MODEL_CATALOG_CAPACITY'});
    assert.throws(() => mergeFetchedModelEntries(saved, ['new']), {code: 'MODEL_CATALOG_CAPACITY'});
    assert.throws(() => updateLocalModelEntries(saved, {type: 'upsert', id: 'new'}), {code: 'MODEL_CATALOG_CAPACITY'});
    assert.equal(mergeFetchedModelRecords(saved, ['m1'], 'linkapi').length, 1000);
    assert.equal(updateLocalModelEntries(saved, {type: 'remove', id: 'm1'}).length, 999);
    assert.equal(saved.length, 1000);
});
