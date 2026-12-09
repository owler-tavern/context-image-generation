import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiagnosticLogger } from '../lib/ui/diagnostic-logger.js';

test('logging is silent by default and allowlists fixed events and scalar fields after opt-in', () => {
    let enabled = false;
    const calls = [];
    const logger = createDiagnosticLogger({ enabled: () => enabled, sink: { error: (...args) => calls.push(args), info: (...args) => calls.push(args) } });
    logger.error('generation-failed', { category: 'network' });
    assert.deepEqual(calls, []);
    enabled = true;
    logger.error('generation-failed', { category: 'network', status: 503, message: 'private-key', requestId: 'private-key', providerId: 'private-key', modelId: 'private-key', cause: { key: 'private-key' } });
    logger.info('private-key', { category: 'private-key' });
    logger.error('generation-failed', { category: 'private-key', status: { key: 'private-key' } });
    assert.deepEqual(calls, [['[Context Image Generation]', { event: 'generation-failed', category: 'network', status: 503 }], ['[Context Image Generation]', { event: 'generation-failed' }]]);
    assert.doesNotMatch(JSON.stringify(calls), /private-key/);
});
