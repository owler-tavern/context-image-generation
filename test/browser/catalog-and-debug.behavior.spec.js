import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

const key = 'private-fixture-key-9821';
const prompt = 'Private fixture prompt 3842';
const requestId = 'private-request-id-9031';

async function prepare(page) {
  await page.evaluate(text => { host.context.chat[0] = { mes: text, is_user: false, name: 'Character', send_date: '2026-01-01' }; }, prompt);
}

async function failGeneration(page, host, expectedCalls) {
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(expectedCalls);
  await expect.poll(() => page.evaluate(() => host.notices.filter(n => n[0] === 'error').length)).toBe(expectedCalls);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
}

test('diagnostic logging is off by default, safe when enabled, and survives reload', async ({ page, context }) => {
  const logs = [];
  page.on('console', async message => { if (message.type() === 'error') logs.push(await Promise.all(message.args().map(arg => arg.jsonValue()))); });
  const host = await installHost({ page, context, initialSettings: { provider: 'linkapi', model: 'gemini-2.5-flash-image', linkapi_key: key, provider_keys: { linkapi: key } }, providerHandler: (route, calls) => route.fulfill({ status: calls.length < 3 ? 200 : 403, json: { error: { message: `authentication ${key} ${prompt} ${requestId}` } } }) });
  await host.load(); await prepare(page);
  await failGeneration(page, host, 1);
  expect(host.errors).toEqual([]);
  expect(logs).toEqual([]);
  await page.locator('#cig_advanced_setup > summary').click();
  await expect(page.locator('#cig_debug_logging')).not.toBeChecked();
  await page.locator('#cig_debug_logging').check();
  await failGeneration(page, host, 2);
  await expect.poll(() => logs.length).toBe(1);
  expect(logs[0]).toEqual(['[Context Image Generation]', { event: 'generation-failed', category: 'authentication', status: 200 }]);
  await failGeneration(page, host, 3);
  await expect.poll(() => logs.filter(args => args[0] === '[Context Image Generation]').length).toBe(2);
  const extensionLogs = logs.filter(args => args[0] === '[Context Image Generation]');
  expect(extensionLogs[1]).toEqual(['[Context Image Generation]', { event: 'generation-failed', category: 'authentication', status: 403 }]);
  expect(JSON.stringify(logs)).not.toMatch(/private-fixture-key|Private fixture prompt|private-request-id/);
  await page.reload();
  await expect(page.locator('#cig_settings')).toBeAttached();
  await page.locator('#cig_advanced_setup > summary').click();
  await expect(page.locator('#cig_debug_logging')).toBeChecked();
  expect(host.unexpected).toEqual([]);
});

test('adding a model at capacity keeps the saved catalog and selected model', async ({ page, context }) => {
  const selected = 'gemini-3.1-flash-image-preview';
  const records = Array.from({ length: 1000 }, (_, i) => ({ id: `manual-${i}`, source: 'manual' }));
  const host = await installHost({ page, context, initialSettings: { provider: 'makersuite', model: selected, model_records: { makersuite: records }, provider_models: { makersuite: records } } });
  await host.load();
  const before = await page.evaluate(() => structuredClone(host.settings['context-image-generation']));
  expect(before.model_records.makersuite).toHaveLength(1000);
  await page.locator('#cig_advanced_setup > summary').click();
  await page.locator('#cig_model_manager summary').click();
  await page.locator('#cig_managed_model_id').fill('overflow-model');
  await page.locator('#cig_add_model').click();
  await expect.poll(() => page.evaluate(() => host.notices.filter(n => n[0] === 'warning').map(n => n[1]))).toContain('Saved model limit reached. Remove models before adding or refreshing.');
  const after = await page.evaluate(() => structuredClone(host.settings['context-image-generation']));
  expect(after.model_records.makersuite).toEqual(before.model_records.makersuite);
  expect(after.provider_models.makersuite).toEqual(before.provider_models.makersuite);
  expect(after.model).toBe(selected);
  await expect(page.locator('#cig_model')).toHaveValue(selected);
  expect(host.providerCalls).toHaveLength(0);
  expect(host.errors).toEqual([]);
  expect(host.unexpected).toEqual([]);
});
