import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';
const png = imageResponse.responseContent.parts[0].inlineData.data;
const library = { schema:1, identities:{ old:{ looks:[{ id:'look', assetId:'asset:old' }] } }, assets:{ 'asset:old':{ source:{ galleryId:'legacy-image' } } }, operations:{ pending:{ sourceAssetId:'asset:old' } } };
const image = { id:'legacy-image', imageData:png, mimeType:'image/png', prompt:'Original scene', timestamp:1 };
test('Gallery clear archives legacy dependencies without uploads or historical appearance writes', async ({page,context}) => {
  const fixture = await installHost({page,context,initialSettings:{ gallery:[image], rp_library:library, extra_story_tools:{enabled:false} }});
  await fixture.load(); await page.locator('[data-cig-tab="images-cast"]').click();
  await expect(page.locator('.cig_gallery_item')).toHaveCount(1);
  await page.locator('#cig_clear_gallery').click();
  await page.locator('[data-gallery-clear=confirm]').click();
  await expect(page.locator('.cig_gallery_item')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('host-settings'))['context-image-generation']);
  expect(saved.gallery).toEqual([]); expect(saved.legacy_gallery_archive).toEqual([image]); expect(saved.rp_library).toEqual(library);
  expect(await page.evaluate(() => host.uploads.length)).toBe(0);
  expect(fixture.unexpected).toEqual([]); expect(fixture.errors).toEqual([]);
});
for (const wrapped of [false,true]) test(`an unconfirmed Gallery clear restores original history with ${wrapped ? 'object-wrapped' : 'direct'} host settings`, async ({page,context}) => {
  const fixture = await installHost({page,context,initialSettings:{ gallery:[image], rp_library:library }});
  if (wrapped) await page.route('**/api/settings/get', async route => route.fulfill({json:{settings:{extension_settings:await page.evaluate(() => JSON.parse(localStorage.getItem('host-settings') || '{}'))}}}));
  await fixture.load(); await page.locator('[data-cig-tab="images-cast"]').click();
  await page.evaluate(() => { host.failSettings=true; });
  await page.locator('#cig_clear_gallery').click();
  await page.locator('[data-gallery-clear=confirm]').click();
  await expect(page.locator('#cig_gallery_restore')).toBeVisible();
  await page.evaluate(() => { host.failSettings=false; });
  await page.locator('#cig_gallery_restore').click();
  await expect(page.locator('#cig_gallery_restore')).toBeHidden();
  await expect(page.locator('.cig_gallery_item')).toHaveCount(1);
  expect(await page.evaluate(() => host.settings['context-image-generation'].rp_library)).toEqual(library);
  expect(await page.evaluate(() => host.settings['context-image-generation'].legacy_gallery_archive)).toEqual([]);
  expect(fixture.unexpected).toEqual([]); expect(fixture.errors).toEqual([]);
});

test('removing a second unidentified legacy image preserves the first visible image', async ({page,context}) => {
  const first={imageData:png,mimeType:'image/png',prompt:'First'}, second={imageData:png,mimeType:'image/png',prompt:'Second'};
  const fixture=await installHost({page,context,initialSettings:{gallery:[first,second]}}); await fixture.load();
  await page.locator('[data-cig-tab="images-cast"]').click(); await page.locator('.cig_gallery_item').nth(1).hover(); await page.locator('.cig_gallery_delete').nth(1).click();
  await expect(page.locator('.cig_gallery_item')).toHaveCount(1);
  expect(await page.evaluate(() => host.settings['context-image-generation'].gallery)).toEqual([first]);
  expect(fixture.errors).toEqual([]); expect(fixture.unexpected).toEqual([]);
});
