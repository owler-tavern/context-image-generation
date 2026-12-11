import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const png = imageResponse.responseContent.parts[0].inlineData.data;
const settings = { provider:'linkapi', model:'gemini-2.5-flash-image', linkapi_key:'first-key', provider_keys:{linkapi:'first-key'}, use_previous_image:false };
const galleryItem = (extra = {}) => ({ id:'original', chatId:'test-chat', prompt:'Original prompt', timestamp:1, imageData:png, mimeType:'image/png', sourceMetadata:{generationRecord:{schema:1,scene:'Original scene'}}, ...extra });
const viewer = page => page.locator('dialog.cig-image-viewer');
const dialog = page => page.locator('dialog.cig-correction-dialog');
const field = (page, name) => dialog(page).locator(`[data-correction="${name}"]`);
async function setup(page, context, { item = galleryItem(), initialSettings = {}, providerHandler } = {}) {
  await page.route('**/user/images/result.png', route => route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'}));
  const host = await installHost({page, context, initialSettings:{...settings,...initialSettings,gallery:[item]}, providerHandler});
  await host.load();
  await page.evaluate(() => { host.uploadResult='/user/images/result.png'; host.context.chat[0] = {mes:'A quiet forest with a silver river',is_user:false,name:'Character',send_date:'2026-01-01'}; });
  await page.locator('[data-cig-tab="images-cast"]').click();
  await page.locator('.cig_gallery_preview').first().click();
  await expect(viewer(page)).toBeVisible();
  await viewer(page).locator('[data-viewer="adjust"]').click();
  await expect(dialog(page)).toBeVisible();
  return host;
}
async function submit(page, change = 'Make the sky brighter') { await field(page,'change').fill(change); await field(page,'submit').click(); }

test('cancel and empty submission never dispatch and source requires explicit consent', async ({page,context}) => {
  const host = await setup(page,context);
  await expect(field(page,'source')).not.toBeChecked();
  await field(page,'submit').click(); await expect(field(page,'error')).toContainText('Describe');
  expect(host.providerCalls).toHaveLength(0); await field(page,'cancel').click();
  await expect(dialog(page)).not.toBeVisible(); expect(host.providerCalls).toHaveLength(0);
});

test('duplicate submission makes one request with current credential and preserves Gallery original', async ({page,context}) => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const host = await setup(page,context,{providerHandler:async route => { await gate; await route.fulfill({json:imageResponse}); }});
  try {
    await page.evaluate(() => { const s=host.settings['context-image-generation']; s.provider_keys.linkapi='rotated-key'; s.linkapi_key='rotated-key'; });
    await field(page,'change').fill('Make the sky brighter');
    await field(page,'submit').evaluate(button => { button.click(); button.click(); });
    await expect.poll(() => host.providerCalls.length).toBe(1);
    expect(host.providerCalls[0].proxy_password).toBe('rotated-key');
    const payload=JSON.stringify(host.providerCalls[0]); expect(payload).toContain('Original scene'); expect(payload).toContain('Make the sky brighter');
    expect(payload).not.toContain('data:image/');
    release(); await expect(dialog(page)).not.toBeVisible();
    await expect.poll(() => page.evaluate(() => host.settings['context-image-generation'].gallery.length)).toBeGreaterThan(1);
    expect(await page.evaluate(() => host.settings['context-image-generation'].gallery.some(item => item.id === 'original'))).toBe(true);
    expect(host.providerCalls).toHaveLength(1); expect(host.unexpected).toEqual([]);
  } finally { release(); }
});

test('source consent sends original even when previous-image setting is off and does not leak into next wand', async ({page,context}) => {
  const host = await setup(page,context);
  await field(page,'source').check(); await submit(page);
  await expect.poll(() => host.providerCalls.length).toBe(1);
  const payload=JSON.stringify(host.providerCalls[0]); expect(payload).toContain(png);
  await expect(dialog(page)).not.toBeVisible();
  if (await viewer(page).isVisible()) await viewer(page).locator('[data-viewer="close"]').click();
  await page.locator('.cig_message_gen').click(); await expect.poll(() => host.providerCalls.length).toBe(2);
  expect(JSON.stringify(host.providerCalls[1])).not.toContain(png);
  expect(host.unexpected).toEqual([]);
});

