import test from 'node:test';
import assert from 'node:assert/strict';
import { createTextNotifications } from '../lib/ui/text-notifications.js';

test('passes text and options through while enforcing per-call escaping', () => {
    for (const level of ['error', 'info', 'warning', 'success']) {
        let received;
        const host = { [level]: (...args) => { received = args; return 42; } };
        const options = { escapeHtml: false, timeOut: 12 };
        assert.equal(createTextNotifications(host)[level]('<&', '"title"', options), 42);
        assert.deepEqual(received, ['<&', '"title"', { escapeHtml: true, timeOut: 12 }]);
        assert.equal(options.escapeHtml, false);
    }
});
