import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

async function setMessage(page, text = 'A quiet forest with a silver river') {
  await page.evaluate(text => { host.context.chat[0] = { mes:text, is_user:false, name:'Character', send_date:'2026-01-01' }; document.querySelector('.mes_text').textContent = text; }, text);
}
function assertClean(host) { expect(host.unexpected).toEqual([]); expect(host.errors).toEqual([]); }
function deferredProvider() {
  let release, complete;
  const completed = new Promise(resolve => { complete = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  return { release, completed, handler: async route => { await gate; try { await route.fulfill({ json:imageResponse }); } catch { /* A cancelled browser request has already closed. */ } finally { complete(); } } };
}

test('loads settings, guards empty messages, and attaches a mocked wand generation', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  await expect.poll(() => page.evaluate(() => window.host.commands.map(c => c.name))).toContain('proimagine');
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.notices.map(n => n[1]))).toContain('No message content to generate from.');
  expect(await page.evaluate(() => [host.uploads.length, host.chatSaves, host.media.length])).toEqual([0,0,0]);
  await setMessage(page);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  expect(await page.evaluate(() => host.context.chat[0].extra?.media?.[0]?.url)).toBe('/fake/image.png');
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(await page.evaluate(() => host.uploads.length)).toBe(1);
  expect(host.providerCalls).toHaveLength(1);
  expect(JSON.stringify(host.providerCalls[0])).toContain('A quiet forest');
  expect(await page.evaluate(() => Object.keys(host.settings['context-image-generation'].scene_state_pending?.pending || {}))).toEqual([]);
  assertClean(host);
});

test('saved preference is restored from a cloned host snapshot after reload', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  await page.locator('#cig_settings_tab_preferences').click();
  await page.locator('#cig_use_previous_image').check();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'].use_previous_image)).toBe(true);
  // A later in-memory mutation without a save must not alter the persisted snapshot.
  await page.evaluate(() => { host.settings['context-image-generation'].use_previous_image = false; });
  await host.load();
  await page.locator('#cig_settings_tab_preferences').click();
  await expect(page.locator('#cig_use_previous_image')).toBeChecked();
  expect(await page.evaluate(() => host.settings['context-image-generation'].use_previous_image)).toBe(true);
  assertClean(host);
});

test('cancel while a provider response is pending prevents attachment', async ({ page, context }) => {
  const pending = deferredProvider();
  const host = await installHost({ page, context, providerHandler:pending.handler });
  try {
    await host.load(); await setMessage(page);
    const initialIssue = await page.locator('#cig_setup_issue').textContent();
    const initialStatus = await page.locator('#cig_settings_tab_setup').getAttribute('data-cig-status');
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await page.locator('#cig_advanced_setup > summary').click();
    await expect(page.locator('#cig_cancel_generation')).toBeEnabled();
    await page.locator('#cig_cancel_generation').click();
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    pending.release();
    await pending.completed;
    await expect.poll(() => page.evaluate(() => host.notices)).toContainEqual(['info', 'Image generation cancelled.', 'Context Image Generation']);
    expect(await page.evaluate(() => host.notices.filter(n => n[0] === 'error'))).toEqual([]);
    await expect(page.locator('#cig_setup_issue')).toHaveText(initialIssue);
    await expect(page.locator('#cig_settings_tab_setup')).toHaveAttribute('data-cig-status', initialStatus);
    expect(await page.evaluate(() => [host.uploads.length, host.chatSaves, host.media.length])).toEqual([0,0,0]);
    expect(host.providerCalls).toHaveLength(1);
    assertClean(host);
  } finally { pending.release(); }
});

test('provider failure is shown without an automatic paid retry', async ({ page, context }) => {
  const host = await installHost({ page, context, providerHandler: route => route.fulfill({ status:503, contentType:'application/json', body:JSON.stringify({ error:'provider unavailable' }) }) });
  await host.load(); await setMessage(page);
  await page.locator('#cig_settings_tab_preferences').click();
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.notices.filter(n => n[0] === 'error').length)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  await page.waitForTimeout(1000);
  expect(host.providerCalls).toHaveLength(1);
  expect(await page.evaluate(() => [host.uploads.length, host.chatSaves, host.media.length])).toEqual([0,0,0]);
  await expect(page.locator('#cig_setup_issue')).toContainText('Image generation');
  await expect(page.locator('#cig_settings_tab_setup')).toHaveAttribute('data-cig-status', 'issue');
  await expect(page.locator('#cig_settings_tab_setup')).toHaveAttribute('aria-label', /Connection issue/);
  await expect(page.locator('#cig_settings_tab_preferences')).toHaveAttribute('aria-selected', 'true');
  expect(host.unexpected).toEqual([]);
  expect(host.errors.filter(error => !error.includes('503'))).toEqual([]);
});

for (const change of ['replace message', 'switch chat']) {
  test(`${change} while generation is pending cannot attach to the new target`, async ({ page, context }) => {
    const pending = deferredProvider();
    const host = await installHost({ page, context, providerHandler:pending.handler });
    try {
      await host.load(); await setMessage(page);
      await page.locator('.cig_message_gen').click();
      await expect.poll(() => host.providerCalls.length).toBe(1);
      if (change === 'switch chat') await page.evaluate(async () => { host.context.chatId = 'other-chat'; host.context.chat = [{ mes:'Another chat', is_user:false, name:'Character', send_date:'2026-01-02' }]; await host.emit('chat_changed'); });
      else await page.evaluate(() => { host.context.chat[0] = { mes:'A replacement message', is_user:false, name:'Character', send_date:'2026-01-02' }; });
      pending.release();
      await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
      expect(await page.evaluate(() => host.context.chat[0].extra?.media || [])).toEqual([]);
      expect(await page.evaluate(() => host.media.length)).toBe(0);
      expect(await page.evaluate(() => host.notices.map(n => n[1]))).toContain('Image kept in the gallery because the original message is no longer active.');
      expect(await page.evaluate(() => host.settings['context-image-generation'].gallery.some(item => item.url === '/fake/image.png'))).toBe(true);
      expect(await page.evaluate(() => {
        const item = JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'].gallery.find(item => item.url === '/fake/image.png');
        return { chatId: item?.chatId, status: item?.sourceMetadata?.attachmentStatus, saves: host.chatSaves };
      })).toEqual({ chatId: 'test-chat', status: 'not-attached', saves: 0 });
      expect(host.providerCalls).toHaveLength(1);
      assertClean(host);
    } finally { pending.release(); }
  });
}

test('message menu preserves selected passage when native selection collapses', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load(); await setMessage(page);
  await page.evaluate(() => {
    const text = document.querySelector('.mes_text').firstChild;
    const range = document.createRange(); const start = text.textContent.indexOf('silver river'); range.setStart(text, start); range.setEnd(text, start + 'silver river'.length);
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    document.querySelector('.extraMesButtons').dispatchEvent(new PointerEvent('pointerdown', { bubbles:true }));
    selection.removeAllRanges();
  });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(JSON.stringify(host.providerCalls[0])).toContain('[Primary visual moment - focus on this selected passage]: silver river');
  assertClean(host);
});
