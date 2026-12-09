import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiagnosticsExport } from '../lib/providers/diagnostics.js';
import { redactLocalDetailsText } from '../lib/providers/errors.js';
const secret='fictional-current-credential';
const redactText=value=>redactLocalDetailsText(value,[secret]).replace(/https?:\/\/[^\s]+/giu,'[URL removed]');
test('diagnostics redact string leaves and discovery dictionary keys before field caps',()=>{
 const input={discovery:{['provider-'+secret]:{evidence:{kind:'x'.repeat(150)+secret,source:'https://private.invalid/'+secret},warning:{code:secret}}},redactText};
 const output=JSON.stringify(createDiagnosticsExport(input));
 assert.doesNotMatch(output,new RegExp(secret)); assert.doesNotMatch(output,/private\.invalid|fictional-current/); assert.match(output,/redacted/);
});
test('diagnostics apply the same redaction to allowlisted plan identity and error values',()=>{
 const output=JSON.stringify(createDiagnosticsExport({runs:[{runId:'run',state:'failed',plan:{invocation:'wand',resolved:{modelId:secret,providerId:'https://private.invalid'}},terminal:{error:{modelId:secret,requestId:secret}}}],redactText}));
 assert.doesNotMatch(output,new RegExp(secret)); assert.doesNotMatch(output,/private\.invalid/); assert.match(output,/redacted/);
});
