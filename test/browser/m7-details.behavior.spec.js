import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';
const png=imageResponse.responseContent.parts[0].inlineData.data;
const secret='fixture-secret-for-details';
const settings={provider:'linkapi',model:'gemini-2.5-flash-image',linkapi_key:secret,provider_keys:{linkapi:secret}};
const viewer=page=>page.locator('dialog.cig-image-viewer');
const details=page=>page.locator('dialog.cig-request-details');
const field=(page,name)=>details(page).locator(`[data-details="${name}"]`);
const item=record=>({id:'seeded',chatId:'test-chat',prompt:'display',timestamp:1,imageData:png,mimeType:'image/png',sourceMetadata:{generationRecord:record}});
async function openDetails(page) { await page.locator('[data-cig-tab=images-cast]').click(); await page.locator('.cig_gallery_preview').first().click(); await expect(viewer(page)).toBeVisible(); await viewer(page).locator('[data-viewer=details]').click(); await expect(details(page)).toBeVisible(); }

test('selected record shows safe text and honest dimensions; copy redacts credentials',async({page,context})=>{
 const hostile='<img src=x onerror="window.detailsPwned=1">';
 const record={schema:1,scene:'Scene '+secret+' https://private.example/path '+String.fromCharCode(10)+hostile,provider:{id:'linkapi',label:`Provider ${secret}`},model:{id:'model',label:'Model'},dimensions:{requested:{aspectRatio:'16:9',imageSize:'2K'},dispatched:{aspectRatio:'16:9'},effective:null},references:{used:[{id:'ref',role:'avatar',label:hostile}],omitted:[]}};
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[item(record)]}}); await host.load();
 await page.evaluate(()=>{window.copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text;}}});});
 await openDetails(page); await expect(viewer(page).locator('[data-viewer=prompt]')).not.toContainText(secret); await expect(viewer(page).locator('[data-viewer=prompt]')).not.toContainText('https://private.example/path'); await expect(field(page,'scene')).not.toContainText(secret); await expect(field(page,'scene')).toContainText(hostile);
 await expect(field(page,'generation')).toContainText('16:9'); await expect(field(page,'generation')).toContainText('2K'); await expect(field(page,'generation')).toContainText('Unknown');
 await expect(field(page,'references')).toContainText(hostile); await expect(field(page,'references')).toContainText('Preview unavailable');
 expect(await details(page).locator('img').count()).toBe(0); expect(await page.evaluate(()=>window.detailsPwned)).toBeUndefined();
 await field(page,'copy').click(); const copied=await page.evaluate(()=>window.copied); expect(copied).not.toContain(secret); expect(copied).not.toContain('https://private.example/path'); expect(copied).toContain(hostile); expect(copied).toContain(String.fromCharCode(10));
 expect(host.providerCalls).toHaveLength(0);
});

test('legacy records remain unavailable and Escape closes only details in nested modal',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[item(undefined)]}}); await host.load(); await openDetails(page);
 await expect(field(page,'scene')).toContainText('unavailable'); await expect(field(page,'copy')).toBeDisabled();
 for(let i=0;i<8;i++){await page.keyboard.press('Tab');expect(await details(page).evaluate(d=>d.contains(document.activeElement))).toBe(true);}
 await page.keyboard.press('Escape'); await expect(details(page)).not.toBeVisible(); await expect(viewer(page)).toBeVisible();
 expect(host.providerCalls).toHaveLength(0);
});

test('actual sent avatar preview expires on reload without reading current avatar',async({page,context})=>{
 const old=Buffer.from(png,'base64'), replacement=Buffer.from('/9j/2Q==','base64'); let avatar=old, reads=0;
 const host=await installHost({page,context,initialSettings:{...settings,use_avatars:true}});
 await page.route('**/characters/fixture.png',route=>{reads++;return route.fulfill({body:avatar,contentType:avatar===old?'image/png':'image/jpeg',headers:{'cache-control':'no-store'}});});
 await page.route('**/user/images/result.png',route=>route.fulfill({body:old,contentType:'image/png'}));
 await host.load(); await page.evaluate(()=>{host.uploadResult='/user/images/result.png';host.context.chat[0]={mes:'A woodland scene',is_user:false,name:'Character',send_date:'2026-01-01'};});
 await page.locator('.cig_message_gen').click(); await expect.poll(()=>host.providerCalls.length).toBe(1); await expect.poll(()=>page.evaluate(()=>host.context.chat[0].extra?.media?.length||0)).toBe(1);
 await page.evaluate(()=>host.emit('character_rendered',0)); await page.locator('.cig_view_image').click(); await viewer(page).locator('[data-viewer=details]').click();
 await expect(field(page,'references').locator('img')).toHaveCount(1); await expect(field(page,'generation')).toContainText('1 × 1'); const prior=reads; avatar=replacement;
 await field(page,'close').click(); await viewer(page).locator('[data-viewer=details]').click(); await expect(field(page,'references').locator('img')).toHaveCount(1); expect(reads).toBe(prior);
 await page.evaluate(()=>{const media=host.context.chat[0].extra.media[0];host.settings['context-image-generation'].gallery=[{id:media.cig_artifact_id,prompt:'A woodland scene',url:'/user/images/result.png',sourceMetadata:{generationRecord:media.cig_generation_record}}];host.saveSettings();});
 await page.reload(); await expect(page.locator('#cig_settings')).toBeAttached();
 await page.locator('[data-cig-tab=images-cast]').click(); await page.locator('.cig_gallery_preview').first().click(); await viewer(page).locator('[data-viewer=details]').click(); await expect(field(page,'references')).toContainText('Preview unavailable'); expect(reads).toBe(prior);
 expect(host.providerCalls).toHaveLength(1);
});



