import test from 'node:test';

test('Gemini references follow the selected route through UI, reload, plan and request serialization', async () => {
    await import('../scripts/verify-reference-capability.mjs');
});
