import {test,expect} from '@playwright/test';
import {installHost,imageResponse} from './host-fixture.js';
const key='fictional-paid-safety-key';
const settings={provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:key},use_avatars:false,use_previous_image:false};
const png=imageResponse.responseContent.parts[0].inlineData.data;
const seed=(scene='An original forest')=>({id:'safety-original',chatId:'test-chat',imageData:png,mimeType:'image/png',prompt:'Original',sourceMetadata:{generationRecord:{schema:1,artifactId:'safety-original',scene}}});
async function prepare(page,host){await host.load();await page.evaluate(()=>{host.context.chat[0].mes='A quiet forest with a silver river';});}
async function openDetailsEditor(page){await page.locator('[data-cig-tab=images-cast]').click();await page.locator('.cig_gallery_preview').first().click();await page.locator('[data-viewer=details]').click();await page.locator('[data-details=edit-scene]').click();}
async function rerender(page){await page.evaluate(async()=>{for(let i=0;i<4;i++)await host.emit('character_rendered',0);});}
for(const entry of ['wand','scene','adjust'])test(`${entry} requires explicit generation and host rerenders cannot dispatch again`,async({page,context})=>{
 let release;const host=await installHost({page,context,initialSettings:{...settings,gallery:[seed()]},providerHandler:async route=>{await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse});}});
 await prepare(page,host);
 if(entry==='scene'){await openDetailsEditor(page);await page.locator('[data-details=scene-draft]').fill('Updated quiet forest');}
 if(entry==='adjust'){await page.locator('[data-cig-tab=images-cast]').click();await page.locator('.cig_gallery_preview').first().click();await page.locator('[data-viewer=adjust]').click();await page.locator('[data-correction=change]').fill('Make the forest brighter');}
 await rerender(page);expect(host.providerCalls).toHaveLength(0);
 if(entry==='wand')await page.locator('.cig_message_gen').click();
 else await page.locator(entry==='scene'?'[data-details=generate-scene]':'[data-correction=submit]').evaluate(button=>{button.click();button.click();});
 await expect.poll(()=>host.providerCalls.length).toBe(1);await rerender(page);expect(host.providerCalls).toHaveLength(1);
 await expect.poll(()=>Boolean(release)).toBe(true);release();if(entry==='wand'){await expect(page.locator('.cig-run[data-state=completed]')).toHaveCount(1);}else{await expect.poll(()=>page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBe(2);await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');}
 expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);expect(host.errors).toEqual([]);
});
test('Retry requires a click and rerendering cannot replay either request',async({page,context})=>{
 let release;const host=await installHost({page,context,initialSettings:settings,providerHandler:async(route,calls)=>{if(calls.length===1)return route.fulfill({status:503,body:'Unavailable'});await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse});}});
 await prepare(page,host);await page.locator('.cig_message_gen').click();const retry=page.locator('.cig-run').getByRole('button',{name:'Retry',exact:true});await expect(retry).toBeVisible();await rerender(page);expect(host.providerCalls).toHaveLength(1);
 await retry.evaluate(button=>{button.click();button.click();});await expect.poll(()=>host.providerCalls.length).toBe(2);await rerender(page);expect(host.providerCalls).toHaveLength(2);await expect.poll(()=>Boolean(release)).toBe(true);release();await expect(page.locator('.cig-run[data-state=completed]')).toHaveCount(1);expect(host.providerCalls).toHaveLength(2);expect(host.unexpected).toEqual([]);
});
test('reopening the same image while an identical scene request is active coalesces dispatch',async({page,context})=>{
 let release;const host=await installHost({page,context,initialSettings:{...settings,gallery:[seed()]},providerHandler:async route=>{await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse});}});
 await prepare(page,host);await openDetailsEditor(page);await page.locator('[data-details=scene-draft]').fill('Exactly the same new scene');await page.locator('[data-details=generate-scene]').click();await expect.poll(()=>host.providerCalls.length).toBe(1);
 await openDetailsEditor(page);await page.locator('[data-details=scene-draft]').fill('Exactly the same new scene');await page.locator('[data-details=generate-scene]').click();await rerender(page);expect(host.providerCalls).toHaveLength(1);
 await expect.poll(()=>Boolean(release)).toBe(true);release();await expect.poll(()=>page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBe(2);await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);expect(host.errors).toEqual([]);
});
test('failed Edit scene never exposes Retry and directs the user back to Details',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[seed()]},providerHandler:route=>route.fulfill({status:503,body:'Unavailable'})});await prepare(page,host);await openDetailsEditor(page);await page.locator('[data-details=scene-draft]').fill('A revised scene');await page.locator('[data-details=generate-scene]').click();
 const row=page.locator('.cig-run');await expect(row).toHaveAttribute('data-state','failed');await expect(row.getByRole('button',{name:'Retry',exact:true})).toBeHidden();await expect(row).toContainText('Reopen Details');expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);
});
test('redacted scene placeholders are sent literally and never resolved into credentials',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[seed(`A sign says ${key} beneath the moon`)]}});await prepare(page,host);await openDetailsEditor(page);const draft=await page.locator('[data-details=scene-draft]').inputValue();expect(draft).not.toContain(key);expect(draft).toMatch(/redact/i);
 await page.locator('[data-details=generate-scene]').click();await expect.poll(()=>host.providerCalls.length).toBe(1);const scenePayload=JSON.stringify(host.providerCalls[0].messages);expect(scenePayload).toContain(draft);expect(scenePayload).not.toContain(key);expect(host.providerCalls[0].proxy_password).toBe(key);await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');expect(host.unexpected).toEqual([]);
});
for(const action of ['close','chat-switch','reload'])test(`busy Enter and double submit followed by ${action} cannot spend during admission`,async({page,context})=>{
 const id='connection:123e4567-e89b-42d3-a456-426614174099',ref='custom:123e4567-e89b-42d3-a456-426614174099';
 const connection={schema:1,id,label:'Fixture',protocol:'openai-images',baseUrl:'https://custom-old.example',modelsPath:'/v1/models',generationPath:'/v1/images/generations',credentialRef:ref,enabled:true};
 const host=await installHost({page,context,initialSettings:{provider:id,model:'chosen-image',custom_connection_keys:{[ref]:key},custom_connections:{schema:1,connections:{[id]:connection},models:{[id]:[{id:'chosen-image',providerId:id,connectionId:id,source:{kind:'manual'}}]}},gallery:[seed()]}});
 await page.route('**/scripts/popup.js',route=>route.fulfill({contentType:'text/javascript',body:`export const POPUP_RESULT={AFFIRMATIVE:1};export const POPUP_TYPE={CONFIRM:1};export class Popup {async show(){window.confirmStarted=true;return await new Promise(resolve=>window.releaseConfirmation=()=>resolve(1));}}`}));
 await prepare(page,host);await openDetailsEditor(page);await page.locator('[data-details=scene-draft]').fill('A pending admission');await page.locator('[data-details=generate-scene]').evaluate(button=>{button.click();button.click();});await expect.poll(()=>page.evaluate(()=>Boolean(window.confirmStarted))).toBe(true);
 await page.keyboard.press('Enter');await page.locator('[data-details=scene-editor]').evaluate(form=>form.requestSubmit());expect(host.providerCalls).toHaveLength(0);
 if(action==='reload'){await page.reload();await expect(page.locator('#cig_settings')).toBeVisible();}
 else {if(action==='close')await page.locator('[data-details=close]').click();else await page.evaluate(async()=>{host.context.chatId='another-chat';await host.emit('chat_changed');});await page.evaluate(()=>window.releaseConfirmation());}
 await expect(page.locator('dialog.cig-request-details')).not.toBeVisible();expect(host.providerCalls).toHaveLength(0);expect(host.unexpected).toEqual([]);
});


test('reload after explicit dispatch cannot automatically replay an in-flight edited scene',async({page,context})=>{
 let release,settled=false;const host=await installHost({page,context,initialSettings:{...settings,gallery:[seed()]},providerHandler:async route=>{await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse}).catch(()=>{});settled=true;}});
 await prepare(page,host);await openDetailsEditor(page);await page.locator('[data-details=scene-draft]').fill('One explicit scene request');await page.locator('[data-details=generate-scene]').click();await expect.poll(()=>host.providerCalls.length).toBe(1);
 page.on('dialog',dialog=>dialog.accept());await page.reload();await expect(page.locator('#cig_settings')).toBeVisible();expect(host.providerCalls).toHaveLength(1);
 await expect.poll(()=>Boolean(release)).toBe(true);release();await expect.poll(()=>settled).toBe(true);expect(host.providerCalls).toHaveLength(1);expect(await page.evaluate(()=>host.uploads)).toEqual([]);expect(host.unexpected).toEqual([]);
});
