import { ARTIFACT_LIMITS } from '../providers/artifact-decoder.js';



const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };



/** Display validated host images in a modal above the host's own popup. */

export function createImageViewer({ document = globalThis.document, read, download, onAdjust, onDetails } = {}) {

    if (!document?.body || typeof read !== 'function') throw new TypeError('A document and image reader are required.');

    const win = document.defaultView || globalThis;

    const dialog = document.createElement('dialog');

    dialog.className = 'cig-image-viewer';

    dialog.setAttribute('aria-label', 'Image viewer');

    dialog.innerHTML = `<div class="cig-viewer-shell"><header class="cig-viewer-header"><strong>Image viewer</strong><span data-viewer="counter" aria-live="polite"></span><button type="button" data-viewer="close" aria-label="Close image viewer">Close</button></header><div class="cig-viewer-stage" data-viewer="stage"><img data-viewer="image" alt="Generated image" draggable="false"><p data-viewer="status" role="status" aria-live="polite"></p></div><div class="cig-viewer-controls"><button type="button" data-viewer="previous">Previous</button><button type="button" data-viewer="next">Next</button><button type="button" data-viewer="fit">Fit</button><button type="button" data-viewer="zoom-out" aria-label="Zoom out">-</button><button type="button" data-viewer="zoom-in" aria-label="Zoom in">+</button><span data-viewer="zoom-level" aria-live="polite">Fit</span><button type="button" data-viewer="reset">Reset</button><button type="button" data-viewer="download">Download</button><button type="button" data-viewer="adjust">Adjust…</button><button type="button" data-viewer="details">Details</button></div><details data-viewer="prompt"><summary>Prompt</summary><p></p></details></div>`;

    document.body.append(dialog);

    const el = name => dialog.querySelector(`[data-viewer="${name}"]`);

    const img = el('image'), stage = el('stage'), status = el('status');

    let items = [], index = 0, opener = null, scrolls = [], windowScroll = null, lifecycleOpen = false;

    let controller = null, generation = 0, url = null, blob = null, filename = '', disposed = false;

    let zoom = 1, x = 0, y = 0, pointers = new Map(), gesture = null, imageCleanup = null;

    const updateTransform = () => {

        const maxX = Math.max(0, (img.clientWidth * zoom - stage.clientWidth) / 2);

        const maxY = Math.max(0, (img.clientHeight * zoom - stage.clientHeight) / 2);

        x = Math.max(-maxX, Math.min(maxX, x)); y = Math.max(-maxY, Math.min(maxY, y));

        img.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`; el('zoom-level').textContent = zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`;

    };

    function reset() { zoom = 1; x = y = 0; updateTransform(); }

    function clearPointers() { for (const id of pointers.keys()) { try { if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id); } catch {} } pointers.clear(); gesture = null; }

    function release() {

        generation++; controller?.abort(); controller = null; clearPointers(); imageCleanup?.(); imageCleanup = null;

        if (url) win.URL.revokeObjectURL(url);

        url = null; blob = null; img.removeAttribute('src');

        if (document.activeElement === el('download') && dialog.open) el('close').focus({ preventScroll: true });

        el('download').disabled = true;

    }

    function sync() {

        el('details').hidden = typeof onDetails !== 'function' || !items[index]?.originToken;
        el('adjust').hidden = typeof onAdjust !== 'function' || !items[index]?.originToken;

        el('counter').textContent = items.length ? `${index + 1} / ${items.length}` : '0 / 0';

        el('previous').disabled = index <= 0 || !items.length;

        el('next').disabled = index >= items.length - 1 || !items.length;

        if (document.activeElement === el('next') && el('next').disabled) (el('previous').disabled ? el('close') : el('previous')).focus({ preventScroll: true });

        else if (document.activeElement === el('previous') && el('previous').disabled) (el('next').disabled ? el('close') : el('next')).focus({ preventScroll: true });

        const prompt = typeof items[index]?.prompt === 'string' ? items[index].prompt : '';

        el('prompt').hidden = !prompt; el('prompt').open = false;

        el('prompt').querySelector('p').textContent = prompt.length > 4000 ? `${prompt.slice(0, 4000)}…` : prompt;

    }

    async function load() {

        release(); reset(); sync();

        if (!items.length) { status.textContent = 'No images to display.'; return; }

        status.textContent = 'Loading image…';

        const current = generation, active = new AbortController(); controller = active;

        try {

            const result = await read(items[index], { signal: active.signal });

            if (current !== generation || active.signal.aborted) return;

            const encoded = result?.imageData, mime = result?.mimeType;

            if (!EXTENSIONS[mime] || typeof encoded !== 'string' || encoded.length > Math.ceil(ARTIFACT_LIMITS.maxBytes / 3) * 4 || !encoded.length || encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/u.test(encoded)) throw new TypeError('Invalid image.');

            const binary = win.atob(encoded);

            if (!binary.length || binary.length > ARTIFACT_LIMITS.maxBytes) throw new TypeError('Invalid image.');

            const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));

            blob = new Blob([bytes], { type: mime }); filename = `image-${index + 1}.${EXTENSIONS[mime]}`;

            url = win.URL.createObjectURL(blob);

            const loaded = () => { if (current === generation) { el('download').disabled = false; status.textContent = ''; updateTransform(); } };

            const failed = () => { if (current === generation) { release(); status.textContent = 'Could not load this image.'; } };

            img.addEventListener('load', loaded); img.addEventListener('error', failed);

            imageCleanup = () => { img.removeEventListener('load', loaded); img.removeEventListener('error', failed); };

            img.src = url;

        } catch { if (current === generation && !active.signal.aborted) status.textContent = 'Could not load this image.'; }

        finally { if (controller === active) controller = null; }

    }

    function navigate(delta) { const next = index + delta; if (next >= 0 && next < items.length) { index = next; void load(); } }

    function snapshotScroll(element) {

        scrolls = []; for (let node = element; node; node = node.parentElement) scrolls.push([node, node.scrollLeft, node.scrollTop]);

        const chat = document.querySelector('#chat'); if (chat && !scrolls.some(([node]) => node === chat)) scrolls.push([chat, chat.scrollLeft, chat.scrollTop]);

        windowScroll = [win.scrollX, win.scrollY];

    }

    function escapeGuard(event) { if (dialog.open && dialog.contains(event.target) && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); } }

    function cleanup() {

        win.removeEventListener('keydown', escapeGuard, true);

        release();

        if (!lifecycleOpen) return;

        lifecycleOpen = false;

        try { if (opener?.isConnected) opener.focus({ preventScroll: true }); } catch {}

        for (const [node, left, top] of scrolls) { node.scrollLeft = left; node.scrollTop = top; }

        if (windowScroll && typeof win.scrollTo === 'function') win.scrollTo(...windowScroll);

        items = []; opener = null; scrolls = []; windowScroll = null;

    }

    function close() {

        if (dialog.open) dialog.close();

        cleanup();

    }

    // The host can close the native dialog directly. Ignore an older queued

    // close event when the viewer has already reopened.

    dialog.addEventListener('close', () => { if (!dialog.open) cleanup(); });

    el('details').addEventListener('click', () => { if (items[index]?.originToken) onDetails?.(items[index], el('details')); });
    el('adjust').addEventListener('click', () => { if (items[index]?.originToken) onAdjust?.(items[index], el('adjust')); });

    el('close').addEventListener('click', close);

    el('previous').addEventListener('click', () => navigate(-1)); el('next').addEventListener('click', () => navigate(1));

    el('fit').addEventListener('click', reset); el('reset').addEventListener('click', reset);

    el('zoom-in').addEventListener('click', () => { zoom = Math.min(8, zoom * 1.25); updateTransform(); });

    el('zoom-out').addEventListener('click', () => { zoom = Math.max(1, zoom / 1.25); updateTransform(); });

    el('download').addEventListener('click', async () => {

        if (!blob) return;

        const current = generation;

        try {

            if (download) await download(blob, filename);

            else { const a = document.createElement('a'); a.href = url; a.download = filename; a.hidden = true; document.body.append(a); a.click(); a.remove(); }

        } catch { if (current === generation) status.textContent = 'Could not download this image.'; }

    });

    dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); close(); });

    dialog.addEventListener('keydown', event => {

        if (event.key === 'Tab') {

            const focusable = [...dialog.querySelectorAll('button:not([disabled]), summary')].filter(node => node.getClientRects().length && !node.closest('[hidden]'));

            const position = focusable.indexOf(document.activeElement);

            if (position < 0 || (event.shiftKey ? position === 0 : position === focusable.length - 1)) {

                event.preventDefault();

                focusable[event.shiftKey ? focusable.length - 1 : 0]?.focus({ preventScroll: true });

            }

            return;

        }

        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }

        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); navigate(event.key === 'ArrowLeft' ? -1 : 1); }

    });

    for (const name of ['swiped-left', 'swiped-right']) dialog.addEventListener(name, event => event.stopPropagation());

    stage.addEventListener('pointerdown', event => {

        if (!blob || event.button !== 0) return; try { stage.setPointerCapture(event.pointerId); } catch { return; } pointers.set(event.pointerId, [event.clientX, event.clientY]);

        const values = [...pointers.values()]; gesture = values.length === 1 ? { x: values[0][0], y: values[0][1], originX: x, originY: y } : { distance: Math.hypot(values[0][0] - values[1][0], values[0][1] - values[1][1]), zoom };

    });

    stage.addEventListener('pointermove', event => {

        if (!pointers.has(event.pointerId)) return; pointers.set(event.pointerId, [event.clientX, event.clientY]); const values = [...pointers.values()];

        if (values.length === 1 && gesture?.originX !== undefined) { x = gesture.originX + values[0][0] - gesture.x; y = gesture.originY + values[0][1] - gesture.y; }

        else if (values.length >= 2 && gesture?.distance) zoom = Math.max(1, Math.min(8, gesture.zoom * Math.hypot(values[0][0] - values[1][0], values[0][1] - values[1][1]) / gesture.distance));

        updateTransform();

    });

    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(name, () => clearPointers());

    const onResize = () => updateTransform();

    win.addEventListener('resize', onResize);

    return {

        open({ items: nextItems = [], index: nextIndex = 0, opener: nextOpener = document.activeElement } = {}) {

            if (disposed) throw new Error('Image viewer is disposed.');

            if (!Array.isArray(nextItems)) throw new TypeError('Images must be an array.');

            if (dialog.open) release(); else { if (lifecycleOpen) cleanup(); opener = nextOpener; snapshotScroll(opener); dialog.showModal(); lifecycleOpen = true; win.addEventListener('keydown', escapeGuard, true); }

            items = nextItems.map(item => { if (!item || typeof item !== 'object') return item; const source = item.source && typeof item.source === 'object' ? Object.freeze({ ...item.source }) : item.source; return Object.freeze({ ...item, source }); }); index = Math.max(0, Math.min(items.length - 1, Number.isInteger(nextIndex) ? nextIndex : 0));

            void load(); el('close').focus({ preventScroll: true });

        },

        close,

        dispose() { if (disposed) return; close(); release(); win.removeEventListener('resize', onResize); dialog.remove(); disposed = true; },

    };

}
