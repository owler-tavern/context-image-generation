import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';
const png = imageResponse.responseContent.parts[0].inlineData.data;
const ui = page => page.locator('dialog.cig-image-viewer').last();
const button = (page, name) => ui(page).locator(`[data-viewer="${name}"]`);
async function direct(page, context, mode) {
  const host = await installHost({ page, context }); await host.load();
  await page.evaluate(async ({ png, mode }) => {
    const { createImageViewer } = await import('/scripts/extensions/third-party/context-image-generation/lib/ui/image-viewer.js');
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    window.viewerUrls = new Set(); window.viewerSignals = [];
    URL.createObjectURL = blob => { const url = create(blob); viewerUrls.add(url); return url; };
    URL.revokeObjectURL = url => { viewerUrls.delete(url); revoke(url); };
    window.directViewer = createImageViewer({ read: (item, { signal }) => {
      viewerSignals.push(signal);
      if (mode === 'stale' && item.source === 'slow') return new Promise(resolve => { window.finishSlow = () => resolve({ imageData: png, mimeType: 'image/png' }); });
      if (mode === 'corrupt') return Promise.resolve({ imageData: btoa('not an image'), mimeType: 'image/png' });
      return Promise.resolve({ imageData: png, mimeType: 'image/png' });
    }, download: mode === 'download' ? () => new Promise((_, reject) => { window.failDownload = () => reject(new Error('private raw body')); }) : undefined });
    directViewer.open({ items: [{ source: 'slow', prompt: 'First' }, { source: 'fast', prompt: 'Second' }] });
  }, { png, mode });
  return host;
}
function clean(host) { expect(host.providerCalls).toEqual([]); expect(host.errors).toEqual([]); expect(host.unexpected).toEqual([]); }

test('viewer fences non-cooperating late reads and revokes URLs on navigation, close and immediate reopen', async ({page, context}) => {
  const host = await direct(page, context, 'stale');
  await button(page, 'next').click(); await expect(button(page, 'download')).toBeEnabled();
  await page.evaluate(() => finishSlow());
  expect(await page.evaluate(() => ({ count: viewerUrls.size, aborted: viewerSignals[0].aborted }))).toEqual({ count: 1, aborted: true });
  await expect(button(page, 'prompt')).toContainText('Second');
  await page.evaluate(() => { directViewer.close(); directViewer.open({ items: [{source: 'new', prompt: 'Reopened'}] }); });
  await expect(button(page, 'download')).toBeEnabled();
  await expect(ui(page)).toBeVisible();
  await page.evaluate(() => directViewer.dispose());
  expect(await page.evaluate(() => viewerUrls.size)).toBe(0); clean(host);
});

test('download failure is visible for its current image and cannot overwrite a newer selection', async ({page, context}) => {
  const host = await direct(page, context, 'download');
  await expect(button(page, 'download')).toBeEnabled(); await button(page, 'download').click();
  await page.evaluate(() => failDownload());
  await expect(button(page, 'status')).toHaveText('Could not download this image.');
  await button(page, 'download').click(); await button(page, 'next').click();
  await expect(button(page, 'download')).toBeEnabled(); await page.evaluate(() => failDownload());
  await expect(button(page, 'status')).toBeEmpty(); await expect(button(page, 'prompt')).toContainText('Second');
  await page.evaluate(() => directViewer.dispose()); clean(host);
});

test('browser decode failure shows a fixed error and offers no broken download', async ({page, context}) => {
  const host = await direct(page, context, 'corrupt');
  await expect(button(page, 'status')).toHaveText('Could not load this image.');
  await expect(button(page, 'download')).toBeDisabled();
  expect(await page.evaluate(() => viewerUrls.size)).toBe(0);
  await page.evaluate(() => directViewer.dispose()); clean(host);
});

test('external native close releases media and restores the host Escape handler', async ({page, context}) => {
  const host = await direct(page, context, 'normal');
  await expect(button(page, 'download')).toBeEnabled();
  await page.evaluate(() => {
    document.addEventListener('keydown', event => { if (event.key === 'Escape') window.outerEscapes = (window.outerEscapes || 0) + 1; }, true);
    document.querySelector('dialog.cig-image-viewer:last-of-type').close();
  });
  await expect.poll(() => page.evaluate(() => viewerUrls.size)).toBe(0);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => outerEscapes)).toBe(1);
  await page.evaluate(() => directViewer.dispose()); clean(host);
});

test('native modal keeps keyboard focus inside the viewer', async ({page, context}) => {
  const host = await direct(page, context, 'normal');
  await expect(button(page, 'download')).toBeEnabled();
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Tab');
    expect(await ui(page).evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
  }
  await page.evaluate(() => directViewer.dispose()); clean(host);
});

test('clicking an owned chat image restores its View button and chat scroll', async ({page, context}) => {
  const host = await installHost({page, context});
  await page.route('**/user/images/chat.png', route => route.fulfill({contentType:'image/png',body:Buffer.from(png,'base64')}));
  await host.load();
  await page.evaluate(async () => {
    const chat=document.createElement('div'); chat.id='chat'; chat.style.cssText='height:250px;overflow:auto';
    document.body.append(chat); const message=document.querySelector('.mes'); chat.append(message);
    message.style.cssText='height:700px;padding-top:100px';
    message.insertAdjacentHTML('beforeend','<div class="mes_img_container"><img class="mes_img" style="width:60px;height:60px" src="/user/images/chat.png"></div>');
    host.context.chat[0].extra={media_index:0,media:[{url:'/user/images/chat.png',cig_owner:'context-image-generation'}]};
    await host.emit('character_rendered',0); chat.scrollTop=60;
  });
  await page.locator('.mes_img').click();
  await expect(page.locator('dialog.cig-image-viewer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cig_view_image')).toBeFocused();
  expect(await page.locator('#chat').evaluate(chat => chat.scrollTop)).toBe(60); clean(host);
});
