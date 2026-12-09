import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
const [attachmentSource, generationPlanSource] = await Promise.all([
    readFile(new URL('../lib/rp-attachment.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/generation-plan.js', import.meta.url), 'utf8'),
]);

test('core generation and settings modules do not eagerly import optional iteration or director code', () => {
    assert.doesNotMatch(attachmentSource, /^import .*iteration-domain\.js/mu);
    assert.doesNotMatch(generationPlanSource, /^import .*director-cast\.js/mu);
});
