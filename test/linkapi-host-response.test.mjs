import { PNG_BASE64 } from './fixtures/raster-images.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchProviderRoute } from '../lib/providers/dispatch.js';
import { createGenerationPlan } from '../lib/generation-plan.js';
import { getModelDefinition } from '../lib/providers/registry.js';
const modelId = 'gemini-3.1-flash-image-preview';
const plan = createGenerationPlan({id:'host-response',invocation:'wand',resolved:{providerId:'linkapi',connectionId:'linkapi:default',modelId,transportId:'sillytavern-gemini-proxy',endpoint:'https://api.linkapi.ai',modelDefinition:getModelDefinition('linkapi',modelId)},prompt:{sourceMessage:'A blue cup'},policy:{source:'manual'}});
async function run(body) {
 return dispatchProviderRoute({plan,signal:new AbortController().signal,connection:{id:'linkapi:default',providerId:'linkapi',enabled:true},transportContext:{apiKey:'fixture',fetchImpl:async()=>new Response(JSON.stringify(body),{status:200})}});
}
test('HTTP 200 host errors retain the blocked category and LinkAPI attribution',async()=>{
 await assert.rejects(run({error:{message:'MakerSuite API returned no candidate. Prompt was blocked due to SAFETY'}}),e=>{
  assert.equal(e.providerId,'linkapi');assert.equal(e.modelId,modelId);assert.equal(e.category,'content_policy');assert.doesNotMatch(JSON.stringify(e) + e.stack,/no candidate|SAFETY/);return true;
 });
});
test('unknown HTTP 200 host errors remain provider errors instead of claiming completion',async()=>{
 await assert.rejects(run({error:{message:'MakerSuite Candidate text empty'}}),e=>{
  assert.equal(e.providerId,'linkapi');assert.equal(e.category,'provider_response');assert.equal(e.userMessage,'Image generation failed. Try again or check provider settings.');assert.doesNotMatch(JSON.stringify(e) + e.stack,/Candidate text empty/);assert.doesNotMatch(e.userMessage,/completed|unknown completed/);return true;
 });
});
test('genuine text-only responses keep LinkAPI and model context without exposing generated text',async()=>{
 await assert.rejects(run({choices:[{message:{content:'PRIVATE GENERATED TEXT'}}],responseContent:{parts:[{text:'PRIVATE GENERATED TEXT'}]}}),e=>{
  assert.equal(e.providerId,'linkapi');assert.equal(e.category,'empty_result');assert.match(e.userMessage,/LinkAPI/);assert.doesNotMatch(JSON.stringify(e),/PRIVATE GENERATED TEXT/);return true;
 });
});
test('valid host inline image still decodes',async()=>{
 const result=await run({responseContent:{parts:[{inlineData:{mimeType:'image/png',data:PNG_BASE64}}]}});
 assert.ok(result.imageData || result.data || result.base64);
});


test('host error details redact credentials before display and stay attributed after kernel normalization', async () => {
    const { attachNormalizedProviderError } = await import('../lib/providers/errors.js');
    await assert.rejects(run({ error: { message: 'Gateway failure Bearer fixture-credential-value' } }), error => {
        const normalized = attachNormalizedProviderError(error, { providerId: error.providerId, modelId: error.modelId });
        assert.equal(normalized.providerId, 'linkapi');
        assert.equal(normalized.modelId, modelId);
        assert.doesNotMatch(normalized.userMessage, /fixture-credential-value/);
        assert.equal(normalized.category, 'authentication');
        assert.equal(normalized.userMessage, 'LinkAPI rejected the API key. Check it in extension settings.');
        return true;
    });
});


test('credential-bearing proxy URLs never escape the first dispatch error boundary', async () => {
    const proxy = 'https://private-user:private-pass@proxy.example.test/?unusual-secret=private-value';
    await assert.rejects(dispatchProviderRoute({ plan, signal: new AbortController().signal,
        connection: { id: 'linkapi:default', providerId: 'linkapi', enabled: true },
        transportContext: { apiKey: 'fixture', reverseProxy: proxy,
            fetchImpl: async () => new Response(JSON.stringify({ error: { message: `Gateway failed at ${proxy}` } }), { status: 200 }) },
    }), error => {
        assert.equal(error.category, 'provider_response');
        assert.doesNotMatch(JSON.stringify(error) + error.stack, /private-user|private-pass|private-value/);
        return true;
    });
});


test('host HTTP errors scrub exact credentials before truncating long messages', async () => {
    const key = 'cutoff-unprefixed-credential-sentinel';
    const proxy = 'https://user:cutoff-proxy-secret@proxy.example.test';
    for (const active of [key, proxy]) {
        const message = 'x '.repeat(245) + active + ' trailing';
        await assert.rejects(dispatchProviderRoute({ plan, signal: new AbortController().signal,
            connection: { id: 'linkapi:default', providerId: 'linkapi', enabled: true },
            transportContext: { apiKey: key, reverseProxy: proxy,
                fetchImpl: async () => new Response(JSON.stringify({ error: { message } }), { status: 500 }) },
        }), error => {
            assert.doesNotMatch(JSON.stringify(error) + error.stack, /cutoff|https:\/\/user/);
            return true;
        });
    }
});
