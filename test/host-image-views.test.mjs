import test from 'node:test';
import assert from 'node:assert/strict';
import { createHostImageViews } from '../lib/ui/host-image-views.js';
const MiB = 1024 * 1024;
const artifact = { imageData: 'iVBORw0KGgo=', mimeType:'image/png' };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const img = () => ({ src:'', removeAttribute(key) { if (key === 'src') this.src = ''; } });
class Observer {
    static last;
    constructor(callback) { this.callback = callback; Observer.last = this; }
    observe() {} unobserve() {} disconnect() {}
    show(target, isIntersecting) { this.callback([{ target, isIntersecting }]); }
}
function setup(options = {}) {
    const urls = []; const revoked = [];
    const views = createHostImageViews({ read: async () => artifact, IntersectionObserverImpl:Observer, createObjectURL: blob => { urls.push(blob); return `blob:${urls.length}`; }, revokeObjectURL: url => revoked.push(url), ...options });
    return { views, urls, revoked };
}

test('only visible images load and leaving view revokes the URL', async () => {
    const { views, urls, revoked } = setup(); const image = img();
    views.bind(image, 1); await tick(); assert.equal(urls.length, 0);
    Observer.last.show(image, true); await tick(); assert.equal(image.src, 'blob:1');
    Observer.last.show(image, false); assert.equal(image.src, ''); assert.deepEqual(revoked, ['blob:1']);
    views.dispose();
});

test('concurrent reads and reservations are bounded while queued descriptors wait', async () => {
    const pending = []; let started = 0;
    const { views } = setup({ maxEntries:2, read: () => { started++; return new Promise(resolve => pending.push(resolve)); } });
    const images = [img(), img(), img()]; images.forEach((image, index) => { views.bind(image, index); Observer.last.show(image, true); });
    await tick(); assert.equal(started, 2);
    pending[0](artifact); pending[1](artifact); await tick(); assert.equal(started, 2);
    Observer.last.show(images[0], false); await tick(); assert.equal(started, 3);
    views.dispose(); pending[2](artifact); await tick(); assert.equal(images[2].src, '');
});

test('clearing one group preserves another and stale results cannot paint', async () => {
    let resolve; let signal;
    const { views, revoked } = setup({ read: (item, options) => item === 'slow' ? (signal = options.signal, new Promise(r => { resolve = r; })) : Promise.resolve(artifact) });
    const a = img(), b = img(); views.bind(a, 'slow', { group:'gallery', forceVisible:true }); views.bind(b, 'fast', { group:'viewer', forceVisible:true });
    await tick(); assert.equal(b.src, 'blob:1'); views.clear('gallery'); assert.equal(signal.aborted, true); resolve(artifact); await tick(); assert.equal(a.src, ''); assert.equal(b.src, 'blob:1');
    views.dispose(); assert.deepEqual(revoked, ['blob:1']);
});

test('a forced viewer can displace a gallery image under the budget', async () => {
    const { views } = setup({ maxBytes:32 * MiB, maxEntries:1 }); const a = img(), b = img();
    views.bind(a, 1, { forceVisible:true }); await tick(); assert.equal(a.src, 'blob:1');
    const closeViewer = views.bind(b, 2, { group:'viewer', forceVisible:true }); await tick(); assert.equal(a.src, ''); assert.equal(b.src, 'blob:2');
    closeViewer(); await tick(); assert.equal(b.src, ''); assert.equal(a.src, 'blob:3');
    views.dispose();
});

test('synchronous removal before the scheduled read prevents the read', async () => {
    let calls = 0;
    const { views } = setup({ read: async () => { calls++; return artifact; } });
    const unbind = views.bind(img(), 1, { forceVisible:true });
    unbind(); await tick(); assert.equal(calls, 0); views.dispose();
});

test('without an observer, bounded fallback loads images', async () => {
    const { views } = setup({ IntersectionObserverImpl:null }); const image = img();
    views.bind(image, 1); await tick(); assert.equal(image.src, 'blob:1'); views.dispose();
});
