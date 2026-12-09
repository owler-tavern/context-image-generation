import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunPresentation } from '../lib/ui/run-presentation.js';

class Element {
    constructor() { this.children = []; this.attributes = {}; this.parentNode = null; this.hidden = false; this.disabled = false; }
    setAttribute(name, value) { this.attributes[name] = value; }
    appendChild(child) { child.remove(); this.children.push(child); child.parentNode = this; }
    remove() { if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1); this.parentNode = null; }
    addEventListener(type, listener) { this[type] = listener; }
    click() { if (!this.hidden && !this.disabled) this.clickListener?.(); }
}
// Keep the fake DOM deliberately small: behavior is verified in the host browser too.
Element.prototype.addEventListener = function (type, listener) { this[`${type}Listener`] = listener; };
const document = { createElement: () => new Element() };
const buttons = (row) => row.children[2].children;
const button = (row, label) => buttons(row).find((node) => node.textContent === label);

test('per-run retry remains single flight across rerenders and carries billing notice', async () => {
    let release;
    const calls = [];
    const ui = createRunPresentation({ document, onRetry: (id) => { calls.push(id); return new Promise((resolve) => { release = resolve; }); } });
    const container = new Element();
    const view = { id: 'one', state: 'failed', retryAvailable: true };
    const row = ui.render(view, container);
    const retry = button(row, 'Retry');
    retry.click();
    assert.equal(ui.render(view, container), row);
    retry.click();
    assert.deepEqual(calls, ['one']);
    assert.match(row.children[0].children[2].textContent, /new request.*charge/);
    release();
    await new Promise((resolve) => setImmediate(resolve));
    retry.click();
    assert.deepEqual(calls, ['one', 'one']);
});

test('save recovery cannot offer paid retry, and cancellation targets only its own run', () => {
    const cancelled = [];
    const ui = createRunPresentation({ document, onCancel: (id) => cancelled.push(id), onRetry() {}, onSave() {}, onDownload() {} });
    const container = new Element();
    const active = ui.render({ id: 'active', state: 'generating', cancellable: true }, container);
    const failed = ui.render({ id: 'failed', state: 'failed', retryAvailable: true, saveRecovery: { saveAgain: true, download: true } }, container);
    assert.equal(button(failed, 'Retry').hidden, true);
    assert.equal(button(failed, 'Save again').hidden, false);
    assert.equal(button(failed, 'Download').hidden, false);
    button(active, 'Cancel').click();
    assert.deepEqual(cancelled, ['active']);
    ui.remove('active');
    assert.deepEqual(container.children, [failed]);
    ui.dispose();
    assert.equal(container.children.length, 0);
});


test('elapsed-only updates do not rewrite live status or replace focused controls', () => {
    const ui = createRunPresentation({ document, onCancel() {} });
    const container = new Element();
    const view = { id:'one', state:'generating', cancellable:true, elapsedText:'1s elapsed.' };
    const row = ui.render(view, container);
    const status = row.children[0];
    const title = status.children[0];
    const message = status.children[1];
    const notice = status.children[2];
    const cancel = button(row, 'Cancel');
    let writes = 0;
    for (const node of [title, message, notice]) {
        let value = node.textContent;
        Object.defineProperty(node, 'textContent', { get:() => value, set(next) { writes++; value = next; } });
    }
    ui.render({ ...view, elapsedText:'2s elapsed.' }, container);
    assert.equal(writes, 0);
    assert.equal(row.children[1].textContent, '2s elapsed.');
    assert.equal(row.children[1].attributes['aria-live'], 'off');
    assert.equal(button(row, 'Cancel'), cancel);
});
