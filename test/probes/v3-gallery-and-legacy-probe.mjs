import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const { chromium, expect } = require('@playwright/test');
const { installHost, imageResponse } = await import(pathToFileURL(path.join(root,'test/browser/host-fixture.js')));
const browser = await chromium.launch({ headless: true });
const png = imageResponse.responseContent.parts[0].inlineData.data;
const initialSettings = {provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'},use_avatars:false,use_previous_image:false,gallery:[{id:'older',chatId:'test-chat',imageData:png,mimeType:'image/png',prompt:'Previous image'}]};
async function makeHost(providerHandler) {
 const context = await browser.newContext({serviceWorkers:'block'});
 const page = await context.newPage();
 const host = await installHost({page,context,initialSettings,providerHandler});
 await host.load();
 await page.evaluate(()=>{host.context.chat[0].mes='Mock original message for new run';});
 return {context,page,host};
}
try {
 {
  let release;
  const {context,page,host} = await makeHost(async route=>{
   await new Promise(resolve=>{release=resolve;});
   await route.fulfill({json:imageResponse});
  });
  await page.evaluate(()=>{host.failUploads=true;});
  await page.locator('.cig_message_gen').click();
  await expect.poll(()=>Boolean(release)).toBeTruthy();
  await page.locator('[data-cig-tab=images-cast]').click();
  await page.locator('#cig_clear_gallery').click();
  const dialog = page.locator('dialog.cig-gallery-clear-confirmation');
  await expect(dialog).toBeVisible();
  const firstWrites = await page.evaluate(()=>host.settingsSaves);
  release();
  await expect(page.locator('.cig-run')).toHaveAttribute('data-state','failed');
  await dialog.getByRole('button',{name:'Clear Gallery',exact:true}).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('#cig_gallery_status')).toContainText('Save or discard');
  await expect(page.locator('.cig_gallery_item')).toHaveCount(1);
  await page.locator('#cig_clear_gallery').click();
  await expect(dialog).not.toBeVisible();
  const blockedWrites = await page.evaluate(()=>host.settingsSaves);
  if (blockedWrites!==firstWrites) throw new Error('Blocked clear wrote settings');
  page.once('dialog', prompt => prompt.accept());
  await page.locator('.cig_recovery_discard').click();
  await expect(page.locator('.cig_recovery_discard')).toHaveCount(0);
  await page.locator('#cig_clear_gallery').click();
  await dialog.getByRole('button',{name:'Clear Gallery',exact:true}).click();
  await expect(page.locator('#cig_gallery_status')).toContainText('Gallery history cleared');
  await expect(page.locator('.cig_gallery_item')).toHaveCount(0);
  console.log('Gallery guard',JSON.stringify({firstWrites,blockedWrites,providerCalls:host.providerCalls.length,errors:host.errors,unexpected:host.unexpected}));
  await context.close();
 }
 {
  const {context,page,host} = await makeHost();
  await page.evaluate(async()=>{
   host.context.chat[0].extra={media_index:0,media:[{url:'/user/images/context-image-generation/old1.png',title:'Older image 1'},{url:'/user/images/context-image-generation/old2.png',title:'Older image 2'}]};
   await host.emit('character_rendered',0);
  });
  const row = page.locator('.mes .cig-run');
  for(const index of [0,1]){
   await page.evaluate(async mediaIndex=>{host.context.chat[0].extra.media_index=mediaIndex;await host.emit('character_rendered',0);},index);
   await expect(row).toHaveCount(1);
   await row.getByRole('button',{name:'Details',exact:true}).click();
   await expect(page.locator('[data-details=scene]')).toHaveText('Scene unavailable for this older image.');
   await expect(page.locator('[data-details=edit-scene]')).toBeHidden();
   await page.locator('[data-details=close]').click();
  }
  console.log('Recordless legacy attachments',JSON.stringify({providerCalls:host.providerCalls.length,errors:host.errors,unexpected:host.unexpected}));
  await context.close();
 }
} finally { await browser.close(); }
