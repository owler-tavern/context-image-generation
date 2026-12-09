import test from 'node:test';
import assert from 'node:assert/strict';
import { projectRunView } from '../lib/ui/run-state.js';
const project = (fields, extras = {}) => projectRunView({ run: { runId: 'r1', state: 'running', createdAt: '2026-01-01T00:00:00Z', ...fields }, now: Date.parse('2026-01-01T00:00:05Z'), ...extras });

test('run stages and commit boundary map to accurate cancellability', () => {
    assert.equal(project({ state:'queued' }).cancellable, true);
    assert.equal(project({ telemetry:[{stage:'reference'}] }).state, 'preparing');
    assert.equal(project({ telemetry:[{stage:'host-post'}] }).state, 'generating');
    const saving = project({ commitStarted:true, telemetry:[{stage:'host-post'}] });
    assert.equal(saving.state, 'saving');
    assert.equal(saving.cancellable, false);
    assert.equal(project({ state:'stale' }).state, 'saved-to-gallery');
});

test('save boundary never exposes a paid retry; unresolved save only offers download', () => {
    const run = { state:'failed', terminal:{error:{category:'network'}} };
    for (const state of ['saving', 'save-indeterminate', 'failed']) {
        const view = project(run, { replayAvailable:true, recovery:{state, hasBytes:true} });
        assert.equal(view.retryAvailable, false);
        assert.equal(view.saveRecovery.download, true);
        assert.equal(view.saveRecovery.saveAgain, state === 'failed');
        if (state === 'save-indeterminate') assert.match(view.message, /Still saving/);
        if (state === 'saving') assert.equal(view.state, 'saving');
    }
});

test('retry and setup actions are based on normalized categories and explicit replay availability', () => {
    for (const category of ['network', 'rate_limit']) {
        const fields = {state:'failed', terminal:{error:{category}}};
        assert.equal(project(fields).retryAvailable, false);
        assert.equal(project(fields, {replayAvailable:true}).retryAvailable, true);
    }
    assert.equal(project({state:'failed', terminal:{error:{category:'unknown',status:503}}}, {replayAvailable:true}).retryAvailable, true);
    assert.equal(project({state:'failed', terminal:{error:{category:'provider',status:503}}}, {replayAvailable:true}).retryAvailable, true);
    assert.equal(project({state:'failed', terminal:{error:{category:'authentication'}}}, {replayAvailable:true}).setupAction, 'connection');
    assert.equal(project({state:'failed', terminal:{error:{category:'model_unavailable'}}}).setupAction, 'model');
    const review = project({state:'failed', terminal:{error:{category:'network'}}}, {replayAvailable:true, metadata:{reviewRequired:true,recaptureAvailable:true}});
    assert.equal(review.retryAvailable, false);
    assert.equal(review.recaptureAvailable, true);
});

test('terminal elapsed time is frozen and raw provider data is absent', () => {
    const view = project({state:'failed', completedAt:'2026-01-01T00:00:02Z', terminal:{error:{category:'provider',message:'PROVIDER_SECRET'}}, plan:{prompt:'PROMPT_SECRET'}});
    assert.equal(view.elapsedText, '2s elapsed.');
    assert.doesNotMatch(JSON.stringify(view), /PROVIDER_SECRET|PROMPT_SECRET/);
});


test('capacity and malformed stages use safe copy without action escalation', () => {
    const view = project({state:'failed', telemetry:[{stage:'RAW_STAGE_SECRET'}], terminal:{error:{category:'capacity',message:'RAW_ERROR_SECRET'}}}, {replayAvailable:true, metadata:{reviewRequired:true,recaptureAvailable:true}});
    assert.match(view.message, /Save or discard unsaved images/);
    assert.equal(view.retryAvailable, false);
    assert.equal(view.recaptureAvailable, false);
    assert.equal(view.setupAction, undefined);
    assert.doesNotMatch(JSON.stringify(view), /RAW_STAGE_SECRET|RAW_ERROR_SECRET/);
});
