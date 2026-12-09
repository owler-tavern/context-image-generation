import { redactLocalDetailsText } from '../providers/errors.js';
import { canonicalRasterMime } from '../providers/raster-image.js';

/** Copy only the fields that can be shown locally, redacting before truncation. */
export function projectRequestDetails(record, { activeSecrets = [] } = {}) {
    const safe = (v, n = 240) => (redactLocalDetailsText(v, activeSecrets, n) || '').replace(/https?:\/\/[^\s]+/giu, '[link removed]');
    const identity = v => ({ id: safe(v?.id), label: safe(v?.label) });
    const dimension = v => ({ aspectRatio: safe(v?.aspectRatio, 16), imageSize: safe(v?.imageSize, 32) });
    const descriptor = v => ({ id: safe(v?.id), role: safe(v?.role, 40), label: safe(v?.label), reason: safe(v?.reason, 80) });
    const dim = record?.dimensions?.effective;
    const effective = Number.isSafeInteger(dim?.width) && dim.width > 0 && dim.width <= 100000 && Number.isSafeInteger(dim?.height) && dim.height > 0 && dim.height <= 100000 ? { width: dim.width, height: dim.height } : null;
    return { legacy: !record || typeof record !== 'object' || record.schema !== 1, scene: safe(record?.scene, 102400), provider: identity(record?.provider), model: identity(record?.model), requested: dimension(record?.dimensions?.requested), dispatched: dimension(record?.dimensions?.dispatched), effective, result: safe(record?.result, 80), references: { used: Array.isArray(record?.references?.used) ? record.references.used.slice(0,16).map(descriptor) : [], omitted: Array.isArray(record?.references?.omitted) ? record.references.omitted.slice(0,32).map(descriptor) : [] } };
}

