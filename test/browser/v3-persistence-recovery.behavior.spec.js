import {test,expect} from '@playwright/test';
import {installHost,imageResponse} from './host-fixture.js';
const initial={provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'},use_avatars:false};
async function prepare(page,host){await host.load();await page.evaluate(()=>{host.context.chat[0].mes='A quiet forest with a silver river';});}
test('reload warns about retained bytes; dismissing preserves download and Save again',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:initial});await prepare(page,host);await page.evaluate(()=>{host.failUploads=true;});await page.locator('.cig_message_gen').click();
 const row=page.locator('#cig_pending_images .cig-pending-row');await expect(row.locator('.cig_recovery_save')).toBeEnabled();const id=await row.getAttribute('data-artifact-id');
 const dialogEvent=page.waitForEvent('dialog');const reload=page.reload({timeout:2000}).catch(error=>error.message);const warning=await dialogEvent;expect(warning.type()).toBe('beforeunload');await warning.dismiss();await reload;
 await expect(row).toHaveAttribute('data-artifact-id',id);const downloadEvent=page.waitForEvent('download');await row.locator('.cig_recovery_download').click();expect((await downloadEvent).suggestedFilename()).toBe('generated-image.png');
 await page.evaluate(()=>{host.failUploads=false;});await row.locator('.cig_recovery_save').click();await expect(row).toHaveCount(0);expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);
});
for(const settlement of ['success','failure','failure-with-gallery-unavailable'])test(`15-second host-save uncertainty followed by late ${settlement} preserves one paid result`,async({page,context})=>{
 await page.clock.install();const host=await installHost({page,context,initialSettings:initial});await prepare(page,host);
 await page.evaluate(()=>{host.persistChat=async()=>{const id=host.context.chatId,record=[{chat_metadata:structuredClone(host.metadata)},...structuredClone(host.context.chat)];host.chatSaves++;await new Promise((resolve,reject)=>{host.finishHeldSave={resolve,reject};});host.savedChats[id]=record;host.savedMetadata=record[0].chat_metadata;};});
 await page.locator('.cig_message_gen').click();await expect.poll(()=>page.evaluate(()=>Boolean(host.finishHeldSave))).toBe(true);await page.clock.fastForward(16001);
 const row=page.locator('#cig_pending_images .cig-pending-row');await expect(row).toHaveCount(1);await expect(row.locator('.cig_recovery_save')).toBeDisabled();await expect(row.locator('.cig_recovery_download')).toBeEnabled();await expect(page.locator('.cig-run')).toHaveAttribute('data-state','save-indeterminate');
 expect(host.providerCalls).toHaveLength(1);const id=await row.getAttribute('data-artifact-id');
 if(settlement==='success'){
  await page.evaluate(()=>host.finishHeldSave.resolve());await expect(row).toHaveCount(0);await expect(page.locator('.cig-run')).toHaveAttribute('data-state','completed');expect(await page.evaluate(id=>host.savedChats['test-chat'][1].extra.media.some(item=>item.cig_artifact_id===id),id)).toBe(true);
 }else if(settlement==='failure'){
  await page.evaluate(()=>host.finishHeldSave.reject(new Error('Late save fixture failure')));await expect(row).toHaveCount(0);expect(await page.evaluate(id=>host.settings['context-image-generation'].gallery.filter(item=>item.id===id).length,id)).toBe(1);
 }else{
  await page.evaluate(()=>{host.failSettings=true;host.finishHeldSave.reject(new Error('Late save fixture failure'));});await expect(row.locator('.cig_recovery_save')).toBeEnabled();await expect(row.locator('.cig_recovery_download')).toBeEnabled();await expect(page.locator('.cig-run').getByRole('button',{name:'Retry',exact:true})).toBeHidden();
  await page.evaluate(()=>{host.failSettings=false;});await row.locator('.cig_recovery_save').click();await expect(row).toHaveCount(0);expect(await page.evaluate(id=>host.settings['context-image-generation'].gallery.filter(item=>item.id===id).length,id)).toBe(1);
 }
 expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);
});
test('Gallery clear rechecks retained bytes that arrive after its confirmation opens',async({page,context})=>{
 let release;const original={id:'original',prompt:'Original',imageData:imageResponse.responseContent.parts[0].inlineData.data,mimeType:'image/png'};
 const host=await installHost({page,context,initialSettings:{...initial,gallery:[original]},providerHandler:async route=>{await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse});}});
 await prepare(page,host);await page.locator('.cig_message_gen').click();await expect.poll(()=>host.providerCalls.length).toBe(1);await page.locator('[data-cig-tab=images-cast]').click();await page.locator('#cig_clear_gallery').click();await expect(page.locator('dialog.cig-gallery-clear-confirmation')).toBeVisible();
 await page.evaluate(()=>{host.failUploads=true;});await expect.poll(()=>Boolean(release)).toBe(true);release();await expect(page.locator('.cig_recovery_save')).toBeEnabled();const saves=await page.evaluate(()=>host.settingsSaves);
 await page.locator('[data-gallery-clear=confirm]').click();await expect(page.locator('#cig_gallery_status')).toContainText('Save or discard');expect(await page.evaluate(()=>host.settingsSaves)).toBe(saves);expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery)).toEqual([original]);expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);
});
