import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';
import { customCredentialRef } from '../../lib/providers/custom-connections.js';

test('editing a saved Custom connection fences an older Test connection response', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const ref = customCredentialRef(id);
  const connection = { schema: 1, id, label: 'Fixture', protocol: 'openai-images', catalogAuth: 'bearer', baseUrl: 'https://custom-old.example', modelsPath: '/v1/models', generationPath: '/v1/images/generations', enabled: true, credentialRef: ref };
  const host = await installHost({ page, context, initialSettings: { provider: id, model: 'chosen', custom_connection_keys: { [ref]: 'fixture-key' }, custom_connections: { schema: 1, connections: { [id]: connection }, models: { [id]: [{ id: 'chosen', providerId: id, connectionId: id, source: { kind: 'manual' } }] } } } });
  let release; const hold = new Promise(resolve => { release = resolve; });
  let oldCount = 0; const requests = [];
  await page.route(/https:\/\/custom-(?:old|new)\.example\/v1\/models$/u, async route => {
    const origin = new URL(route.request().url()).origin; requests.push(origin);
    const stale = origin === 'https://custom-old.example' && ++oldCount === 2;
    if (stale) await hold;
    try { await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { data: [{ id: stale ? 'stale-test-result' : 'current-model' }] } }); } catch (error) { if (!stale) throw error; }
  });
  try {
    await host.load();
    await expect.poll(() => oldCount).toBe(1);
    await page.locator('#cig_edit_connection').click();
    await page.locator('#cig_custom_connection_test').click();
    await expect.poll(() => oldCount).toBe(2);
    await page.locator('#cig_custom_connection_base_url').fill('https://custom-new.example');
    await page.locator('#cig_custom_connection_save').click();
    expect((await page.evaluate(() => host.settings['context-image-generation'])).custom_connection_keys[ref]).toBeUndefined();
    expect(requests).not.toContain('https://custom-new.example');
    await page.locator('#cig_custom_connection_editor details summary').click();
    await page.locator('#cig_custom_connection_key').fill('replacement-fixture-key');
    await page.locator('#cig_custom_connection_save').click();
    await expect.poll(() => requests.includes('https://custom-new.example')).toBe(true);
    release();
    await expect.poll(async () => (await page.evaluate(() => host.settings['context-image-generation'])).custom_connections.models[id].map(model => model.id)).toContain('current-model');
    expect((await page.evaluate(() => host.settings['context-image-generation'])).custom_connections.models[id].map(model => model.id)).not.toContain('stale-test-result');
    expect(host.providerCalls).toEqual([]);
    expect(host.unexpected).toEqual([]);
  } finally { release(); }
});


test('same-origin edits retain a key, while adding a generation origin clears it across reload', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const ref = customCredentialRef(id);
  const connection = { schema: 1, id, label: 'Fixture', protocol: 'openai-images', catalogAuth: 'none', baseUrl: 'https://custom-old.example', modelsPath: '/v1/models', generationPath: '/v1/images/generations', enabled: true, credentialRef: ref };
  const host = await installHost({ page, context, initialSettings: { provider: id, custom_connection_keys: { [ref]: 'fixture-key' }, custom_connections: { schema: 1, connections: { [id]: connection } } } });
  await host.load();
  await page.locator('#cig_edit_connection').click();
  await page.locator('#cig_custom_connection_base_url').fill('https://CUSTOM-OLD.example:443/');
  await page.locator('#cig_custom_connection_editor details summary').click();
  await page.locator('#cig_custom_connection_generation_path').fill('/different-path');
  await page.locator('#cig_custom_connection_save').click();
  expect((await page.evaluate(() => host.settings['context-image-generation'])).custom_connection_keys[ref]).toBe('fixture-key');
  await page.locator('#cig_custom_connection_dual').check();
  await page.locator('#cig_custom_connection_gemini_url').fill('https://other.example');
  await page.locator('#cig_custom_connection_save').click();
  await expect(page.locator('#cig_custom_connection_status')).toContainText('saved key was cleared');
  expect((await page.evaluate(() => host.settings['context-image-generation'])).custom_connection_keys[ref]).toBeUndefined();
  await page.reload();
  await expect(page.locator('#cig_settings')).toBeAttached();
  expect((await page.evaluate(() => host.settings['context-image-generation'])).custom_connection_keys[ref]).toBeUndefined();
  expect(host.providerCalls).toEqual([]);
});
