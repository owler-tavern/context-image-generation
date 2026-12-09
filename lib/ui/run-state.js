const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'stale']);
const GENERATING = new Set(['host-post', 'decode']);

/** Project coordinator state into UI-safe copy without exposing the plan or raw errors. */
export function projectRunView({ run, metadata = {}, replayAvailable = false, recovery = null, now = Date.now() }) {
    if (!run || typeof run.runId !== 'string' || !run.runId) throw new TypeError('A run id is required.');
    const category = run.terminal?.error?.category;
    const status = run.terminal?.error?.status;
    const stage = Array.isArray(run.telemetry) ? run.telemetry.at(-1)?.stage : undefined;
    let state = run.state;
    if (state === 'running' || state === 'cancelling') {
        state = run.commitStarted ? 'saving' : GENERATING.has(stage) ? 'generating' : 'preparing';
    }
    if (state === 'stale') state = 'saved-to-gallery';
    const recoveryState = recovery?.state;
    if (recoveryState === 'saving') state = 'saving';
    else if (recoveryState === 'save-indeterminate') state = 'save-indeterminate';
    else if (recoveryState === 'saved-to-gallery') state = 'saved-to-gallery';
    else if (recoveryState === 'failed') state = 'failed';
    if (!['queued', 'preparing', 'generating', 'saving', 'completed', 'cancelled', 'failed', 'save-indeterminate', 'saved-to-gallery'].includes(state)) state = 'failed';
    const label = typeof metadata.label === 'string' && metadata.label.trim() ? metadata.label.trim().slice(0, 80) : 'Image generation';
    const hasRecovery = recovery?.hasBytes === true;
    const reviewRequired = state === 'failed' && metadata.reviewRequired === true && !hasRecovery && category !== 'capacity';
    let message = '';
    if (state === 'save-indeterminate') message = 'Still saving…';
    else if (state === 'saved-to-gallery') message = 'The image was saved to the gallery.';
    else if (hasRecovery && state === 'failed') message = 'The image could not be saved. You can save it again or download it.';
    else if (reviewRequired) message = metadata.recaptureAvailable ? 'The original request is no longer available. Review the current message before generating.' : 'The original request is no longer available. Run /proimagine again.';
    else if (state === 'failed') {
        if (category === 'authentication') message = 'The provider rejected the connection credentials.';
        else if (category === 'model_unavailable') message = 'The selected model is unavailable.';
        else if (category === 'rate_limit') message = 'The provider is busy.';
        else if (category === 'network') message = 'The provider could not be reached.';
        else if (category === 'capacity') message = 'Save or discard unsaved images, or wait for an active request to finish before generating again.';
        else message = 'Image generation failed.';
    }
    let elapsedText = '';
    const timeValue = typeof now === 'function' ? now() : now;
    const end = TERMINAL.has(run.state) ? Date.parse(run.completedAt) : new Date(timeValue).getTime();
    const start = Date.parse(run.createdAt);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        const seconds = Math.floor((end - start) / 1000);
        elapsedText = `${seconds}s elapsed.`;
    }
    const retryCategory = category === 'network' || category === 'rate_limit' || (category === 'unknown' && status === 503) || (category === 'provider' && [500, 502, 503, 504].includes(status));
    return {
        id: run.runId, state, label, message, elapsedText,
        cancellable: (run.state === 'queued' || run.state === 'running') && !run.commitStarted && !recovery,
        retryAvailable: state === 'failed' && replayAvailable === true && retryCategory && !hasRecovery && !reviewRequired,
        reviewRequired,
        recaptureAvailable: reviewRequired && metadata.recaptureAvailable === true,
        setupAction: state === 'failed' && !hasRecovery && !reviewRequired ? category === 'authentication' ? 'connection' : category === 'model_unavailable' ? 'model' : undefined : undefined,
        saveRecovery: hasRecovery && (state === 'failed' || state === 'saving' || state === 'save-indeterminate') ? { saveAgain: state === 'failed', download: true } : undefined,
    };
}
