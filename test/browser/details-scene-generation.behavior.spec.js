import {test,expect} from '@playwright/test';
import {installHost,imageResponse} from './host-fixture.js';
const png=imageResponse.responseContent.parts[0].inlineData.data;
const initial={provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'},use_avatars:false,use_previous_image:false};
const original={id:'original',chatId:'test-chat',imageData:png,mimeType:'image/png',prompt:'Old scene',sourceMetadata:{generationRecord:{schema:1,scene:'OLD_SCENE_SENTINEL',artifactId:'original'}}};
async function openEditor(page){
 await page.locator('[data-cig-tab=images-cast]').click();
 await page.locator('.cig_gallery_preview').first().click();
 await page.locator('[data-viewer=details]').click();
 await page.locator('[data-details=edit-scene]').click();
}
test('edited Gallery scene generates exactly once, replaces old text and preserves the original',async({page,context})=>{
 let release;
 const host=await installHost({page,context,initialSettings:{...initial,gallery:[original]},providerHandler:async route=>{await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse});}});
 await host.load();await openEditor(page);
 await expect(page.locator('[data-details=scene-draft]')).toHaveValue('OLD_SCENE_SENTINEL');
 await page.locator('[data-details=scene-draft]').fill('UPDATED_SCENE_SENTINEL: moonlit blue forest');
 expect(host.providerCalls).toHaveLength(0);
 await page.locator('[data-details=generate-scene]').evaluate(button=>{button.click();button.click();});
 await expect.poll(()=>host.providerCalls.length).toBe(1);
 const payload=JSON.stringify(host.providerCalls[0]);expect(payload).toContain('UPDATED_SCENE_SENTINEL');expect(payload).not.toContain('OLD_SCENE_SENTINEL');expect(payload).not.toContain('Requested change');
 await expect.poll(()=>Boolean(release)).toBe(true);release();
 await expect.poll(()=>page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBe(2);
 const saved=await page.evaluate(()=>host.settings['context-image-generation'].gallery);
 expect(saved.find(item=>item.id==='original')).toEqual(original);
 expect(saved.find(item=>item.id!=='original').sourceMetadata.generationRecord.scene).toBe('UPDATED_SCENE_SENTINEL: moonlit blue forest');
 expect(host.providerCalls).toHaveLength(1);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});
test('edited message scene creates a second attachment without changing the original record',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:initial});await host.load();
 await page.evaluate(async()=>{
  host.context.chat[0].mes='Current message context';
  host.context.chat[0].extra={media_index:0,media:[{url:'/fake/original.png',cig_owner:'context-image-generation',cig_artifact_id:'original',cig_generation_record:{schema:1,artifactId:'original',scene:'Original chat scene'}}]};
  await host.emit('character_rendered',0);
 });
 await page.locator('.mes .cig-run').getByRole('button',{name:'Details',exact:true}).click();
 await page.locator('[data-details=edit-scene]').click();await page.locator('[data-details=scene-draft]').fill('A red forest in winter');
 await page.locator('[data-details=generate-scene]').click();
 await expect.poll(()=>page.evaluate(()=>host.context.chat[0].extra.media.length)).toBe(2);
 await expect(page.locator('.mes .cig-run')).toContainText('Completed');
 const media=await page.evaluate(()=>host.context.chat[0].extra.media);
 expect(media[0].cig_generation_record.scene).toBe('Original chat scene');expect(media[1].cig_generation_record.scene).toBe('A red forest in winter');
 expect(host.providerCalls).toHaveLength(1);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});


for(const action of ['cancel','chat-switch'])test(`updated scene ${action} during custom route review prevents paid dispatch`,async({page,context})=>{
 const id='connection:123e4567-e89b-42d3-a456-426614174099',ref='custom:123e4567-e89b-42d3-a456-426614174099';
 const connection={schema:1,id,label:'Fixture',protocol:'openai-images',baseUrl:'https://custom-old.example',modelsPath:'/v1/models',generationPath:'/v1/images/generations',credentialRef:ref,enabled:true};
 const model={id:'chosen-image',providerId:id,connectionId:id,source:{kind:'manual'}};
 const host=await installHost({page,context,initialSettings:{provider:id,model:model.id,custom_connection_keys:{[ref]:'fixture-key'},custom_connections:{schema:1,connections:{[id]:connection},models:{[id]:[model]}},gallery:[original]}});
 await page.route('**/scripts/popup.js',route=>route.fulfill({contentType:'text/javascript',body:`export const POPUP_RESULT={AFFIRMATIVE:1};export const POPUP_TYPE={CONFIRM:1};export class Popup {async show(){window.confirmStarted=true;return await new Promise(resolve=>window.releaseConfirmation=()=>resolve(1));}}`}));
 await host.load();await openEditor(page);await page.locator('[data-details=scene-draft]').fill('A revised scene');await page.locator('[data-details=generate-scene]').click();
 await expect.poll(()=>page.evaluate(()=>Boolean(window.confirmStarted))).toBe(true);
 await expect(page.locator('[data-details=scene-progress]')).toHaveText('Starting image generation…');
 if(action==='cancel')await page.locator('[data-details=cancel-scene]').click();
 else await page.evaluate(async()=>{host.context.chatId='different-chat';await host.emit('chat_changed');});
 await page.evaluate(()=>window.releaseConfirmation());
 await expect(page.locator('[data-details=scene-editor]')).toBeHidden();await expect.poll(()=>page.locator('.cig-run').count()).toBe(0);
 expect(host.providerCalls).toHaveLength(0);expect(host.unexpected).toEqual([]);
});
