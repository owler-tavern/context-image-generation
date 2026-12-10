import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const initialSettings = { provider: 'linkapi', model: 'gemini-2.5-flash-image', linkapi_key: 'first-key', provider_keys: { linkapi: 'first-key' } };
async function prepare(page) {
  await page.evaluate(() => { host.context.chat[0] = { mes: 'A quiet forest with a silver river', is_user: false, name: 'Character', send_date: '2026-01-01' }; });
}
async function failFirstRun(page, host) {
  await host.load(); await prepare(page);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  const row = page.locator('.cig-run[data-state="failed"]').last();
  await expect(row).toBeVisible();
  const id = await row.getAttribute('data-run-id');
  return page.locator('.cig-run').filter({ has: page.locator('button') }).locator(`xpath=self::*[@data-run-id="${id}"]`);
}

test('explicit retry sends one new request using the current credential', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: (route, calls) => calls.length === 1 ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.fulfill({ json: imageResponse }) });
  const row = await failFirstRun(page, host);
  await page.evaluate(() => { const s = host.settings['context-image-generation']; s.provider_keys.linkapi = 'rotated-key'; s.linkapi_key = 'rotated-key'; });
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect.poll(() => host.providerCalls.length).toBe(2);
  expect(host.providerCalls[1].proxy_password).toBe('rotated-key');
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig-run[data-state="completed"]').last()).toBeVisible();
  expect(host.unexpected).toEqual([]);
});

test('changed target requires review and never silently sends a new request', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  const row = await failFirstRun(page, host);
  await page.evaluate(() => { host.context.chat[0].mes = 'A different scene'; });
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  const review = row.getByRole('button', { name: 'Review current message', exact: true });
  await expect(review).toBeVisible();
  expect(host.providerCalls).toHaveLength(1);
  await review.click();
  await expect.poll(() => host.providerCalls.length).toBe(2);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(host.unexpected).toEqual([]);
});

test('repeated retry clicks do not issue duplicate requests', async ({ page, context }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const host = await installHost({ page, context, initialSettings, providerHandler: async (route, calls) => { if (calls.length === 1) return route.fulfill({ status: 503, body: 'Unavailable' }); await gate; return route.fulfill({ json: imageResponse }); } });
  try {
    const row = await failFirstRun(page, host);
    await row.getByRole('button', { name: 'Retry', exact: true }).evaluate(button => { button.click(); button.click(); });
    await expect.poll(() => host.providerCalls.length).toBe(2);
    release();
    await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
    await expect(page.locator('.cig-run[data-state="completed"]').last()).toBeVisible();
    expect(host.providerCalls).toHaveLength(2);
  } finally { release(); }
});


test('changed route requires review before any new dispatch', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  const row = await failFirstRun(page, host);
  await page.evaluate(() => { host.settings['context-image-generation'].model = 'gemini-3-pro-image-preview'; });
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.locator('.cig-run').getByRole('button', { name: 'Review current message', exact: true })).toBeVisible();
  expect(host.providerCalls).toHaveLength(1);
});

test('changed materialized avatar bytes require review', async ({ page, context }) => {
  let avatar = Buffer.from(imageResponse.responseContent.parts[0].inlineData.data, 'base64');
  const host = await installHost({ page, context, initialSettings: { ...initialSettings, use_avatars: true }, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  await page.route('**/characters/fixture.png', route => route.fulfill({ body: avatar, contentType: 'image/png' }));
  const row = await failFirstRun(page, host);
  avatar = Buffer.from('/9j/2Q==', 'base64');
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.locator('.cig-run').getByRole('button', { name: 'Review current message', exact: true })).toBeVisible();
  expect(host.providerCalls).toHaveLength(1);
});

test('expired session descriptor requires review', async ({ page, context }) => {
  await page.clock.install();
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  const row = await failFirstRun(page, host);
  await page.clock.fastForward('30:01');
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.locator('.cig-run').getByRole('button', { name: 'Review current message', exact: true })).toBeVisible();
  expect(host.providerCalls).toHaveLength(1);
});