test('source reference precedes avatar references', async ({page,context}) => {
  const avatar=Buffer.from('/9j/2Q==','base64').toString('base64');
  await page.route('**/characters/fixture.png', route => route.fulfill({body:Buffer.from(avatar,'base64'),contentType:'image/jpeg'}));
  await page.route('**/user/images/verified-source.png', route => route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'}));
  const host=await setup(page,context,{item:galleryItem({imageData:undefined,url:'/user/images/verified-source.png'}),initialSettings:{use_avatars:true}});
  await page.evaluate(() => {host.context.chat[0].extra={media:[{url:'/user/images/verified-source.png',cig_owner:'context-image-generation'}]};});
  await field(page,'cancel').click(); await viewer(page).locator('[data-viewer=close]').click();
  await page.locator('.cig_gallery_preview').first().click(); await viewer(page).locator('[data-viewer=adjust]').click();
  await field(page,'source').check(); await submit(page); await expect.poll(() => host.providerCalls.length).toBe(1);
  const payload=JSON.stringify(host.providerCalls[0]); expect(payload).toContain(png); expect(payload).toContain(avatar); expect(payload.indexOf(png)).toBeLessThan(payload.indexOf(avatar));
});

test('legacy image without scene requires explicit source or safe fallback', async ({page,context}) => {
  const host=await setup(page,context,{item:galleryItem({sourceMetadata:undefined,prompt:''})});
  await field(page,'change').fill('Brighter'); await field(page,'submit').click();
  await expect(field(page,'error')).toContainText('reference'); expect(host.providerCalls).toHaveLength(0);
  await field(page,'source').check(); await field(page,'submit').click(); await expect.poll(() => host.providerCalls.length).toBe(1);
  expect(JSON.stringify(host.providerCalls[0])).toContain(png);
  // Dispatch is not the end of the run: wait for the Gallery readback receipt
  // before the page fixture is torn down.
  await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');
});

test('deleted source file prevents an image-backed correction before provider dispatch', async ({page,context}) => {
  let available=true;
  await page.route('**/user/images/source.png', route => available ? route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png',headers:{'cache-control':'no-store'}}) : route.fulfill({status:404,body:'missing'}));
  const host=await setup(page,context,{item:galleryItem({imageData:undefined,url:'/user/images/source.png'})});
  available=false;
  await field(page,'source').check(); await submit(page);
  await expect(page.locator('.cig-run[data-state=failed]')).toBeVisible(); expect(host.providerCalls).toHaveLength(0);
});

async function chatSetup(page,context,providerHandler) {
  const host=await installHost({page,context,initialSettings:settings,providerHandler});
  await page.route('**/user/images/source.png',route=>route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'}));
  await host.load();
  await page.evaluate(async () => {
    host.uploadResult='/user/images/result.png'; host.context.chat[0]={mes:'Original chat scene',is_user:false,name:'Character',send_date:'2026-01-01',extra:{media_index:0,media:[{url:'/user/images/source.png',cig_owner:'context-image-generation',cig_artifact_id:'original',title:'Original chat scene',cig_generation_record:{schema:1,scene:'Original chat scene'}}]}};
    await host.emit('character_rendered',0);
  });
  await page.locator('.cig_view_image').click(); await viewer(page).locator('[data-viewer="adjust"]').click(); await expect(dialog(page)).toBeVisible();
  return host;
}
test('chat correction appends to the captured message without replacing its original', async ({page,context}) => {
  const host=await chatSetup(page,context); await submit(page); await expect.poll(() => host.providerCalls.length).toBe(1);
  await expect.poll(() => page.evaluate(() => host.context.chat[0].extra.media.length)).toBe(2);
  expect(await page.evaluate(() => host.context.chat[0].extra.media[0].url)).toBe('/user/images/source.png');
  expect(host.providerCalls).toHaveLength(1);
});

test('target edit during dispatch preserves paid result in Gallery rather than attaching to changed message', async ({page,context}) => {
  let release; const gate=new Promise(resolve=>{release=resolve;});
  const host=await chatSetup(page,context,async route=>{await gate; await route.fulfill({json:imageResponse});});
  try {
    await submit(page); await expect.poll(() => host.providerCalls.length).toBe(1);
    await page.evaluate(() => {host.context.chat[0].mes='Changed while generating';}); release();
    await expect.poll(() => page.evaluate(() => host.settings['context-image-generation'].gallery?.length || 0)).toBeGreaterThan(0);
    expect(await page.evaluate(() => host.context.chat[0].extra.media.length)).toBe(1); expect(host.providerCalls).toHaveLength(1);
  } finally { release(); }
});


test('unsupported source references remain text-only when a recorded scene exists', async ({page,context}) => {
  const requests=[];
  await page.route('https://api.openai.com/v1/images/generations', route => { requests.push(route.request().postDataJSON()); return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{data:[{b64_json:png}]}}); });
  const host=await setup(page,context,{initialSettings:{provider:'openai',model:'gpt-image-2',provider_keys:{openai:'fixture-key'}}});
  await expect(field(page,'source')).toBeDisabled(); await submit(page); await expect.poll(() => requests.length).toBe(1);
  await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');
  expect(JSON.stringify(requests[0])).not.toContain('data:image/'); expect(host.unexpected).toEqual([]);
});

test('chat switch during dispatch preserves the paid result without attaching to the new chat', async ({page,context}) => {
  let release; const gate=new Promise(resolve=>{release=resolve;});
  const host=await chatSetup(page,context,async route=>{await gate; await route.fulfill({json:imageResponse});});
  try {
    await submit(page); await expect.poll(() => host.providerCalls.length).toBe(1);
    await page.evaluate(async () => {host.context.chatId='other-chat';host.context.chat=[{mes:'Different chat',is_user:false}];await host.emit('chat_changed');}); release();
    await expect.poll(() => page.evaluate(() => host.settings['context-image-generation'].gallery?.length || 0)).toBeGreaterThan(0);
    expect(await page.evaluate(() => host.context.chat[0].extra?.media?.length || 0)).toBe(0); expect(host.providerCalls).toHaveLength(1);
  } finally { release(); }
});



test('trusted slash preview keeps its scene for adjustment', async ({page,context}) => {
  const host=await installHost({page,context,initialSettings:settings}); await host.load();
  await page.evaluate(() => {host.uploadResult='/user/images/result.png';});
  await page.evaluate(() => host.commands.find(c => c.name==='proimagine').callback({},'A castle by the sea'));
  await page.locator('[data-cig-tab=images-cast]').click(); await page.locator('#cig_preview_image').click(); await expect(viewer(page)).toBeVisible();
  await viewer(page).locator('[data-viewer=adjust]').click(); await expect(dialog(page)).toBeVisible();
  await submit(page,'Add a lighthouse'); await expect.poll(() => host.providerCalls.length).toBe(2);
  expect(JSON.stringify(host.providerCalls[1])).toContain('A castle by the sea');
  expect(JSON.stringify(host.providerCalls[1])).toContain('Add a lighthouse');
});

test('legacy chat image with unsupported reference offers explicit current-message fallback', async ({page,context}) => {
  const requests=[];
  const host=await installHost({page,context,initialSettings:{provider:'openai',model:'gpt-image-2',provider_keys:{openai:'fixture-key'}}});
  await page.route('**/user/images/source.png',route=>route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'}));
  await host.load();
  await page.route('https://api.openai.com/v1/images/generations',route=>{requests.push(route.request().postDataJSON());return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{data:[{b64_json:png}]}});});
  await page.evaluate(async()=>{host.context.chat[0]={mes:'Current fallback scene',is_user:false,name:'Character',send_date:'2026-01-01',extra:{media_index:0,media:[{url:'/user/images/source.png',cig_owner:'context-image-generation',title:'Untrusted old title'}]}};await host.emit('character_rendered',0);});
  await page.locator('.cig_view_image').click(); await viewer(page).locator('[data-viewer=adjust]').click();
  await expect(field(page,'fallback')).toBeVisible(); expect(requests).toHaveLength(0);
  await field(page,'fallback').click(); try { await expect.poll(()=>requests.length).toBe(1); } catch (error) { throw new Error(JSON.stringify({errors:host.errors,unexpected:host.unexpected,notices:await page.evaluate(()=>host.notices)})); }
  expect(JSON.stringify(requests[0])).toContain('Current fallback scene'); expect(JSON.stringify(requests[0])).not.toContain('Untrusted old title');
});

