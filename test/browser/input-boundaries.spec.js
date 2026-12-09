import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

async function message(page, text) {
  await page.evaluate(text => {
    host.context.chat[0] = { mes: text, is_user: false, name: 'Character', send_date: '2026-01-01' };
    document.querySelector('.mes_text').textContent = text;
  }, text);
}

test('oversized scene refuses before provider dispatch and allows a shorter message afterward', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  await message(page, 'Private scene '.repeat(9000));
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.notices.map(n => n[1]))).toContain('Scene text is too long to process. Shorten it and try again.');
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(host.providerCalls).toHaveLength(0);
  expect(await page.evaluate(() => [host.uploads.length, host.chatSaves])).toEqual([0, 0]);
  await message(page, 'A quiet forest with a silver river');
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(host.providerCalls).toHaveLength(1);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toHaveLength(1);
  expect(host.errors[0]).toContain('category: input');
  expect(host.errors[0]).not.toContain('Private scene');
});

for (const [label, input] of [
  ['whitespace-heavy tag', '<tracker>private tracker</tracker><prose>A quiet forest</prose><div' + ' '.repeat(20000)],
  ['unclosed quoted tag', 'A quiet forest <div title="unclosed <tracker>private tracker</tracker> After.'],
  ['parallel block after unclosed quote', 'A quiet forest <div title="unclosed [PARALLEL|private]private tracker[/PARALLEL] After.'],
]) {
  test(`${label} keeps generation responsive and omits hidden tracker text`, async ({ page, context }) => {
    const host = await installHost({ page, context });
    await host.load();
    await message(page, input);
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    expect(host.providerCalls).toHaveLength(1);
    expect(JSON.stringify(host.providerCalls[0])).toContain('A quiet forest');
    expect(JSON.stringify(host.providerCalls[0])).not.toContain('private tracker');
    expect(host.unexpected).toEqual([]);
    expect(host.errors).toEqual([]);
  });
}


for (const provider of ['__proto__', 'constructor', 'prototype', 'toString']) {
  test(`persisted ${provider} provider cannot supply an inherited connection or route`, async ({ page, context }) => {
    const initialSettings = JSON.parse('{"provider":"' + provider + '","model":"fake","model_discovery":{"__proto__":{"evidence":{"acceptedCount":999}}},"provider_keys":{"__proto__":"private"}}');
    const host = await installHost({ page, context, initialSettings });
    await host.load();
    expect(host.providerCalls).toHaveLength(0);
    expect(host.unexpected).toEqual([]);
    expect(host.errors).toEqual([]);
    expect(await page.evaluate(() => Object.prototype.acceptedCount)).toBeUndefined();
    await page.locator('#cig_provider').selectOption('makersuite');
    await page.locator('#cig_model').selectOption('gemini-3.1-flash-image-preview');
    await message(page, 'A quiet forest with a silver river');
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    expect(host.providerCalls).toHaveLength(1);
    expect(host.errors).toEqual([]);
  });
}
