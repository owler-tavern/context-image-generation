import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [index, navigation, cinematicUi] = await Promise.all([
    readFile(new URL('../index.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/rp/image-navigation.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/rp/cinematic-ui.js', import.meta.url), 'utf8'),
]);

test('ADR-002 removes every known secondary generation dispatcher atomically', () => {
    for (const prohibited of [
        'autoGenerateForMessage',
        'generatePastLastImage',
        'dispatchIterationPlan',
        'createDirectorSurface',
        'directorRuntime',
        'directorUiController',
    ]) {
        assert.doesNotMatch(index, new RegExp(`\\b${prohibited}\\b`, 'u'), `${prohibited} must not remain in production`);
    }

    assert.doesNotMatch(index, /Cinematic image generated/u);
    assert.doesNotMatch(index, /attachGeneratedImage\([^)]*'director'/su);
    assert.doesNotMatch(navigation, /generatePastLast|generationActive|action:\s*'generate'|\bgenerate\b/u);
    assert.doesNotMatch(cinematicUi, /\bapprove\b/u);
});

// Production registration, aliases, rendered-message authority and legacy
// automatic controls are exercised through real index.js by the browser suite:
// entrypoints.behavior.spec.js and settings.behavior.spec.js. The structural
// retirement guard above remains until M2 proves every retired path inert.
