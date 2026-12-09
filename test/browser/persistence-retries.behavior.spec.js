import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';
import { createSceneStatePending } from '../../lib/scene-generation/scene-persistence.js';
import { getMessageFingerprint } from '../../lib/rp-target.js';

function pendingEntry() {
  return createSceneStatePending({
    chatId: 'test-chat', epoch: 0,
    state: { schema: 1, durableIdentityFacts: {}, sceneFacts: { location: 'forest' } },
    target: { chatId: 'test-chat', messageId: 0, messageFingerprint: getMessageFingerprint({ mes: '', is_user: false }), requestBody: { avatar_url: 'fixture.png', file_name: 'test-chat' } },
  });
}

async function setup(page, context) {
  const entry = pendingEntry();
  await page.clock.install();
  const fixture = await installHost({ page, context, initialSettings: { scene_state_pending: { schema: 1, pending: { 'test-chat': entry } } } });
  await page.route('**/api/chats/get', route => route.fulfill({ json: [{ chat_metadata: {} }] }));
  await fixture.load();
  return { fixture, entry };
}

async function tickAndWaitForSave(page, delay, count) {
  await page.clock.runFor(delay);
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBe(count);
}

test('failed scene persistence stops after five retries and manual retry starts a new budget', async ({ page, context }) => {
  const { fixture, entry } = await setup(page, context);
  await page.clock.runFor(100);
  for (const [index, delay] of [1500, 3000, 6000, 12000, 24000].entries()) await tickAndWaitForSave(page, delay + 100, index + 1);
  const before = await page.evaluate(() => ({ notices: host.notices.length, exhausted: host.notices.filter(item => item[1]?.includes('Chat save confirmation could not finish')).length, pending: host.settings['context-image-generation'].scene_state_pending.pending }));
  expect(before.exhausted).toBe(1);
  expect(Object.values(before.pending)).toEqual([{ ...entry, epoch: 1 }]);
  await page.clock.runFor(120000);
  expect(await page.evaluate(() => host.chatSaves)).toBe(5);
  expect(await page.evaluate(() => host.notices.length)).toBe(before.notices);
  await page.locator('#cig_advanced_setup > summary').click();
  await page.locator('#cig_retry_pending_scene_state').click();
  await tickAndWaitForSave(page, 1600, 6);
  expect(fixture.providerCalls).toHaveLength(0);
  expect(fixture.unexpected).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test('chat changes cancel a held scene persistence operation without subsequent retries', async ({ page, context }) => {
  const { fixture, entry } = await setup(page, context);
  await page.evaluate(() => { host.holdChatSaves = true; });
  await page.clock.runFor(1700);
  await expect.poll(() => page.evaluate(() => host.releaseChatSaves.length)).toBe(1);
  await page.clock.runFor(120000);
  expect(await page.evaluate(() => host.chatSaves)).toBe(1);
  await page.evaluate(async () => {
    host.context.chatId = 'other-chat';
    host.context.chat = [{ mes: 'Other', is_user: false }];
    await host.emit('chat_changed');
    host.holdChatSaves = false;
    host.releaseChatSaves.splice(0).forEach(resolve => resolve());
  });
  await page.clock.runFor(120000);
  expect(await page.evaluate(() => host.chatSaves)).toBe(1);
  expect(await page.evaluate(() => Object.values(host.settings['context-image-generation'].scene_state_pending.pending))).toEqual([{ ...entry, epoch: 1 }]);
  expect(fixture.providerCalls).toHaveLength(0);
  expect(fixture.unexpected).toEqual([]);
  expect(fixture.errors).toEqual([]);
});



test('legacy pending scene with no captured namespace is retained without writing', async ({ page, context }) => {
  const entry = pendingEntry();
  delete entry.target.requestBody;
  await page.clock.install();
  const fixture = await installHost({ page, context, initialSettings: { scene_state_pending: { schema: 1, pending: { 'test-chat': entry } } } });
  await fixture.load();
  await page.clock.runFor(120000);
  expect(await page.evaluate(() => host.chatSaves)).toBe(0);
  expect(await page.evaluate(() => host.settings['context-image-generation'].scene_state_pending.pending['test-chat'])).toEqual(entry);
  expect(fixture.providerCalls).toHaveLength(0);
  expect(fixture.unexpected).toEqual([]);
  expect(fixture.errors).toEqual([]);
});


test('replacing queued pending state before its timer preserves the newer record without a stale write', async ({ page, context }) => {
  const { fixture, entry } = await setup(page, context);
  await page.clock.runFor(100);
  const newer = { ...entry, state: { ...entry.state, sceneFacts: { location: 'newer' } } };
  await page.evaluate(newer => {
    host.settings['context-image-generation'].scene_state_pending.pending['test-chat'] = newer;
    host.saveSettings();
  }, newer);
  await page.clock.runFor(100000);
  expect(await page.evaluate(() => host.chatSaves)).toBe(0);
  expect(await page.evaluate(() => Object.values(host.settings['context-image-generation'].scene_state_pending.pending))).toEqual([newer]);
  expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'].scene_state_pending.pending))).toEqual([newer]);
  expect(fixture.providerCalls).toHaveLength(0);
  expect(fixture.unexpected).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test('a trusted baseline remains retryable when failed verification restores it', async ({ page, context }) => {
  const entry = pendingEntry();
  const baseline = { schema: 1, durableIdentityFacts: {}, sceneFacts: { location: 'earlier' } };
  entry.baselineState = baseline;
  await page.clock.install();
  const fixture = await installHost({ page, context, initialSettings: { scene_state_pending: { schema: 1, pending: { 'test-chat': entry } } } });
  await page.route('**/api/chats/get', route => route.fulfill({ json: [{ chat_metadata: {} }] }));
  await fixture.load();
  await page.evaluate(baseline => { host.metadata.contextImageGenerationStoryState = baseline; }, baseline);
  await page.clock.runFor(100);
  for (const [index, delay] of [1500, 3000, 6000, 12000, 24000].entries()) await tickAndWaitForSave(page, delay + 100, index + 1);
  expect(await page.evaluate(() => host.metadata.contextImageGenerationStoryState)).toEqual(baseline);
  expect(await page.evaluate(() => Object.values(host.settings['context-image-generation'].scene_state_pending.pending)[0].state)).toEqual(entry.state);
  expect(fixture.providerCalls).toHaveLength(0);
  expect(fixture.unexpected).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test('new wand generation preserves older pending state without a replacement scene receipt', async ({ page, context }) => {
  const entry = pendingEntry();
  await page.clock.install();
  const fixture = await installHost({ page, context, initialSettings: { scene_state_pending: { schema: 1, pending: { 'test-chat': entry } } } });
  await fixture.load();
  await page.clock.runFor(100);
  await page.evaluate(() => {
    host.context.chat[0] = { mes: 'A forest', is_user: false, name: 'Character', send_date: '2026-01-01' };
    document.querySelector('.mes_text').textContent = 'A forest';
  });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => fixture.providerCalls.length).toBe(1);
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  await expect.poll(() => page.evaluate(() => Object.values(host.settings['context-image-generation'].scene_state_pending.pending).length)).toBe(1);
  await expect.poll(() => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'].scene_state_pending.pending).length)).toBe(1);
  await page.clock.runFor(100000);
  expect(await page.evaluate(() => host.chatSaves)).toBe(1);
  expect(fixture.providerCalls).toHaveLength(1);
  expect(fixture.unexpected).toEqual([]);
  expect(fixture.errors).toEqual([]);
});
