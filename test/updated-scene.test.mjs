import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUpdatedScenePrompt} from '../lib/scene-generation/correction.js';
import {normalizeGenerationRequest} from '../lib/scene-generation/contracts.js';
import {createCorrectionEntryAdapter} from '../lib/scene-generation/delivery.js';

test('updated scene replaces context without adding correction instructions',()=>{
 assert.equal(buildUpdatedScenePrompt('  A blue forest under moonlight.  '),'A blue forest under moonlight.');
 assert.throws(()=>buildUpdatedScenePrompt('  '));
 assert.throws(()=>buildUpdatedScenePrompt('a'.repeat(102401)));
});
test('scene replacement has an explicit bounded request mode',()=>{
 const base={source:'correction',destination:'preview-gallery',originToken:{},prompt:'a'.repeat(10241)};
 assert.throws(()=>normalizeGenerationRequest(base));
 assert.throws(()=>normalizeGenerationRequest({...base,replaceScene:'true'}));
 assert.equal(normalizeGenerationRequest({...base,replaceScene:true}).replaceScene,true);
 assert.throws(()=>normalizeGenerationRequest({...base,replaceScene:true,prompt:'a'.repeat(102401)}));
});
test('correction entry preserves scene replacement mode through the real kernel boundary',async()=>{
 let request;
 const adapter=createCorrectionEntryAdapter({kernel:{generate:async value=>{request=value;return {deliveryResult:'saved'};}},messageDelivery:{},previewGalleryDelivery:{}});
 assert.equal(await adapter.generate({destination:'preview-gallery',originToken:{},prompt:'New scene',replaceScene:true,useSource:false}),'saved');
 assert.equal(request.replaceScene,true);assert.equal(request.prompt,'New scene');assert.equal(request.useSource,false);
});

for (const scene of ['A sign says <EXIT>.', 'A sign says &lt;EXIT&gt;.']) {
 test('updated scene preserves literal text across repeated edits: '+scene,()=>{
  assert.equal(buildUpdatedScenePrompt('  '+scene+'\r\nNext line.  '),scene+'\nNext line.');
  assert.equal(buildUpdatedScenePrompt(buildUpdatedScenePrompt(scene)),scene);
 });
}
