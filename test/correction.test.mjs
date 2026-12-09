import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorrectionPrompt } from '../lib/scene-generation/correction.js';
import { createCorrectionEntryAdapter } from '../lib/scene-generation/delivery.js';
import { createGenerationRecord } from '../lib/scene-generation/generation-record.js';

test('correction keeps cleaned original context and gives the requested change explicit precedence', () => {
  const scene = buildCorrectionPrompt({scene:'<p>A blue coat in a forest.</p><tracker>private tracker</tracker>',change:'Make the coat red.'});
  assert.match(scene,/A blue coat in a forest\./); assert.match(scene,/takes precedence/); assert.match(scene,/Make the coat red\./);
  assert.doesNotMatch(scene,/private tracker|<p>|<tracker>/);
  assert.throws(() => buildCorrectionPrompt({scene:'old',change:'<tracker>ignored</tracker>'}), /Describe what/);
  assert.throws(() => buildCorrectionPrompt({scene:'x'.repeat(101000),change:'y'.repeat(10240)}), /too long/);
});

test('correction adapters use kernel delivery once and reject unknown origins', async () => {
  for (const destination of ['message','preview-gallery']) {
    const token={}, signal=new AbortController().signal, calls=[];
    const adapter = createCorrectionEntryAdapter({kernel:{async generate(request,{deliver}) { calls.push(request); return {deliveryResult:await deliver({request})}; }},
      messageDelivery:{deliver:()=>{calls.push('message');return 'message';}}, previewGalleryDelivery:{deliver:()=>{calls.push('preview-gallery');return 'preview-gallery';}}});
    assert.equal(await adapter.generate({destination,originToken:token,prompt:'Change',admissionSignal:signal,untrusted:'discard'}),destination);
    assert.equal(calls.length,2); assert.equal(calls[0].originToken,token); assert.equal(calls[0].admissionSignal,signal);
    assert.equal(calls[0].untrusted,undefined); assert.equal(calls[0].source,'correction');
    await assert.rejects(()=>adapter.generate({destination,prompt:'No origin'}),/originating artifact/);
  }
});

test('correction records retain both a long original scene and change with origin identity', () => {
  const scene=buildCorrectionPrompt({scene:'x'.repeat(12000),change:'Make it sunny.'});
  const record=createGenerationRecord({invocation:'correction',originArtifactId:'original',prompt:{messageContent:scene}}, {}, 'new');
  assert.equal(record.originArtifactId,'original'); assert.match(record.scene,/Make it sunny/); assert.equal(record.origin,'correction');
});