export function createRequestDetails({ document = globalThis.document, onCopy, onDiagnostics, readPreviews = () => null, subscribePreviews } = {}) {
    if (!document?.body) throw new TypeError('A document is required.');
    const win = document.defaultView || globalThis, dialog = document.createElement('dialog');
    dialog.className = 'cig-request-details'; dialog.setAttribute('aria-labelledby', 'cig-details-title');
    dialog.innerHTML = `<div class="cig-details-shell"><header><h2 id="cig-details-title">Image details</h2><button type="button" data-details="close">Close</button></header><section><h3>Scene</h3><p data-details="scene" tabindex="0" aria-label="Effective scene"></p><button type="button" data-details="copy">Copy scene text</button></section><section><h3>Generation</h3><dl data-details="generation"></dl></section><section><h3>References</h3><p>Previews expire after 10 minutes idle; Retry can remain available for 30 minutes.</p><div data-details="references"></div></section><p data-details="status" role="status"></p><button type="button" data-details="diagnostics">Export diagnostics</button></div>`;
    document.body.append(dialog);
    const el = name => dialog.querySelector(`[data-details="${name}"]`);
    let opener, scrolls = [], windowScroll, active = false, disposed = false, sequence = 0, urls = [], projection, activeArtifactId, referenceKeys = [];
    function cleanup() {
        win.removeEventListener('keydown', escapeGuard, true); sequence++;
        for (const url of urls) win.URL.revokeObjectURL(url); urls = []; el('references').replaceChildren(); projection = null; activeArtifactId = undefined; referenceKeys = []; el('scene').textContent = ''; el('generation').replaceChildren(); el('status').textContent = '';
        if (!active) return; active = false;
        try { if (opener?.isConnected) opener.focus({ preventScroll: true }); } catch {}
        for (const [node, left, top] of scrolls) { node.scrollLeft = left; node.scrollTop = top; }
        if (windowScroll && typeof win.scrollTo === 'function') win.scrollTo(...windowScroll);
        opener = null; scrolls = []; windowScroll = null;
    }
    function close() { if (dialog.open) dialog.close(); cleanup(); }
    function escapeGuard(event) { if (dialog.open && dialog.contains(event.target) && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); } }
    dialog.addEventListener('close', () => { if (!dialog.open) cleanup(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); close(); });
    dialog.addEventListener('keydown', event => { if (event.key !== 'Tab') return; const nodes = [...dialog.querySelectorAll('button:not([disabled]), [tabindex]')].filter(n => n.getClientRects().length && !n.closest('[hidden]')); const i = nodes.indexOf(document.activeElement); if (i < 0 || (event.shiftKey ? i === 0 : i === nodes.length - 1)) { event.preventDefault(); nodes[event.shiftKey ? nodes.length - 1 : 0]?.focus({preventScroll:true}); } });
    el('close').addEventListener('click', close);
    el('copy').addEventListener('click', async () => { if (!projection?.scene) return; const current = sequence; try { if (onCopy) await onCopy(projection.scene); else await win.navigator.clipboard.writeText(projection.scene); if (dialog.open && current === sequence) el('status').textContent = 'Scene copied.'; } catch { if (dialog.open && current === sequence) el('status').textContent = 'Could not copy scene.'; } });
    el('diagnostics').addEventListener('click', () => { if (typeof onDiagnostics === 'function') onDiagnostics(); });
    const show = value => value || 'Unknown';
    function row(label, value) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = value; el('generation').append(dt, dd); }
    function renderReferences(previews, current) {
        if (current !== sequence || !dialog.open) return;
        for (const url of urls) win.URL.revokeObjectURL(url); urls = [];
        const list = el('references'); list.replaceChildren();
        const available = Array.isArray(previews) ? previews.slice(0,16) : [];
        for (const [index, ref] of projection.references.used.entries()) {
            const item = document.createElement('div'); item.className = 'cig-details-reference';
            const title = document.createElement('strong'); title.textContent = ref.label || ref.role || 'Reference'; item.append(title);
            // Match final reference order and private identity, never redacted display text.
            const candidate = available[index], key = referenceKeys[index]; const preview = key && candidate?.id === key.id && candidate?.role === key.role ? candidate : null;
            let shown = false;
            if (preview?.available && typeof preview.imageData === 'string' && preview.imageData.length <= 11184812 && preview.imageData.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/u.test(preview.imageData)) {
                try { const binary = win.atob(preview.imageData), bytes = Uint8Array.from(binary, c => c.charCodeAt(0)); const mime = canonicalRasterMime(bytes, preview.mimeType); const url = win.URL.createObjectURL(new Blob([bytes], {type:mime})); urls.push(url); const img = document.createElement('img'); img.src = url; img.alt = `Preview: ${title.textContent}`; img.addEventListener('error', () => { if (current !== sequence || !img.isConnected) return; win.URL.revokeObjectURL(url); urls = urls.filter(value => value !== url); const message = document.createElement('p'); message.textContent = 'Preview unavailable'; img.replaceWith(message); }); item.append(img); shown = true; } catch {}
            }
            if (!shown) { const p = document.createElement('p'); p.textContent = 'Preview unavailable'; item.append(p); }
            list.append(item);
        }
        for (const ref of projection.references.omitted) { const p = document.createElement('p'); p.textContent = `Omitted: ${ref.label || ref.role || 'Reference'}${ref.reason ? ` — ${ref.reason}` : ''}`; list.append(p); }
        if (!projection.references.used.length && !projection.references.omitted.length) list.textContent = 'No reference information available.';
    }

    const unsubscribe = typeof subscribePreviews === 'function' ? subscribePreviews(event => { if (dialog.open && active && event?.id === activeArtifactId) { const current = ++sequence; renderReferences(null, current); if (event.reason === 'added' || event.reason === 'updated') { try { Promise.resolve(readPreviews(activeArtifactId)).then(value => renderReferences(value, current), () => {}); } catch {} } } }) : null;
    return { open({ record, artifactId, activeSecrets = [], deliveryStatus, opener: nextOpener = document.activeElement } = {}) {
        if (disposed) throw new Error('Request details is disposed.'); if (dialog.open || active) close();
        opener = nextOpener; for (let node = opener; node; node = node.parentElement) scrolls.push([node,node.scrollLeft,node.scrollTop]); const chat = document.querySelector('#chat'); if (chat && !scrolls.some(([node]) => node === chat)) scrolls.push([chat,chat.scrollLeft,chat.scrollTop]); windowScroll = [win.scrollX,win.scrollY];
        referenceKeys = Array.isArray(record?.references?.used) ? record.references.used.slice(0,16).map(ref => ({ id: typeof ref?.id === 'string' ? ref.id.slice(0,240) : '', role: typeof ref?.role === 'string' ? ref.role.slice(0,40) : '' })) : [];
        activeArtifactId = artifactId; projection = projectRequestDetails(record, {activeSecrets}); const delivery = redactLocalDetailsText(deliveryStatus, activeSecrets, 80).replace(/https?:\/\/[^\s]+/giu, '[link removed]');
        el('scene').textContent = projection.scene || (projection.legacy ? 'Scene unavailable for this older image.' : 'Scene unavailable.'); el('copy').disabled = !projection.scene; el('diagnostics').hidden = typeof onDiagnostics !== 'function'; el('status').textContent = ''; el('generation').replaceChildren();
        for (const [label,value] of [['Connection',show(projection.provider.label)],['Connection ID',show(projection.provider.id)],['Model',show(projection.model.label)],['Model ID',show(projection.model.id)],['Requested', [projection.requested.aspectRatio,projection.requested.imageSize].filter(Boolean).join(' · ') || 'Unknown'],['Dispatched', [projection.dispatched.aspectRatio,projection.dispatched.imageSize].filter(Boolean).join(' · ') || 'Unknown'],['Actual dimensions',projection.effective ? `${projection.effective.width} × ${projection.effective.height}` : 'Unknown'],['Provider result',show(projection.result)],['Delivery',show(delivery)]]) row(label,value);
        dialog.showModal(); active = true; win.addEventListener('keydown', escapeGuard, true); el('close').focus({preventScroll:true}); const current = ++sequence; renderReferences(null,current);
        try { Promise.resolve(readPreviews(artifactId)).then(value => renderReferences(value,current), () => {}); } catch {}
    }, close, dispose() { if (disposed) return; close(); if (typeof unsubscribe === 'function') unsubscribe(); dialog.remove(); disposed = true; } };
}
