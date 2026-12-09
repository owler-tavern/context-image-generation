import test from 'node:test';
import assert from 'node:assert/strict';
import { materializeReferences } from '../lib/rp/references.js';

test('materialization omits missing assets without decoding, cropping, or replacing them', () => {
    const result = materializeReferences([
        { id: 'look:ava', role: 'host-avatar', identityId: 'character:ava', assetId: 'asset:ava' },
        { id: 'look:missing', role: 'host-avatar', identityId: 'character:ava', assetId: 'asset:missing' },
    ], {
        assets: { 'asset:ava': { id: 'asset:ava', url: '/assets/ava.png', mimeType: 'image/png' } },
    });
    assert.deepEqual(result.references, [{
        id: 'look:ava',
        role: 'host-avatar',
        identityId: 'character:ava',
        assetId: 'asset:ava',
        asset: { url: '/assets/ava.png', mimeType: 'image/png' },
    }]);
    assert.deepEqual(result.omitted, [{ candidate: {
        id: 'look:missing', role: 'host-avatar', identityId: 'character:ava', assetId: 'asset:missing',
    }, reason: 'missing-asset' }]);
});

test('reference materialization ignores inherited asset records', () => {
    const assets = Object.create({ inherited: { data:'private' } });
    const result = materializeReferences([{ id:'avatar', assetId:'inherited', role:'host-avatar' }], { assets });
    assert.deepEqual(result.references, []);
    assert.equal(result.omitted[0].reason, 'missing-asset');
});
