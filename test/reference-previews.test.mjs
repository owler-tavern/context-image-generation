import test from 'node:test';
import assert from 'node:assert/strict';
import { createReferencePreviewCache } from '../lib/scene-generation/reference-previews.js';
const png = Buffer.from([137,80,78,71,13,10,26,10]).toString('base64');
const ref = (imageData = png, extra = {}) => ({ id: 'one', role: 'avatar', label: '<img onerror=alert(1)>', mimeType: 'image/png', imageData, ...extra });
test('retains bounded copies and never mutates source descriptors', () => {
    const cache = createReferencePreviewCache({ maxBytes: 8 }); const input = [ref()]; const result = cache.put('a', input);
    assert.equal(result[0].available, true); result[0].label = 'changed'; input[0].imageData = 'changed';
    assert.equal(cache.get('a')[0].imageData, png); assert.equal(cache.get('a')[0].label, '<img onerror=alert(1)>');
    assert.deepEqual(cache.stats(), { entries: 1, bytes: 8 }); cache.remove('a'); assert.deepEqual(cache.stats(), { entries: 0, bytes: 0 });
});
test('LRU and idle expiration distinguish get from peek', () => {
    let time = 0; const cache = createReferencePreviewCache({ now: () => time, maxEntries: 2, maxBytes: 16, idleMs: 10 });
    cache.put('a', [ref()]); cache.put('b', [ref()]); time = 4; cache.get('a'); cache.peek('b'); cache.put('c', [ref()]);
    assert.equal(cache.peek('b'), null); time = 10; assert.ok(cache.peek('a')); time = 14;
    assert.equal(cache.peek('a'), null); assert.equal(cache.peek('c'), null); assert.deepEqual(cache.stats(), { entries: 0, bytes: 0 });
});
test('bounds aggregate bytes and descriptor count, skips oversized and invalid images', () => {
    const cache = createReferencePreviewCache({ maxBytes: 8 });
    const results = cache.put('a', [ref(), ref(), ref('!!!!'), ref(Buffer.alloc(9).toString('base64')), ...Array.from({ length: 20 }, () => ref(''))]);
    assert.equal(results.length, 16); assert.deepEqual(results.slice(0, 4).map(r => r.reason || 'ok'), ['ok', 'too-large', 'invalid', 'too-large']);
    cache.put('b', [ref()]); assert.equal(cache.peek('a'), null); assert.deepEqual(cache.stats(), { entries: 1, bytes: 8 });
    cache.clear(); cache.dispose(); assert.equal(cache.get('b'), null); assert.throws(() => cache.put('b', []), /disposed/);
});
test('rejects invalid magic, active MIME and noncanonical base64', () => {
    const cache = createReferencePreviewCache();
    const results = cache.put('a', [ref(Buffer.from('not image').toString('base64')), ref(png, { mimeType: 'image/svg+xml' }), ref('iVBORw0KGgp=')]);
    assert.deepEqual(results.map(r => r.reason), ['invalid', 'invalid', 'invalid']); assert.equal(cache.stats().bytes, 0);
});

test('timer proactively expires idle entries and reads refresh the deadline', () => {
    let time = 0, next = 0; const timers = new Map();
    const setTimer = (fn, delay) => { const id = ++next; timers.set(id, { fn, at:time+delay }); return id; };
    const clearTimer = id => timers.delete(id);
    const advance = value => { time = value; for (const [id,timer] of [...timers]) if (timer.at <= time) { timers.delete(id); timer.fn(); } };
    const cache = createReferencePreviewCache({ now:()=>time, setTimer, clearTimer, idleMs:10 }); const events=[];
    cache.subscribe(event => events.push(event)); cache.put('a',[ref()]);
    advance(5); cache.get('a'); advance(10); assert.equal(cache.stats().entries,1);
    advance(15); assert.deepEqual(cache.stats(),{entries:0,bytes:0});
    assert.deepEqual(events,[{id:'a',reason:'added'},{id:'a',reason:'expired'}]); assert.equal(timers.size,0);
});

test('events observe updates after replacement and isolate subscribers; disposal cancels timers', () => {
    let timerId=0; const timers=new Map();
    const cache=createReferencePreviewCache({maxEntries:1,setTimer:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,delay});return id;},clearTimer:id=>timers.delete(id)});
    const events=[]; cache.subscribe(()=>{throw new Error('subscriber');});
    const unsubscribe=cache.subscribe(event=>{events.push(event);if(event.reason==='updated') assert.equal(cache.peek(event.id)[0].label,'updated');});
    cache.put('a',[ref()]); cache.put('a',[ref(png,{label:'updated'})]); cache.put('b',[ref()]); cache.remove('b');
    cache.put('c',[ref()]); cache.clear(); cache.put('d',[ref()]); cache.dispose();
    assert.deepEqual(events.map(event=>event.reason),['added','updated','evicted','added','removed','added','cleared','added','disposed']);
    assert.equal(timers.size,0); unsubscribe(); assert.deepEqual(cache.stats(),{entries:0,bytes:0});
});
