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
  const {context,page,host} = await makeHost();
  await page.locator('[data-cig-tab=preferences]').click();
  await page.locator('#cig_use_previous_image').check();
  await page.locator('.cig_message_gen').click();
  const row = page.locator('.mes .cig-run');
  await expect(row).toHaveAttribute('data-state','completed');
  await row.getByRole('button',{name:'Details',exact:true}).click();
  await page.locator('[data-details=edit-scene]').click();
  await page.locator('[data-details=scene-draft]').fill('A wooden sign painted &lt;EXIT&gt; beside a door.');
  await page.locator('[data-details=generate-scene]').click();
  await expect.poll(()=>host.providerCalls.length).toBe(2);
  await expect(row).toHaveAttribute('data-state','completed');
  const previous = await page.evaluate(()=>host.settings['context-image-generation'].use_previous_image);
  const imageRefs = payload => (JSON.stringify(payload).match(/data:image\/png;base64/g) || []).length;
  const refDescriptors = await page.evaluate(()=>host.context.chat[0].extra.media.map(m=>m.cig_generation_record.references.used));
  console.log('Submitted versus recorded scene', JSON.stringify({scene:await page.evaluate(()=>host.context.chat[0].extra.media[1].cig_generation_record.scene), request:JSON.stringify(host.providerCalls[1]).includes('painted beside a door'),errors:host.errors,unexpected:host.unexpected}));
  await context.close();
 }
} finally { await browser.close(); }
