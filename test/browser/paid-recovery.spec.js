import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

async function prepare(page) {
  await page.evaluate(() => {
    host.context.chat[0] = { mes: 'A quiet forest with a silver river', is_user: false, name: 'Character', send_date: '2026-01-01' };
    document.querySelector('.mes_text').textContent = host.context.chat[0].mes;
  });
}
function deferredProvider() {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  return { release, handler: async route => { await gate; await route.fulfill({ json: imageResponse }); } };
}
function assertExpectedErrors(host) {
  expect(host.unexpected).toEqual([]);
  expect(host.errors.filter(message => !message.includes('Image generation error:'))).toEqual([]);
}

test('upload failure offers download and saves the same paid image on retry', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load(); await prepare(page);
  await page.evaluate(() => { host.failUploads = true; });
  await page.locator('.cig_message_gen').click();
  const row = page.locator('#cig_pending_images .cig-pending-row');
  await expect(row).toHaveCount(1);
  await expect(row.locator('.cig_recovery_save')).toBeEnabled();
  const id = await row.getAttribute('data-artifact-id');
  expect(id).toBeTruthy();
  const download = page.waitForEvent('download');
  await row.locator('.cig_recovery_download').click();
  expect((await download).suggestedFilename()).toBe('generated-image.png');
  await expect(row).toHaveCount(1);
  await page.evaluate(() => { host.failUploads = false; });
  await row.locator('.cig_recovery_save').click();
  await expect(row).toHaveCount(0);
  const state = await page.evaluate(() => ({ uploads: host.uploads, gallery: host.settings['context-image-generation'].gallery }));
  expect(state.uploads).toHaveLength(2);
  expect(state.uploads[0][0]).toBe(state.uploads[1][0]);
  expect(state.uploads[0][2]).toBe(`cig_${id}`);
  expect(state.uploads[1][2]).toBe(`cig_${id}`);
  expect(state.gallery.filter(item => item.id === id)).toHaveLength(1);
  expect(host.providerCalls).toHaveLength(1);
  assertExpectedErrors(host);
});

test('gallery retry reuses the uploaded file and upserts the original artifact', async ({ page, context }) => {
  const pending = deferredProvider();
  const host = await installHost({ page, context, providerHandler: pending.handler });
  try {
    await host.load(); await prepare(page);
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await page.evaluate(() => {
      host.context.chat[0] = { mes: 'Replacement message', is_user: false, name: 'Character', send_date: '2026-01-02' };
      host.failSettings = true;
    });
    pending.release();
    const row = page.locator('#cig_pending_images .cig-pending-row');
    await expect(row.locator('.cig_recovery_save')).toBeEnabled();
    const id = await row.getAttribute('data-artifact-id');
    expect(id).toBeTruthy();
    expect(await page.evaluate(() => host.uploads.length)).toBe(1);
    await page.evaluate(() => { host.failSettings = false; });
    await row.locator('.cig_recovery_save').click();
    await expect(row).toHaveCount(0);
    const state = await page.evaluate(() => ({ uploads: host.uploads, gallery: host.settings['context-image-generation'].gallery }));
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0][2]).toBe(`cig_${id}`);
    expect(state.gallery.filter(item => item.id === id)).toHaveLength(1);
    expect(state.gallery.find(item => item.id === id).url).toBe('/fake/image.png');
    expect(host.providerCalls).toHaveLength(1);
    assertExpectedErrors(host);
  } finally { pending.release(); }
});

test('late chat save reconciles the captured chat after releasing the wand', async ({ page, context }) => {
  test.setTimeout(45000);
  const host = await installHost({ page, context });
  await host.load(); await prepare(page);
  await page.evaluate(() => { host.holdChatSaves = true; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.releaseChatSaves.length)).toBe(1);
  const row = page.locator('#cig_pending_images .cig-pending-row');
  await expect(row).toHaveCount(1);
  const id = await row.getAttribute('data-artifact-id');
  expect(id).toBeTruthy();
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/, { timeout: 22000 });
  await expect(row.locator('.cig_recovery_save')).toBeDisabled();
  await expect(row.locator('.cig_recovery_download')).toBeEnabled();
  const mediaBeforeSwitch = await page.evaluate(() => host.media.length);
  await page.evaluate(async () => {
    host.context.chatId = 'other-chat';
    host.context.chat = [{ mes: 'Another chat', is_user: false, name: 'Character', send_date: '2026-01-02' }];
    document.querySelector('.mes_text').textContent = 'Another chat';
    await host.emit('chat_changed');
    host.releaseChatSaves.splice(0).forEach(resolve => resolve());
  });
  await expect(row).toHaveCount(0, { timeout: 12000 });
  const state = await page.evaluate(() => ({ saved: host.savedChats['test-chat'], active: host.context.chat, mediaCount: host.media.length, text: document.querySelector('.mes_text').textContent }));
  expect(state.saved[1].extra.media.some(media => media.cig_artifact_id === id && media.url === '/fake/image.png')).toBe(true);
  expect(state.active[0].extra?.media || []).toEqual([]);
  expect(state.mediaCount).toBe(mediaBeforeSwitch);
  expect(state.text).toBe('Another chat');
  expect(host.providerCalls).toHaveLength(1);
  assertExpectedErrors(host);
});





test('returning to the original chat during a held upload does not attach stale media', async ({ page, context }) => {
  const host = await installHost({ page, context });
  try {
    await host.load(); await prepare(page);
    await page.evaluate(() => { host.holdUploads = true; });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => page.evaluate(() => host.releaseUploads.length)).toBe(1);
    const row = page.locator('#cig_pending_images .cig-pending-row');
    await expect(row).toHaveCount(1);
    const id = await row.getAttribute('data-artifact-id');
    expect(id).toBeTruthy();
    await page.evaluate(async () => {
      const original = structuredClone(host.context.chat);
      host.context.chatId = 'other-chat';
      host.context.chat = [{ mes: 'Another chat', is_user: false, name: 'Character', send_date: '2026-01-02' }];
      await host.emit('chat_changed');
      host.context.chatId = 'test-chat';
      host.context.chat = original;
      await host.emit('chat_changed');
      host.holdUploads = false;
      host.releaseUploads.splice(0).forEach(resolve => resolve());
    });
    await expect(row).toHaveCount(0);
    const state = await page.evaluate(() => ({
      chat: host.context.chat,
      chatSaves: host.chatSaves,
      mediaCount: host.media.length,
      uploads: host.uploads,
      gallery: host.settings['context-image-generation'].gallery,
      persisted: JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'].gallery,
    }));
    expect(state.chat[0].extra?.media || []).toEqual([]);
    expect(state.mediaCount).toBe(0);
    expect(state.chatSaves).toBe(0);
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0][2]).toBe(`cig_${id}`);
    expect(state.gallery.filter(item => item.id === id)).toHaveLength(1);
    expect(state.persisted.filter(item => item.id === id)).toHaveLength(1);
    expect(state.persisted.find(item => item.id === id)).toMatchObject({ url: '/fake/image.png', chatId: 'test-chat', sourceMetadata: { attachmentStatus: 'not-attached' } });
    expect(host.providerCalls).toHaveLength(1);
    assertExpectedErrors(host);
  } finally {
    await page.evaluate(() => { host.holdUploads = false; host.releaseUploads.splice(0).forEach(resolve => resolve()); }).catch(() => {});
  }
});
