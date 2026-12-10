import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const { chromium, expect } = require('@playwright/test');
const { installHost, imageResponse } = await import(pathToFileURL(path.join(root,'test/browser/host-fixture.js')));
const browser = await chromium.launch({ headless: true });
const png = imageResponse.responseContent.parts[0].inlineData.data;
const initialSettings = {provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'},use_avatars:false,use_previous_image:true,gallery:[{id:'previous',chatId:'test-chat',imageData:png,mimeType:'image/png',prompt:'Previous image'}]};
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
   if (host.providerCalls.length===2) await new Promise(resolve=>{release=resolve;});
   await route.fulfill({json:imageResponse});
  });
  await page.evaluate(async()=>await host.commands.find(cmd=>cmd.name==='proimagine').callback({},'First request'));
  const rows = page.locator('#cig_run_panel .cig-run');
  await expect(rows.first()).toHaveAttribute('data-state','saved-to-gallery');
  await page.evaluate(()=>{void host.commands.find(cmd=>cmd.name==='proimagine').callback({},'Second request');});
  await expect.poll(()=>Boolean(release)).toBeTruthy();
  await expect(rows).toHaveCount(2);
  const cancel = rows.last().getByRole('button',{name:'Cancel',exact:true});
  await cancel.focus();
  await expect(cancel).toBeFocused();
  await expect.poll(()=>page.evaluate(()=>document.activeElement.tagName)).toBe('BODY');
  console.log('Ongoing cancel keyboard focus', JSON.stringify({focusedAfterTimer:await page.evaluate(()=>document.activeElement.tagName), providerCalls:host.providerCalls.length, errors:host.errors, unexpected:host.unexpected}));
  release();
  await expect(rows.last()).toHaveAttribute('data-state','saved-to-gallery');
  await context.close();
 }
 {
  const {context,page,host} = await makeHost();
  await page.locator('[data-cig-tab=preferences]').click();
  await page.locator('#cig_use_previous_image').check();
  await page.locator('.cig_message_gen').click();
  const row = page.locator('.mes .cig-run');
  await expect(row).toHaveAttribute('data-state','completed');
  await row.getByRole('button',{name:'Details',exact:true}).click();
  await page.locator('[data-details=edit-scene]').click();
  await page.locator('[data-details=scene-draft]').fill('A revised forest at twilight');
  await page.locator('[data-details=generate-scene]').click();
  await expect.poll(()=>host.providerCalls.length).toBe(2);
  await expect(row).toHaveAttribute('data-state','completed');
  const previous = await page.evaluate(()=>host.settings['context-image-generation'].use_previous_image);
  const imageRefs = payload => (JSON.stringify(payload).match(/data:image\/png;base64/g) || []).length;
  const refDescriptors = await page.evaluate(()=>host.context.chat[0].extra.media.map(m=>m.cig_generation_record.references.used));
  console.log('Previous image contrast', JSON.stringify({previous,imageRefCounts:host.providerCalls.map(imageRefs),refDescriptors,errors:host.errors,unexpected:host.unexpected}));
  await context.close();
 }
} finally { await browser.close(); }
