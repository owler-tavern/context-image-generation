import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeGenerationArtifact} from '../../lib/providers/artifact-decoder.js';
for(const [mime,bytes] of [
 ['image/png',[137,80,78,71,13,10,26,10]],
 ['image/jpeg',[255,216,255]],
 ['image/gif',[71,73,70,56,57,97]],
 ['image/webp',[82,73,70,70,0,0,0,0,87,69,66,80]],
])test(`${mime}: signature-only truncated raster must not become a generated artifact`,async()=>{
 const data=Buffer.from(bytes).toString('base64');
 await assert.rejects(decodeGenerationArtifact({data,mimeType:mime}));
});
