import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

for (const [label, initialSettings, enabled] of [
  ['new settings', {}, false],
  ['legacy character preference', { use_char_avatar: true, use_user_avatar: false }, true],
  ['legacy persona preference', { use_char_avatar: false, use_user_avatar: true }, true],
  ['both legacy preferences off', { use_char_avatar: false, use_user_avatar: false }, false],
]) {
  test(`one global avatar preference survives reload: ${label}`, async ({ page, context }) => {
    const host = await installHost({ page, context, initialSettings });
    await host.load();
    await page.locator('#cig_settings_tab_preferences').click();
    await expect(page.locator('#cig_use_avatars')).toHaveCount(1);
    await expect(page.locator('#cig_use_avatars')).toBeChecked({ checked: enabled });
    await expect(page.locator('#cig_use_char_avatar, #cig_use_user_avatar')).toHaveCount(0);
    expect(await page.evaluate(() => {
      const settings = window.host.settings['context-image-generation'];
      return { enabled: settings.use_avatars, char: Object.hasOwn(settings, 'use_char_avatar'), persona: Object.hasOwn(settings, 'use_user_avatar') };
    })).toEqual({ enabled, char: Object.hasOwn(initialSettings, 'use_char_avatar'), persona: Object.hasOwn(initialSettings, 'use_user_avatar') });
    expect(await page.evaluate(() => {
      const persisted = JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'];
      return { enabled: persisted.use_avatars, char: Object.hasOwn(persisted, 'use_char_avatar'), persona: Object.hasOwn(persisted, 'use_user_avatar') };
    })).toEqual({ enabled, char: Object.hasOwn(initialSettings, 'use_char_avatar'), persona: Object.hasOwn(initialSettings, 'use_user_avatar') });
    await page.reload();
    await expect(page.locator('#cig_settings')).toBeAttached();
    await page.locator('#cig_settings_tab_preferences').click();
    await expect(page.locator('#cig_use_avatars')).toBeChecked({ checked: enabled });
    expect(host.providerCalls).toHaveLength(0);
    expect(host.unexpected).toEqual([]);
    expect(host.errors).toEqual([]);
  });
}

test('incomplete readiness stays advisory and connection editing has working focus and cancel', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: { provider: 'linkapi' } });
  await host.load();
  await expect(page.locator('#cig_setup_status')).toHaveAttribute('data-cig-readiness', 'needs-key');
  await expect(page.locator('#cig_setup_status')).toHaveAttribute('role', 'status');
  await expect(page.locator('#cig_setup_status')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('#cig_setup_status')).not.toContainText(/connected|online/i);
  await expect(page.locator('#cig_setup_fix')).toHaveText('Add key');
  await expect(page.locator('#cig_settings_tab_setup')).toHaveAttribute('aria-label', /Connection incomplete/);
  await page.locator('#cig_edit_connection').click();
  await expect(page.locator('#cig_connection_editor')).toBeVisible();
  await expect(page.locator('#cig_connection_preset')).toBeFocused();
  await page.locator('#cig_connection_editor_cancel').click();
  await expect(page.locator('#cig_connection_editor')).toBeHidden();
  await page.locator('#cig_settings_tab_preferences').click();
  await page.locator('#cig_system_instruction').fill('Illustrate the scene.');
  await expect(page.locator('#cig_settings_tab_preferences')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#cig_settings_tab_setup')).toHaveAttribute('aria-selected', 'false');
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

test('legacy automatic-generation preferences cannot dispatch from render or chat events', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: { auto_generate: 'all', regenerate_on_swipe: true } });
  await host.load();
  await expect(page.locator('#cig_auto_generate, #cig_regenerate_on_swipe')).toHaveCount(0);
  await page.evaluate(async () => {
    window.host.context.chat[0].mes = 'A quiet forest';
    for (const name of ['character_rendered', 'user_rendered', 'chat_changed', 'chat_created']) await window.host.emit(name, 0);
  });
  // Observe beyond the current 100ms chat and 500ms startup injection timers.
  // This is a bounded event observation, not a proof about arbitrary delays.
  await page.waitForTimeout(600);
  await expect(page.locator('.cig_message_gen')).toHaveCount(1);
  expect(host.providerCalls).toHaveLength(0);
  expect(await page.evaluate(() => [window.host.uploads.length, window.host.chatSaves])).toEqual([0, 0]);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});
