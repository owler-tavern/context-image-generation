import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRequestDetails} from '../lib/ui/request-details.js';
test('projection redacts before truncation and contains only approved fields', () => {
  const p = projectRequestDetails({schema:1,scene:'hello SecretValue https://example.test/?key=abc',provider:{label:'Bearer xyz',key:'hidden'},dimensions:{effective:null}, references:{used:[{label:'sk-abcdefghijklmnop',imageData:'private'}]}, raw:'private'}, {activeSecrets:['SecretValue']});
  const json=JSON.stringify(p); assert(!json.includes('SecretValue')); assert(!json.includes('example.test')); assert(!json.includes('private')); assert(!json.includes('abcdefghijklmnop')); assert.equal(p.effective,null);
  assert.deepEqual(Object.keys(p), ['legacy','scene','provider','model','requested','dispatched','effective','result','references']);
});
test('legacy and invalid actual dimensions are truthful', () => {
  const p=projectRequestDetails({dimensions:{effective:{width:-1,height:30}}}); assert.equal(p.legacy,true); assert.equal(p.scene,''); assert.equal(p.effective,null);
});
test('scene projection preserves line breaks while redacting credentials', () => {
  assert.equal(projectRequestDetails({schema:1,scene:'First line\nSecond secret-value'}, {activeSecrets:['secret-value']}).scene, 'First line\nSecond [redacted credential]');
});