test('failed correction upload exposes recovery without another paid request', async ({page,context}) => {
  const host=await chatSetup(page,context);
  await page.evaluate(()=>{host.failUploads=true;}); await submit(page);
  await expect.poll(()=>host.providerCalls.length).toBe(1);
  const row=page.locator('#cig_pending_images .cig-pending-row'); await expect(row.locator('.cig_recovery_save')).toBeEnabled();
  await page.evaluate(()=>{host.failUploads=false;}); await row.locator('.cig_recovery_save').click();
  await expect(row).toHaveCount(0); expect(host.providerCalls).toHaveLength(1);
  const uploads=await page.evaluate(()=>host.uploads); expect(uploads).toHaveLength(2); expect(uploads[0][0]).toBe(uploads[1][0]);
});



test('cancelling while custom route confirmation is pending prevents admission and dispatch', async ({page,context}) => {
  const id='connection:123e4567-e89b-42d3-a456-426614174099', ref='custom:123e4567-e89b-42d3-a456-426614174099';
  const connection={schema:1,id,label:'Fixture',protocol:'openai-images',baseUrl:'https://custom-old.example',modelsPath:'/v1/models',generationPath:'/v1/images/generations',credentialRef:ref,enabled:true};
  const model={id:'chosen-image',providerId:id,connectionId:id,source:{kind:'manual'}};
  const host=await installHost({page,context,initialSettings:{provider:id,model:model.id,custom_connection_keys:{[ref]:'fixture-key'},custom_connections:{schema:1,connections:{[id]:connection},models:{[id]:[model]}},gallery:[galleryItem()]}});
  await page.route('**/scripts/popup.js',route=>route.fulfill({contentType:'text/javascript',body:`export const POPUP_RESULT={AFFIRMATIVE:1};export const POPUP_TYPE={CONFIRM:1};export class Popup {async show(){window.confirmStarted=true;return await new Promise(resolve=>window.releaseConfirmation=()=>resolve(1));}}`}));
  await host.load(); await page.locator('[data-cig-tab=images-cast]').click(); await page.locator('.cig_gallery_preview').click();
  await viewer(page).locator('[data-viewer=adjust]').click(); await field(page,'change').fill('Brighter'); await field(page,'submit').click();
  await expect.poll(()=>page.evaluate(()=>Boolean(window.confirmStarted))).toBe(true);
  await field(page,'cancel').click(); await page.evaluate(()=>window.releaseConfirmation());
  await expect(dialog(page)).not.toBeVisible(); await expect.poll(()=>page.locator('.cig-run').count()).toBe(0);
  expect(host.providerCalls).toHaveLength(0); expect(host.unexpected).toEqual([]);
});