test('retry preserves the exact focused scene sent in the original request', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: (route, calls) => calls.length === 1 ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.fulfill({ json: imageResponse }) });
  await host.load(); await prepare(page);
  await page.evaluate(() => {
    const text = document.querySelector('.mes_text').firstChild;
    const start = text.textContent.indexOf('silver river');
    const range = document.createRange(); range.setStart(text, start); range.setEnd(text, start + 'silver river'.length);
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    document.querySelector('.extraMesButtons').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    selection.removeAllRanges();
  });
  await page.locator('.cig_message_gen').click();
  const row = page.locator('.cig-run[data-state="failed"]').last(); await expect(row).toBeVisible();
  expect(JSON.stringify(host.providerCalls[0])).toContain('[Primary visual moment - focus on this selected passage]: silver river');
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect.poll(() => host.providerCalls.length).toBe(2);
  expect(host.providerCalls[1]).toEqual(host.providerCalls[0]);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  await expect(page.locator('.cig-run[data-state="completed"]').last()).toBeVisible();
});

test('reload loses session replay and never triggers an automatic request', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  await failFirstRun(page, host);
  await page.reload();
  await expect(page.locator('#cig_settings')).toBeAttached();
  await expect(page.locator('.cig-run[data-state="failed"]')).toHaveCount(0);
  expect(host.providerCalls).toHaveLength(1);
  await prepare(page);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(2);
  await expect(page.locator('.cig-run[data-state="failed"]').last()).toBeVisible();
});


test('unsupported changed model requires review before dispatch', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  const row = await failFirstRun(page, host);
  await page.evaluate(() => { host.settings['context-image-generation'].model = 'unsupported-fixture-model'; });
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.locator('.cig-run').getByRole('button', { name: 'Review current message', exact: true })).toBeVisible();
  expect(host.providerCalls).toHaveLength(1);
});

test('credential rotated during avatar preparation is used for retry dispatch', async ({ page, context }) => {
  let release, reads = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const host = await installHost({ page, context, initialSettings: { ...initialSettings, use_avatars: true }, providerHandler: (route, calls) => calls.length === 1 ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.fulfill({ json: imageResponse }) });
  await page.route('**/characters/fixture.png', async route => {
    reads++;
    if (reads > 1) await gate;
    return route.fulfill({ body: Buffer.from(imageResponse.responseContent.parts[0].inlineData.data, 'base64'), contentType: 'image/png', headers: { 'cache-control': 'no-store' } });
  });
  try {
    const row = await failFirstRun(page, host);
    await row.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect.poll(() => reads).toBeGreaterThan(1);
    expect(host.providerCalls).toHaveLength(1);
    await page.evaluate(() => { const s = host.settings['context-image-generation']; s.provider_keys.linkapi = 'late-key'; s.linkapi_key = 'late-key'; });
    release();
    await expect.poll(() => host.providerCalls.length).toBe(2);
    expect(host.providerCalls[1].proxy_password).toBe('late-key');
    await expect(page.locator('.cig-run[data-state="completed"]').last()).toBeVisible();
  } finally { release(); }
});

test('a scene too large for replay is generated once and offers review after failure', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings, providerHandler: route => route.fulfill({ status: 503, body: 'Unavailable' }) });
  await host.load();
  await page.evaluate(() => {
    const message = 'A'.repeat(102200);
    host.context.chat[0] = { mes: message, is_user: false, name: 'Character', send_date: '2026-01-01' };
    const node = document.querySelector('.mes_text'); node.textContent = message;
    const range = document.createRange(); range.setStart(node.firstChild, 0); range.setEnd(node.firstChild, 300);
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    document.querySelector('.extraMesButtons').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); selection.removeAllRanges();
  });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  const row = page.locator('.cig-run[data-state="failed"]').last();
  await expect(page.locator('.cig-run').getByRole('button', { name: 'Review current message', exact: true })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0);
  expect(host.providerCalls).toHaveLength(1);
});
