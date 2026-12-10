import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const { chromium, expect } = require('@playwright/test');
const { installHost, imageResponse } = await import(pathToFileURL(path.join(root,'test/browser/host-fixture.js')));
const browser = await chromium.launch({ headless: true });
const initialSettings = {provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'},use_avatars:false,use_previous_image:false};
async function makeHost(providerHandler) {
 const context = await browser.newContext({serviceWorkers:'block'});
 const page = await context.newPage();
 const host = await installHost({page,context,initialSettings,providerHandler});
 await host.load();
 await page.evaluate(()=>{host.context.chat[0].mes='Mock original message for new run';});
 return {context,page,host};
}
async function attachOld(page) {
 await page.evaluate(async()=>{
  host.context.chat[0].extra={media_index:0,media:[{url:'/fake/image.png',cig_owner:'context-image-generation',cig_artifact_id:'old-image',cig_generation_record:{schema:1,artifactId:'old-image',scene:'OLD_ATTACHMENT_SCENE'}}]};
  await host.emit('character_rendered',0);
 });
}
try {
 {
  const {context,page,host} = await makeHost();
  await attachOld(page);
  await page.evaluate(()=>{host.failUploads=true;});
  await page.locator('.cig_message_gen').click();
  const failed = page.locator('.mes .cig-run');
  await expect(failed).toHaveAttribute('data-state','failed');
  await expect(failed.getByRole('button',{name:'Save again'})).toBeVisible();
  await failed.getByRole('button',{name:'Details',exact:true}).click();
  await expect(page.locator('[data-details=scene]')).toBeVisible();
  console.log('Failed-run details', JSON.stringify({scene:await page.locator('[data-details=scene]').textContent(), providerCalls:host.providerCalls.length, errors:host.errors, unexpected:host.unexpected, details:await page.locator('[data-details=generation]').textContent()}));
  await context.close();
 }
 {
  let release;
  const {context,page,host} = await makeHost(async route=>{
   if (host.providerCalls.length===1) await new Promise(resolve=>{release=resolve;});
   await route.fulfill({json:imageResponse});
  });
  await page.locator('.cig_message_gen').click();
  await expect.poll(()=>Boolean(release)).toBeTruthy();
  await page.evaluate(async()=>{
   host.context.chat[0]={mes:'A different message reusing the same chat index',extra:{media_index:0,media:[{url:'/fake/image.png',cig_owner:'context-image-generation',cig_artifact_id:'other-image',cig_generation_record:{schema:1,artifactId:'other-image',scene:'UNRELATED_SCENE'}}]}};
   await host.emit('character_rendered',0);
  });
  release();
  const stale = page.locator('#cig_run_panel .cig-run');
  await expect(stale).toHaveAttribute('data-state','saved-to-gallery');
  await stale.getByRole('button',{name:'Details',exact:true}).click();
  console.log('Stale-run details', JSON.stringify({scene:await page.locator('[data-details=scene]').textContent(), providerCalls:host.providerCalls.length, errors:host.errors, unexpected:host.unexpected, details:await page.locator('[data-details=generation]').textContent()}));
  await context.close();
 }
} finally { await browser.close(); }
