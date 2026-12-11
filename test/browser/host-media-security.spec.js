import { JPEG_BASE64 } from '../fixtures/raster-images.mjs';
import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const png = imageResponse.responseContent.parts[0].inlineData.data;
const jpeg = JPEG_BASE64;
const settings = extra => ({ extra_story_tools: { schema:1, enabled:true, gallery:true }, ...extra });
const item = (id, value) => ({ id, prompt:id, timestamp:Date.now(), chatId:'test-chat', ...value });
async function gallery(page) { await page.locator('#cig_settings_tab_images_cast').click(); }
async function message(page) { await page.evaluate(() => { host.context.chat[0] = { mes:'A quiet forest', is_user:false, name:'Character' }; }); }

test('gallery displays only validated image blobs and never fetches unsafe stored URLs', async ({ page, context }) => {
  const galleryItems = [item('file', { url:'/user/images/fixtures/test.png' }), item('inline png', { imageData:png }), item('inline jpeg', { imageData:jpeg }), item('api', { url:'/api/private.png' }), item('external', { url:'https://evil.test/a.png' }), item('svg', { url:'data:image/svg+xml;base64,PHN2Zy8+' })];
  const host = await installHost({ page, context, initialSettings:settings({ gallery:galleryItems }) });
  const attempted = [];
  await page.route('**/api/private.png', route => { attempted.push(route.request().url()); return route.abort(); });
  await page.route('https://evil.test/**', route => { attempted.push(route.request().url()); return route.abort(); });
  await page.route('**/user/images/fixtures/test.png', route => route.fulfill({ body:Buffer.from(png, 'base64'), contentType:'image/png' }));
  await host.load(); await gallery(page);
  const images = page.locator('#cig_gallery_container img');
  await expect(images).toHaveCount(6);
  await expect(images.nth(0)).toHaveAttribute('loading', 'lazy');
  await expect(images.nth(0)).toHaveAttribute('decoding', 'async');
  for (let i = 0; i < 3; i++) {
    await images.nth(i).scrollIntoViewIfNeeded();
    await expect.poll(async () => (await images.nth(i).getAttribute('src')) || '').toMatch(/^blob:/);
  }
  expect(await images.nth(3).getAttribute('src')).toBeNull();
  expect(await images.nth(4).getAttribute('src')).toBeNull();
  expect(await images.nth(5).getAttribute('src')).toBeNull();
  expect(await images.nth(2).evaluate(async img => (await fetch(img.src)).headers.get('content-type'))).toBe('image/jpeg');
  expect(attempted).toEqual([]); expect(host.unexpected).toEqual([]);
});

test('redirected gallery image is not followed', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings:settings({ gallery:[item('redirect', { url:'/user/images/fixtures/test.png' })] }) });
  let destination = 0, requested = 0;
  await page.route('**/api/private.png', route => { destination++; return route.abort(); });
  await page.route('**/user/images/fixtures/test.png', route => { requested++; return route.fulfill({ status:302, headers:{ location:'/api/private.png' } }); });
  await host.load(); await gallery(page);
  await expect(page.locator('#cig_gallery_container img')).toHaveCount(1);
  await page.locator('#cig_gallery_container img').scrollIntoViewIfNeeded();
  await expect.poll(() => requested).toBe(1);
  expect(destination).toBe(0);
  expect(await page.locator('#cig_gallery_container img').getAttribute('src')).toBeNull();
  expect(host.unexpected).toEqual([]);
});

test('cancelling a pending character avatar read prevents provider dispatch', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings:settings({ use_avatars:true }) });
  let started; const requested = new Promise(resolve => { started = resolve; });
  let release; const held = new Promise(resolve => { release = resolve; });
  let complete; const completed = new Promise(resolve => { complete = resolve; });
  await page.route('**/characters/fixture.png', async route => { started(); await held; try { await route.fulfill({ body:Buffer.from(png, 'base64'), contentType:'image/png' }); } catch {} finally { complete(); } });
  try {
    await host.load(); await message(page); await page.locator('.cig_message_gen').click();
    await requested;
    await page.locator('#cig_advanced_setup > summary').click();
    await page.locator('#cig_cancel_generation').click();
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    release(); await completed;
    expect(host.providerCalls).toHaveLength(0); expect(host.unexpected).toEqual([]);
  } finally { release(); }
});

test('previous image reference preserves validated JPEG MIME', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings:settings({ use_previous_image:true, previous_image_opt_in_version:1, gallery:[item('previous', { chatKey:JSON.stringify(['test-chat',null,'fixture.png']), imageData:jpeg, mimeType:'image/png' })] }) });
  await host.load(); await message(page); await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(JSON.stringify(host.providerCalls[0])).toContain('data:image/jpeg;base64,');
  expect(host.unexpected).toEqual([]);
});

test('captured unsafe avatar path is rejected before fetching', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings:settings({ use_avatars:true }) });
  let attempted = 0;
  await page.route('**/characters/**', route => { attempted++; return route.abort(); });
  await host.load(); await message(page);
  await page.evaluate(() => { host.context.characters[0].avatar = '../api/private.png'; });
  await page.locator('.cig_message_gen').click();
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(attempted).toBe(0); expect(host.unexpected).toEqual([]);
});
