import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeModelDefinition, normalizeRouteEvidence } from '../lib/providers/contracts.js';
import { getNormalizedProviderDefinition } from '../lib/providers/registry.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2099-06-01T00:00:00.000Z');
const evidence = (source, overrides = {}) => ({
    state: 'verified', source, observedAt: '2026-08-31T00:00:00.000Z',
    protocol: 'openai-images', requestShapeRevision: 'openai-images-v1',
    ...overrides,
});

function withClock(now, run) {
    const originalNow = Date.now;
    Date.now = () => now;
    try { return run(); } finally { Date.now = originalNow; }
}

for (const source of ['built-in', 'official-docs']) {
    test(source + ' route contracts remain usable in future releases', () => withClock(NOW, () => {
        assert.equal(normalizeRouteEvidence(evidence(source)).state, 'verified');
    }));
}

test('shipped LinkAPI proxy and native routes remain verified in 2099', () => withClock(NOW, () => {
    const models = getNormalizedProviderDefinition('linkapi').builtInModels;
    for (const transport of ['sillyTavernGeminiProxy', 'linkapi-gemini-native']) {
        const model = models.find(item => item.transportId === transport);
        assert.ok(model, transport);
        assert.equal(model.routeEvidence.state, 'verified', model.id);
    }
}));

test('old configured declarations stay configured without self-attesting verification', () => withClock(NOW, () => {
    const revision = 'connection-revision:0123456789abcdef';
    const value = normalizeRouteEvidence(evidence('user-configured-protocol', { revision }));
    assert.equal(value.state, 'configured');
    assert.equal(value.revision, revision);
}));

test('probe evidence expires only after the 90-day boundary', () => withClock(NOW, () => {
    for (const [age, expected] of [[0, 'verified'], [90 * DAY, 'verified'], [90 * DAY + 1, 'unverified']]) {
        const value = normalizeRouteEvidence(evidence('sanitized-probe', {
            observedAt: new Date(NOW - age).toISOString(),
        }));
        assert.equal(value.state, expected, String(age));
    }
}));

test('future probe timestamps cannot verify a route', () => withClock(NOW, () => {
    assert.deepEqual(normalizeRouteEvidence(evidence('sanitized-probe', {
        observedAt: new Date(NOW + 1).toISOString(),
    })), { state: 'unverified' });
}));

test('non-expiring evidence still requires a valid date, source, protocol and request shape', () => withClock(NOW, () => {
    for (const invalid of [
        { observedAt: '' }, { observedAt: 'not-a-date' }, { source: 'forged' },
        { protocol: 'unknown' }, { requestShapeRevision: 'openai-images-v999' },
        { state: 'unverified' },
    ]) {
        assert.deepEqual(normalizeRouteEvidence(evidence('official-docs', invalid)), { state: 'unverified' });
    }
}));

test('manual models cannot inherit built-in route verification after the lifetime fix', () => withClock(NOW, () => {
    const model = normalizeModelDefinition({
        id: 'manual-image', providerId: 'fixture', source: 'manual', transportId: 'openAiImages',
        routeEvidence: evidence('built-in'),
    }, { id: 'fixture', transportIds: ['openAiImages'] });
    assert.deepEqual(model.routeEvidence, { state: 'unverified' });
}));