test('diagnostics export excludes the selected record and credentials',async({page,context})=>{
 const record={schema:1,scene:'PRIVATE_RECORD_SCENE_SENTINEL',provider:{id:'linkapi',label:'LinkAPI'},references:{used:[],omitted:[]}};
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[item(record)]}}); await host.load(); await openDetails(page);
 await page.evaluate(({secret})=>{host.settings['context-image-generation'].model_discovery={tainted:{evidence:{kind:'fixture-'+secret,source:'https://private.example/path'}}};},{secret});
 const pending=page.waitForEvent('download'); await field(page,'diagnostics').click(); const download=await pending;
 const {readFile}=await import('node:fs/promises'); const content=await readFile(await download.path(),'utf8');
 expect(content).not.toContain('PRIVATE_RECORD_SCENE_SENTINEL'); expect(content).not.toContain(secret); expect(content).not.toContain('https://private.example/path'); expect(content).toContain('tainted'); expect(host.providerCalls).toHaveLength(0);
});

test('viewer navigation selects each image’s own record without generation',async({page,context})=>{
 const make=scene=>({schema:1,scene,references:{used:[],omitted:[]}});
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[{...item(make('First scene')),id:'first'},{...item(make('Second scene')),id:'second'}]}}); await host.load();
 await openDetails(page); await expect(field(page,'scene')).toHaveText('First scene'); await field(page,'close').click();
 await viewer(page).locator('[data-viewer=next]').click(); await viewer(page).locator('[data-viewer=details]').click(); await expect(field(page,'scene')).toHaveText('Second scene');
 expect(host.providerCalls).toHaveLength(0);
});

test('open details loses its actual reference preview when the idle timer expires',async({page,context})=>{
 await page.clock.install(); const host=await installHost({page,context,initialSettings:{...settings,use_avatars:true}});
 await page.route('**/characters/fixture.png',route=>route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'}));
 await host.load(); await page.evaluate(()=>{host.context.chat[0]={mes:'Forest at sunrise',is_user:false,name:'Character'};});
 await page.locator('.cig_message_gen').click(); await expect.poll(()=>host.providerCalls.length).toBe(1); await expect.poll(()=>page.evaluate(()=>host.context.chat[0].extra?.media?.length||0)).toBe(1);
 await page.evaluate(()=>host.emit('character_rendered',0)); await page.locator('.cig_view_image').click(); await viewer(page).locator('[data-viewer=details]').click();
 await expect(field(page,'references').locator('img')).toHaveCount(1);
 await page.clock.fastForward('10:01'); await expect(field(page,'references').locator('img')).toHaveCount(0); await expect(field(page,'references')).toContainText('Preview unavailable');
 expect(host.providerCalls).toHaveLength(1);
});

test('paid image upload failure still offers run details without another request',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:settings}); await host.load();
 await page.evaluate(()=>{host.failUploads=true;host.context.chat[0]={mes:'A snowy station',is_user:false,name:'Character'};});
 await page.locator('.cig_message_gen').click(); await expect.poll(()=>host.providerCalls.length).toBe(1);
 const row=page.locator('.cig-run').last(); const button=row.getByRole('button',{name:'Details',exact:true}); await expect(button).toBeVisible(); await button.click();
 await expect(details(page)).toBeVisible(); await expect(field(page,'scene')).toContainText('A snowy station'); await expect(field(page,'generation')).toContainText('Provider result'); await expect(field(page,'generation')).toContainText('generated'); await expect(field(page,'generation')).toContainText('Not saved'); expect(host.providerCalls).toHaveLength(1);
});




test('stored scene and viewer remain redacted after credential rotation across the record limit',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:settings}); await host.load();
 await page.evaluate(({secret})=>{host.context.chat[0]={mes:'A'.repeat(11990)+secret+' https://private.example/secret',is_user:false,name:'Character'};window.copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text;}}});},{secret});
 await page.locator('.cig_message_gen').click(); await expect.poll(()=>host.providerCalls.length).toBe(1); await expect.poll(()=>page.evaluate(()=>host.context.chat[0].extra?.media?.length||0)).toBe(1);
 const stored=await page.evaluate(()=>host.context.chat[0].extra.media[0].cig_generation_record.scene); expect(stored).not.toContain(secret); expect(stored).not.toContain(secret.slice(0,10));
 await page.evaluate(async()=>{const s=host.settings['context-image-generation'];s.linkapi_key='rotated-key';s.provider_keys.linkapi='rotated-key';await host.emit('character_rendered',0);});
 await page.locator('.cig_view_image').click(); await expect(viewer(page).locator('[data-viewer=prompt]')).not.toContainText(secret.slice(0,10)); await expect(viewer(page).locator('[data-viewer=prompt]')).not.toContainText('https://');
 await viewer(page).locator('[data-viewer=details]').click(); await expect(field(page,'scene')).not.toContainText(secret.slice(0,10)); await field(page,'copy').click();
 const copied=await page.evaluate(()=>window.copied); expect(copied).not.toContain(secret.slice(0,10)); expect(copied).not.toContain('https://'); expect(host.providerCalls).toHaveLength(1);
});
