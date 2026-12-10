/** A host-independent, explicit confirmation for clearing Gallery history only. */
export function createGalleryClearConfirmation({ document = globalThis.document } = {}) {
    if (!document?.body) throw new TypeError('A document is required.');
    const win = document.defaultView || globalThis;
    const dialog = document.createElement('dialog');
    dialog.className = 'cig-gallery-clear-confirmation';
    dialog.setAttribute('aria-labelledby', 'cig-gallery-clear-title');
    dialog.setAttribute('aria-describedby', 'cig-gallery-clear-description');
    dialog.innerHTML = `<div class="cig-gallery-clear-shell"><h2 id="cig-gallery-clear-title">Clear Gallery history?</h2><p id="cig-gallery-clear-description">Images will be removed from this Gallery. Saved image files, chat attachments and historical references will be kept.</p><div class="cig-gallery-clear-actions"><button type="button" data-gallery-clear="cancel">Cancel</button><button type="button" data-gallery-clear="confirm">Clear Gallery</button></div></div>`;
    document.body.append(dialog);
    const cancel = dialog.querySelector('[data-gallery-clear="cancel"]');
    const confirm = dialog.querySelector('[data-gallery-clear="confirm"]');
    let pending = null, disposed = false;

    function settle(value, error) {
        if (!pending) return;
        const current = pending;
        pending = null;
        win.removeEventListener('keydown', escapeGuard, true);
        if (dialog.open) dialog.close();
        try { if (current.opener?.isConnected) current.opener.focus({ preventScroll: true }); } catch {}
        for (const [node, left, top] of current.scrolls) { node.scrollLeft = left; node.scrollTop = top; }
        if (current.windowScroll && typeof win.scrollTo === 'function') win.scrollTo(...current.windowScroll);
        if (error) current.reject(error); else current.resolve(value);
    }
    function close() { settle(false); }
    function escapeGuard(event) {
        if (dialog.open && dialog.contains(event.target) && event.key === 'Escape') {
            event.preventDefault(); event.stopImmediatePropagation(); close();
        }
    }
    dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); close(); });
    dialog.addEventListener('close', () => { if (!dialog.open) close(); });
    dialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const first = cancel, last = confirm;
        if (!dialog.contains(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
            event.preventDefault(); (event.shiftKey ? last : first).focus({ preventScroll: true });
        }
    });
    cancel.addEventListener('click', close);
    confirm.addEventListener('click', () => { if (dialog.open) settle(true); });

    return {
        confirm({ opener = document.activeElement } = {}) {
            if (disposed) return Promise.reject(new Error('Gallery confirmation is disposed.'));
            // A repeated click must not create a second caller permitted to clear.
            if (pending) { cancel.focus({ preventScroll: true }); return Promise.resolve(false); }
            return new Promise((resolve, reject) => {
                const scrolls = [];
                for (let node = opener; node; node = node.parentElement) scrolls.push([node, node.scrollLeft, node.scrollTop]);
                const chat = document.querySelector('#chat');
                if (chat && !scrolls.some(([node]) => node === chat)) scrolls.push([chat, chat.scrollLeft, chat.scrollTop]);
                pending = { resolve, reject, opener, scrolls, windowScroll: [win.scrollX, win.scrollY] };
                try {
                    dialog.showModal();
                    win.addEventListener('keydown', escapeGuard, true);
                    cancel.focus({ preventScroll: true });
                } catch (error) { settle(false, error); }
            });
        },
        close,
        dispose() { if (disposed) return; close(); dialog.remove(); disposed = true; },
    };
}
