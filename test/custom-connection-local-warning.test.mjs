import test from 'node:test';
import assert from 'node:assert/strict';
import { safeConnectionProjection, validateCustomConnection } from '../lib/providers/custom-connections.js';

const base = {
    schema: 1, id: 'connection:123e4567-e89b-42d3-a456-426614174111', label: 'Gateway',
    protocol: 'openai-images', baseUrl: 'https://catalog.example', modelsPath: '/v1/models',
    generationPath: '/v1/images/generations', credentialRef: null, enabled: true,
};
const methods = (images, gemini) => ({
    'openai-images': { baseUrl: images, generationPath: '/v1/images/generations' },
    'gemini-compatible': { baseUrl: gemini },
});

test('local HTTP on any configured route is projected as insecure without rewriting methods', () => {
    for (const [input, expected] of [
        [{ ...base, generationMethods: methods('http://localhost:8000', 'https://gemini.example') }, true],
        [{ ...base, generationMethods: methods('https://images.example', 'http://127.0.0.1:8080') }, true],
        [{ ...base, generationMethods: methods('https://images.example', 'http://[::1]:8080') }, true],
        [{ ...base, generationMethods: methods('https://images.example', 'https://gemini.example') }, false],
        [{ ...base, baseUrl: 'http://localhost:8080' }, true],
    ]) {
        const result = validateCustomConnection(input);
        assert.equal(result.valid, true);
        assert.equal(result.localInsecure, expected);
        assert.equal(safeConnectionProjection(input).localInsecure, expected);
        if (input.generationMethods) assert.deepEqual(result.connection.generationMethods, input.generationMethods);
    }
});

test('public HTTP generation origins remain invalid', () => {
    for (const candidate of [methods('http://public.example', 'https://gemini.example'), methods('https://images.example', 'http://public.example')]) {
        const input = { ...base, generationMethods: candidate };
        assert.equal(validateCustomConnection(input).valid, false);
        assert.equal(safeConnectionProjection(input).valid, false);
    }
});
