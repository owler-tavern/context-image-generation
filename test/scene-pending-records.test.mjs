import test from 'node:test';
import assert from 'node:assert/strict';
import { scenePendingRecordKey, findScenePendingRecord, queueScenePendingRecord, removeScenePendingRecord } from '../lib/scene-generation/scene-pending-records.js';

const entry = (avatar = 'a.png', state = 'A') => ({ chatId: 'chat', epoch: 1, state: { state }, target: { chatId: 'chat', messageId: 0, requestBody: { avatar_url: avatar, file_name: 'chat' } } });
const store = pending => ({ schema: 1, pending });

test('a removed or replaced record cannot be requeued or deleted by a stale attempt', () => {
    const a = entry(), b = entry('a.png', 'B'), key = scenePendingRecordKey(a);
    assert.equal(queueScenePendingRecord(store({}), a, a), null);
    assert.equal(removeScenePendingRecord(store({}), a), null);
    const current = store({ [key]: b });
    assert.equal(queueScenePendingRecord(current, a, a), null);
    assert.equal(removeScenePendingRecord(current, a), null);
    assert.deepEqual(current.pending[key], b);
});

test('character namespaces with the same chat filename coexist', () => {
    const a = entry(), b = entry('b.png');
    let current = queueScenePendingRecord(store({}), a);
    current = queueScenePendingRecord(current, b);
    assert.notEqual(scenePendingRecordKey(a), scenePendingRecordKey(b));
    assert.equal(Object.keys(current.pending).length, 2);
    current = removeScenePendingRecord(current, a);
    assert.deepEqual(findScenePendingRecord(current, b).entry, b);
});

test('only an exact legacy record migrates; key ordering does not affect equality', () => {
    const a = entry(), legacy = store({ chat: a, unknown: { value: 1 } });
    const reordered = { target: { requestBody: { file_name: 'chat', avatar_url: 'a.png' }, messageId: 0, chatId: 'chat' }, state: { state: 'A' }, epoch: 1, chatId: 'chat' };
    assert.equal(findScenePendingRecord(legacy, reordered).key, 'chat');
    const migrated = queueScenePendingRecord(legacy, { ...a, epoch: 2 }, reordered);
    assert.deepEqual(migrated.pending[scenePendingRecordKey(a)], { ...a, epoch: 2 });
    assert.deepEqual(migrated.pending.unknown, { value: 1 });
    assert.equal(Object.hasOwn(migrated.pending, 'chat'), false);
    assert.deepEqual(legacy.pending.chat, a);
});

test('invalid records and occupied scoped keys never destroy legacy data', () => {
    const a = entry(), invalid = structuredClone(a); delete invalid.target.requestBody;
    const current = store({ chat: invalid });
    assert.equal(scenePendingRecordKey(invalid), null);
    assert.equal(findScenePendingRecord(current, invalid), null);
    assert.equal(queueScenePendingRecord(current, invalid), null);
    assert.equal(removeScenePendingRecord(current, invalid), null);
    assert.deepEqual(current.pending.chat, invalid);
    const occupied = store({ chat: a, [scenePendingRecordKey(a)]: entry('a.png', 'B') });
    assert.equal(queueScenePendingRecord(occupied, a, a), null);
});

test('group keys include captured group identity and reject malformed request bodies', () => {
    const group = { chatId: 'chat', epoch: 0, state: {}, target: { chatId: 'chat', groupId: 'group1', requestBody: { id: 'chat' } } };
    assert.notEqual(scenePendingRecordKey(group), scenePendingRecordKey({ ...group, target: { ...group.target, groupId: 'group2' } }));
    assert.equal(scenePendingRecordKey({ ...group, target: { ...group.target, requestBody: { id: 'other' } } }), null);
    assert.equal(scenePendingRecordKey({ ...group, target: { ...group.target, requestBody: { id: 'chat', extra: true } } }), null);
});

test('new scoped record supersedes an otherwise matching legacy record', () => {
    const a = entry(), b = entry('a.png', 'B');
    const current = store({ chat: a, [scenePendingRecordKey(a)]: b });
    assert.equal(findScenePendingRecord(current, a), null);
    assert.equal(queueScenePendingRecord(current, a, a), null);
    assert.equal(removeScenePendingRecord(current, a), null);
    assert.deepEqual(current.pending[scenePendingRecordKey(a)], b);
    assert.deepEqual(current.pending.chat, a);
});