test('repeated adjustments of a foreign Gallery image do not acquire current-chat references', async ({page,context}) => {
  const host=await setup(page,context,{item:galleryItem({chatId:'different-chat'}),initialSettings:{use_avatars:true,include_descriptions:true}});
  await page.route('**/characters/fixture.png',route=>route.fulfill({body:Buffer.from('/9j/2Q==','base64'),contentType:'image/jpeg'}));
  await page.evaluate(()=>{host.context.characters[0].description='FOREIGN_CURRENT_DESCRIPTION_SENTINEL';});
  await submit(page,'First adjustment'); await expect.poll(()=>host.providerCalls.length).toBe(1);
  await expect.poll(()=>page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBeGreaterThan(1);
  await page.locator('.cig_gallery_preview').first().click(); await viewer(page).locator('[data-viewer=adjust]').click();
  await submit(page,'Second adjustment'); await expect.poll(()=>host.providerCalls.length).toBe(2);
  for (const call of host.providerCalls) { expect(JSON.stringify(call)).not.toContain('/9j/2Q=='); expect(JSON.stringify(call)).not.toContain('FOREIGN_CURRENT_DESCRIPTION_SENTINEL'); }
});

test('Gallery and chat adjustments of the same artifact do not share a run', async ({page,context}) => {
  let release; const gate=new Promise(resolve=>{release=resolve;});
  const item=galleryItem({imageData:undefined,url:'/user/images/source.png'});
  const host=await installHost({page,context,initialSettings:{...settings,gallery:[item]},providerHandler:async route=>{await gate;await route.fulfill({json:imageResponse});}});
  await page.route('**/user/images/source.png',route=>route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'}));
  try {
    await host.load();
    await page.evaluate(async()=>{host.context.chat[0]={mes:'Original scene',is_user:false,name:'Character',send_date:'2026-01-01',extra:{media_index:0,media:[{url:'/user/images/source.png',cig_owner:'context-image-generation',cig_artifact_id:'original',cig_generation_record:{schema:1,scene:'Original scene'}}]}};await host.emit('character_rendered',0);});
    await page.locator('[data-cig-tab=images-cast]').click(); await page.locator('.cig_gallery_preview').click(); await viewer(page).locator('[data-viewer=adjust]').click(); await submit(page,'Same change');
    await expect.poll(()=>host.providerCalls.length).toBe(1);
    await page.locator('.cig_view_image').click(); await viewer(page).locator('[data-viewer=adjust]').click(); await submit(page,'Same change');
    await expect.poll(()=>page.locator('.cig-run').count()).toBeGreaterThan(1);
    expect(await page.locator('.cig-run').count()).toBe(2);
  } finally {release();}
});
