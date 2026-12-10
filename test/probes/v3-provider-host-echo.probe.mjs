import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TRANSPORTS } from '../../lib/providers/dispatch.js';
const marker = 'PRIVATE_PROVIDER_BODY_V3_781e';
for (const [providerId, adapter] of [['makersuite', 'host-chat-image'], ['openrouter', 'host-chat-image'], ['linkapi', 'sillytavern-gemini-proxy'], ['connection:mock', 'sillytavern-gemini-proxy']]) {
    for (const status of [200, 500]) test(`${providerId} ${status} host errors should not echo response body`, async () => {
        await assert.rejects(DEFAULT_TRANSPORTS[adapter].generate({
            plan: { resolved: { providerId, modelId: 'gemini-2.5-flash-image', endpoint: 'https://mock.example' }, options: {} },
            connection: {}, signal: new AbortController().signal,
            transportContext: { fetchImpl: async () => Response.json({ error: { message: marker } }, { status }) },
        }), error => {
            assert.ok(!error.message.includes(marker), 'Host adapter echoes private response body');
            return true;
        });
    });
}
