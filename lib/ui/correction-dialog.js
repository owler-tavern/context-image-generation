export function createCorrectionDialog({ document = globalThis.document, onSubmit, onGenerateCurrent } = {}) {
    if (!document?.body || typeof onSubmit !== 'function') throw new TypeError('A document and submit handler are required.');
    const win = document.defaultView || globalThis, dialog = document.createElement('dialog');
    dialog.className = 'cig-correction-dialog';
    dialog.setAttribute('aria-labelledby', 'cig-correction-title');
    dialog.innerHTML = `<form novalidate><h2 id="cig-correction-title">Correct this image</h2><p>Describe what you want to change. Your original image will be preserved.</p><label for="cig-correction-change">What should change?</label><textarea id="cig-correction-change" data-correction="change" maxlength="10240" rows="5" required aria-describedby="cig-correction-error"></textarea><label class="cig-correction-source"><input type="checkbox" data-correction="source"> <span>Use this image as a reference</span></label><p data-correction="source-help"></p><p data-correction="billing">Generating a new image may incur a charge.</p><p id="cig-correction-error" data-correction="error" role="alert"></p><div class="cig-correction-actions"><button type="button" data-correction="cancel">Cancel</button><button type="button" data-correction="fallback" hidden>Generate from current message</button><button type="submit" data-correction="submit">Generate new image</button></div></form>`;
    document.body.append(dialog);
    const el = name => dialog.querySelector(`[data-correction="${name}"]`), form = dialog.querySelector('form');
    let submissionController = null, hasSceneForOpen = false, originId, opener, scrolls = [], windowScroll, active = false, busy = false, disposed = false, generation = 0;
    function cleanup() {
        win.removeEventListener('keydown', escapeGuard, true); generation++; submissionController?.abort(); submissionController = null;
        if (!active) return;
        active = false; busy = false; originId = undefined;
        try { if (opener?.isConnected) opener.focus({ preventScroll: true }); } catch {}
        for (const [node, left, top] of scrolls) { node.scrollLeft = left; node.scrollTop = top; }
        if (windowScroll && typeof win.scrollTo === 'function') win.scrollTo(...windowScroll);
        opener = null; scrolls = []; windowScroll = null;
    }
    function close() { if (dialog.open) dialog.close(); cleanup(); }
    function escapeGuard(event) { if (dialog.open && dialog.contains(event.target) && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); } }
    dialog.addEventListener('close', () => { if (!dialog.open) cleanup(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); close(); });
    dialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const nodes = [...dialog.querySelectorAll('textarea:not([disabled]), input:not([disabled]), button:not([disabled])')].filter(node => node.getClientRects().length && !node.closest('[hidden]'));
        const i = nodes.indexOf(document.activeElement);
        if (i < 0 || (event.shiftKey ? i === 0 : i === nodes.length - 1)) { event.preventDefault(); nodes[event.shiftKey ? nodes.length - 1 : 0]?.focus({ preventScroll: true }); }
    });
    el('cancel').addEventListener('click', close);
    el('fallback').addEventListener('click', () => { if (!busy && typeof onGenerateCurrent === 'function') { const capturedOrigin = originId; close(); onGenerateCurrent({ originId: capturedOrigin }); } });
    form.addEventListener('submit', async event => {
        event.preventDefault(); if (!active || busy || el('submit').hidden) return;
        const change = el('change').value.trim();
        if (!hasSceneForOpen && !el('source').checked) { el('error').textContent = 'Select the image as a reference to continue.'; el('source').focus(); return; }
        if (!change) { el('error').textContent = 'Describe what should change.'; el('change').setAttribute('aria-invalid', 'true'); el('change').focus(); return; }
        busy = true; submissionController = new AbortController(); const signal = submissionController.signal; const current = generation; el('submit').disabled = true; el('error').textContent = ''; el('change').removeAttribute('aria-invalid');
        try { await onSubmit({ originId, change, signal, useSource: !el('source').disabled && el('source').checked }); if (current === generation && dialog.open) close(); }
        catch { if (current === generation && dialog.open) el('error').textContent = 'Could not generate the image. Please try again.'; }
        finally { if (current === generation) { busy = false; submissionController = null; el('submit').disabled = false; } }
    });
    return {
        open({ originId: nextOrigin, canUseSource = false, hasScene = false, canGenerateCurrent = false, opener: nextOpener = document.activeElement } = {}) {
            if (disposed) throw new Error('Correction dialog is disposed.');
            if (dialog.open || active) close();
            originId = nextOrigin; hasSceneForOpen = hasScene; opener = nextOpener;
            for (let node = opener; node; node = node.parentElement) scrolls.push([node, node.scrollLeft, node.scrollTop]);
            const chat = document.querySelector('#chat'); if (chat && !scrolls.some(([node]) => node === chat)) scrolls.push([chat, chat.scrollLeft, chat.scrollTop]);
            windowScroll = [win.scrollX, win.scrollY];
            el('change').value = ''; el('change').removeAttribute('aria-invalid'); el('error').textContent = ''; el('source').checked = false; el('source').disabled = !canUseSource;
            const legacy = !hasScene && !canUseSource;
            el('source-help').textContent = legacy ? 'This image does not have the information needed for a correction. Open the original message and use its image wand.' : !canUseSource ? 'This image cannot be used as a reference. Your correction will use text only.' : '';
            el('change').disabled = legacy; el('submit').hidden = legacy; el('submit').disabled = false; el('fallback').hidden = !legacy || !canGenerateCurrent || typeof onGenerateCurrent !== 'function'; el('billing').hidden = legacy;
            dialog.showModal(); active = true; win.addEventListener('keydown', escapeGuard, true);
            (legacy ? el('fallback').hidden ? el('cancel') : el('fallback') : el('change')).focus({ preventScroll: true });
        },
        close,
        dispose() { if (disposed) return; close(); dialog.remove(); disposed = true; },
    };
}
