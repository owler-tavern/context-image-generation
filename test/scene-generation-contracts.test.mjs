import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DELIVERY_DESTINATIONS,
  GENERATION_SOURCES,
  normalizeGenerationRequest,
} from '../lib/scene-generation/contracts.js';

test('ADR-003 permits only wand, slash, explicit Retry and correction generation sources', () => {
  assert.deepEqual(GENERATION_SOURCES, ['wand', 'slash', 'retry', 'correction']);
});

test('delivery is explicit for each allowed source', () => {
  assert.deepEqual(DELIVERY_DESTINATIONS, ['message', 'preview-gallery']);
  assert.equal(normalizeGenerationRequest({ source: 'wand', destination: 'message', prompt: 'scene' }).source, 'wand');
  assert.equal(normalizeGenerationRequest({ source: 'slash', destination: 'preview-gallery', prompt: 'castle' }).source, 'slash');
});

for (const source of ['settings', 'swipe', 'automation', 'iteration', 'cinematic', 'director']) {
  test(`rejects ${source} as a generation source`, () => {
    assert.throws(() => normalizeGenerationRequest({ source, destination: 'message', prompt: 'x' }), /Unsupported generation source/);
  });
}

 test('correction requires a private origin and bounds the requested change', () => {
  assert.throws(() => normalizeGenerationRequest({source:'correction',destination:'message',prompt:'change'}), /originating artifact/);
  const originToken = {};
  const request = normalizeGenerationRequest({source:'correction',destination:'preview-gallery',prompt:'change',originToken,useSource:true});
  assert.equal(request.originToken,originToken); assert.equal(request.useSource,true);
  assert.throws(() => normalizeGenerationRequest({...request,prompt:'x'.repeat(10241)}), /too long/);
});
