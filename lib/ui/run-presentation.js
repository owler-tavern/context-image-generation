const STATUS = Object.freeze({
    queued: 'Queued',
    preparing: 'Preparing',
    generating: 'Generating',
    saving: 'Saving',
    completed: 'Completed',
    cancelled: 'Cancelled',
    failed: 'Failed',
    'save-indeterminate': 'Save status uncertain',
    'saved-to-gallery': 'Saved to gallery',
});

/** Render only pre-sanitized, presentation-safe run records supplied by the host. */
export function createRunPresentation({ document, onCancel, onRetry, onRecapture, onSetup, onSave, onDownload, onDetails, onDiagnostics }) {
    if (!document?.createElement) throw new TypeError('A document is required.');
    const rows = new Map();
    let disposed = false;

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function createRow(id) {
        const row = element('div', 'cig-run');
        row.setAttribute('data-run-id', id);
        const status = element('div', 'cig-run-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        status.setAttribute('aria-atomic', 'true');
        const title = element('strong', 'cig-run-title');
        const message = element('span', 'cig-run-message');
        status.appendChild(title);
        status.appendChild(message);
        const notice = element('span', 'cig-run-notice');
        status.appendChild(notice);
        const elapsed = element('span', 'cig-run-elapsed');
        elapsed.setAttribute('aria-live', 'off');
        const actions = element('div', 'cig-run-actions');
        row.appendChild(status);
        row.appendChild(elapsed);
        row.appendChild(actions);
        const entry = { row, title, message, notice, elapsed, actions, buttons: new Map(), pending: new Set(), view: null };
        const definitions = [
            ['cancel', 'Cancel', onCancel],
            ['retry', 'Retry', onRetry],
            ['connection', 'Edit connection', onSetup],
            ['model', 'Choose model', onSetup],
            ['recapture', 'Review current message', onRecapture],
            ['save', 'Save again', onSave],
            ['download', 'Download', onDownload],
            ['details', 'Details', onDetails],
            ['diagnostics', 'Export diagnostics', onDiagnostics],
        ];
        for (const [action, label, callback] of definitions) {
            const button = element('button', 'menu_button cig-run-action', label);
            button.type = 'button';
            button.hidden = true;
            button.addEventListener('click', () => {
                if (button.hidden || button.disabled || entry.pending.has(action) || typeof callback !== 'function') return;
                entry.pending.add(action);
                button.disabled = true;
                // Invoke synchronously so the guard also covers a callback that rerenders immediately.
                let result;
                try { result = callback(id, action); } catch { result = undefined; }
                Promise.resolve(result).catch(() => {}).finally(() => {
                    entry.pending.delete(action);
                    if (rows.get(id) === entry) update(entry, entry.view);
                });
            });
            actions.appendChild(button);
            entry.buttons.set(action, { button, callback });
        }
        return entry;
    }

    function update(entry, view) {
        entry.view = view;
        const state = Object.hasOwn(STATUS, view.state) ? view.state : 'failed';
        entry.row.setAttribute('data-state', state);
        const heading = typeof view.label === 'string' && view.label.trim() ? view.label.trim() : 'Image generation';
        const title = `${heading}: ${STATUS[state]}`;
        const message = typeof view.message === 'string' && view.message.trim() ? ` ${view.message.trim()}` : '';
        const elapsed = typeof view.elapsedText === 'string' ? view.elapsedText : '';
        if (entry.title.textContent !== title) entry.title.textContent = title;
        if (entry.message.textContent !== message) entry.message.textContent = message;
        if (entry.elapsed.textContent !== elapsed) entry.elapsed.textContent = elapsed;
        const recovery = view.saveRecovery && typeof view.saveRecovery === 'object' ? view.saveRecovery : null;
        const visible = {
            cancel: view.cancellable === true && ['queued', 'preparing', 'generating'].includes(state),
            retry: state === 'failed' && view.retryAvailable === true && !view.reviewRequired && !recovery,
            connection: state === 'failed' && view.setupAction === 'connection',
            model: state === 'failed' && view.setupAction === 'model',
            recapture: state === 'failed' && view.reviewRequired === true && view.recaptureAvailable === true && !recovery,
            save: !!recovery?.saveAgain,
            download: !!recovery?.download,
            details: view.detailsAvailable === true,
            diagnostics: state === 'failed' && view.detailsAvailable !== true,
        };
        const notice = visible.retry ? ' Try again sends a new request and may incur another charge.' : '';
        if (entry.notice.textContent !== notice) entry.notice.textContent = notice;
        for (const [action, { button, callback }] of entry.buttons) {
            button.hidden = !visible[action] || typeof callback !== 'function';
            button.disabled = entry.pending.has(action);
        }
        entry.actions.hidden = ![...entry.buttons.values()].some(({ button }) => !button.hidden);
    }

    function remove(id) {
        const entry = rows.get(id);
        if (!entry) return;
        entry.row.remove();
        rows.delete(id);
    }
    function clear() {
        for (const id of [...rows.keys()]) remove(id);
    }
    return {
        render(view, container) {
            if (disposed) return;
            if (!view || typeof view.id !== 'string' || !view.id || !container?.appendChild) throw new TypeError('A run id and container are required.');
            let entry = rows.get(view.id);
            if (!entry) {
                entry = createRow(view.id);
                rows.set(view.id, entry);
            }
            if (entry.row.parentNode !== container || container.lastElementChild !== entry.row) container.appendChild(entry.row);
            update(entry, view);
            return entry.row;
        },
        remove,
        clear,
        dispose() { clear(); disposed = true; },
    };
}
