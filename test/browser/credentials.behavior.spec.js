import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';
import { connectionRevision, customModelRouteRevision } from '../../lib/providers/custom-connections.js';

const selected = 'fixture-selected-secret';
const other = 'fixture-other-secret';
const initialSettings = { provider: 'linkapi', model: 'gemini-2.5-flash-image', linkapi_key: selected, provider_keys: { linkapi: selected, openai: other }, extra_story_tools: { schema: 1, enabled: true, gallery: true } };

async function prepare(page) {
  await page.evaluate(() => { host.context.chat[0] = { mes: 'A forest', is_user: false, name: 'Character', send_date: '2026-01-01' }; });
}

async function editLinkapi(page) {
  await page.locator('#cig_edit_connection').click();
  await page.locator('#cig_connection_preset').selectOption('linkapi');
}

test('saved LinkAPI key is blank in editor, blank save preserves it, clear survives reload', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings });
  await host.load();
  await editLinkapi(page);
  await expect(page.locator('#cig_provider_api_key')).toHaveValue('');
  await expect(page.locator('#cig_provider_key_warning')).toContainText('backups');
  await page.locator('#cig_builtin_connection_save').click();
  expect(await page.evaluate(() => host.settings['context-image-generation'].provider_keys.linkapi)).toBe(selected);
  await page.locator('#cig_builtin_connection_clear_key').check();
  await page.locator('#cig_builtin_connection_save').click();
  await page.reload();
  await expect(page.locator('#cig_settings')).toBeAttached();
  expect(await page.evaluate(() => [host.settings['context-image-generation'].provider_keys.linkapi, host.settings['context-image-generation'].linkapi_key])).toEqual(['', '']);
  await editLinkapi(page);
  await expect(page.locator('#cig_provider_api_key')).toHaveValue('');
  expect(host.unexpected).toEqual([]);
});

test('LinkAPI generation sends only captured selected credential and does not expose it in gallery', async ({ page, context }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const host = await installHost({ page, context, initialSettings, providerHandler: async route => { await gate; await route.fulfill({ json: imageResponse }); } });
  try {
    await host.load(); await prepare(page);
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await page.evaluate(() => { const s = host.settings['context-image-generation']; s.provider_keys.linkapi = 'fixture-rotated-secret'; s.linkapi_key = 'fixture-rotated-secret'; });
    release();
    await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    expect(host.providerCalls[0].proxy_password).toBe(selected);
    expect(JSON.stringify(host.providerCalls[0])).not.toContain(other);
    await page.locator('#cig_advanced_setup > summary').click();
    await page.locator('#cig_show_preflight').click();
    const inspection = await page.locator('#cig_preflight_summary').textContent();
    expect(inspection).not.toContain(selected);
    expect(inspection).not.toContain(other);
    expect(inspection).not.toContain('fixture-rotated-secret');
    const gallery = await page.evaluate(() => JSON.stringify(host.settings['context-image-generation'].gallery));
    expect(gallery).not.toContain(selected);
    expect(gallery).not.toContain(other);
    expect(host.unexpected).toEqual([]);
  } finally { release(); }
});


test('provider error renders hostile text literally and redacts the active key', async ({ page, context }) => {
  const hostile = `<img src=x onerror="window.attacked=1"> ${selected}`;
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ json: { error: { message: hostile } } }) });
  await host.load(); await prepare(page);
  await page.locator('.cig_message_gen').click();
  const toast = page.locator('.toast-error .toast-message');
  await expect(toast).toContainText('[redacted credential]');
  await expect(toast).toContainText('<img');
  await expect(toast).not.toContainText(selected);
  await expect(toast.locator('img')).toHaveCount(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(await page.evaluate(() => window.attacked)).toBeUndefined();
  expect(host.unexpected).toEqual([]);
});


test('custom Gemini connection sends only its selected key through the host proxy', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const ref = 'custom:123e4567-e89b-42d3-a456-426614174099';
  const connection = { schema: 1, id, label: 'Fixture Gateway', protocol: 'gemini-compatible', baseUrl: 'https://fixture.invalid', modelsPath: '/v1beta/models', credentialRef: ref, enabled: true };
  const model = { id: 'fixture-image', transportId: 'sillytavern-gemini-proxy' };
  const now = new Date().toISOString();
  const revision = connectionRevision(connection);
  const customSettings = { provider: id, model: model.id, provider_keys: { openai: other }, custom_connection_keys: { [ref]: selected }, custom_connections: { schema: 1, connections: { [id]: connection }, models: { [id]: [model] }, evidence: { [id]: { state: 'verified', revision, observedAt: now } }, modelEvidence: { [id]: { [model.id]: { state: 'supported', revision: customModelRouteRevision(connection, model), observedAt: now } } }, confirmations: { [id]: { revision, confirmedAt: now } } } };
  const host = await installHost({ page, context, initialSettings: customSettings });
  await host.load(); await prepare(page);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  expect(host.providerCalls[0].proxy_password).toBe(selected);
  expect(host.providerCalls[0].reverse_proxy).toBe(connection.baseUrl);
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(JSON.stringify(host.providerCalls[0])).not.toContain(other);
  expect(host.unexpected).toEqual([]);
});


test('saved key warning and clear control remain usable across viewport widths', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings });
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await host.load(); await editLinkapi(page);
    const key = page.locator('#cig_provider_api_key');
    const warning = page.locator('#cig_provider_key_warning');
    const clear = page.locator('#cig_builtin_connection_clear_key');
    await expect(key).toBeVisible();
    await expect(warning).toBeVisible();
    await expect(clear).toBeVisible();
    for (const element of [key, warning, clear]) {
      await element.scrollIntoViewIfNeeded();
      const rect = await element.boundingBox();
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
    }
    await key.focus();
    await page.keyboard.press('Tab');
    await expect(clear).toBeFocused();
  }
  expect(host.unexpected).toEqual([]);
});


test('custom Images connection sends its selected bearer key to the intercepted gateway', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const ref = 'custom:123e4567-e89b-42d3-a456-426614174099';
  const connection = { schema: 1, id, label: 'Fixture Gateway', protocol: 'openai-images', baseUrl: 'https://fixture.invalid', modelsPath: '/v1/models', generationPath: '/v1/images/generations', credentialRef: ref, enabled: true };
  const model = { id: 'fixture-image', transportId: 'openai-images' };
  const now = new Date().toISOString();
  const revision = connectionRevision(connection);
  const customSettings = { provider: id, model: model.id, provider_keys: { openai: other }, custom_connection_keys: { [ref]: selected }, custom_connections: { schema: 1, connections: { [id]: connection }, models: { [id]: [model] }, evidence: { [id]: { state: 'verified', revision, observedAt: now } }, modelEvidence: { [id]: { [model.id]: { state: 'supported', revision: customModelRouteRevision(connection, model), observedAt: now } } }, confirmations: { [id]: { revision, confirmedAt: now } } } };
  const host = await installHost({ page, context, initialSettings: customSettings });
  const calls = [];
  await page.route('https://fixture.invalid/v1/images/generations', async route => {
    calls.push({ headers: await route.request().allHeaders(), body: route.request().postData() });
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { data: [{ b64_json: imageResponse.responseContent.parts[0].inlineData.data }] } });
  });
  await host.load(); await prepare(page);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => calls.length).toBe(1);
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(calls[0].headers.authorization).toBe(`Bearer ${selected}`);
  expect(JSON.stringify(calls[0])).not.toContain(other);
  expect(host.unexpected).toEqual([]);
});
