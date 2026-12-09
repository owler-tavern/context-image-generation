import {test,expect} from '@playwright/test';
import {installHost,imageResponse} from './host-fixture.js';
const ui = p => p.locator('dialog.cig-request-details').last();
const field = (p,n) => ui(p).locator(`[data-details="${n}"]`);
async function setup(page,context,record) {
 const host=await installHost({page,context}); await host.load();
 await page.evaluate(async ({record,png}) => {
  const {createRequestDetails}=await import('/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.js');
  window.copied=''; window.previewCalls=[]; window.details=createRequestDetails({onCopy:v=>{copied=v;},readPreviews:id=>{previewCalls.push(id);return [{id:'ref',role:'avatar',available:true,mimeType:'image/png',imageData:png}];}});
  details.open({record,artifactId:'artifact',activeSecrets:['super-secret']});
 }, {record,png:imageResponse.responseContent.parts[0].inlineData.data}); return host;
}
test('shows safe record, actual unknown, cached preview and copies redacted scene', async ({page,context}) => {
 const host=await setup(page,context,{schema:1,scene:'A super-secret sky',provider:{label:'Connection',id:'abc'},model:{label:'Model',id:'def'},dimensions:{requested:{imageSize:'large'},dispatched:{imageSize:'medium'}},references:{used:[{id:'ref',role:'avatar',label:'Bearer private'}],omitted:[{label:'sk-abcdefghijklmnop',reason:'omitted'}]}});
 await expect(field(page,'scene')).not.toContainText('super-secret'); await expect(field(page,'generation')).toContainText('Unknown');
 await expect(field(page,'references').locator('img')).toHaveCount(1); await expect(field(page,'references')).not.toContainText('abcdefghijklmnop');
 await field(page,'copy').click(); expect(await page.evaluate(()=>copied)).not.toContain('super-secret'); expect(await page.evaluate(()=>previewCalls)).toEqual(['artifact']);
 await field(page,'close').click(); expect(host.providerCalls).toEqual([]); expect(host.errors).toEqual([]);
});
test('legacy and expired previews show honest unavailable states', async ({page,context}) => {
 await setup(page,context,null); await expect(field(page,'scene')).toContainText('unavailable'); await expect(field(page,'copy')).toBeDisabled();
 await page.evaluate(()=>details.open({record:{schema:1,references:{used:[{id:'missing',role:'avatar',label:'Past avatar'}]}},artifactId:'old'}));
 await expect(field(page,'references')).toContainText('Preview unavailable');
 for(let i=0;i<8;i++){await page.keyboard.press('Tab'); expect(await ui(page).evaluate(d=>d.contains(document.activeElement))).toBe(true);}
 await page.keyboard.press('Escape'); await expect(ui(page)).not.toBeVisible();
});
for(const width of [320,768,1024,1440]) test(`fits ${width}px`,async({page,context},testInfo)=>{
 await page.setViewportSize({width,height:800}); await setup(page,context,{schema:1,scene:Array(50).fill('A detailed scene with a character in a quiet forest.').join('\n'),provider:{id:'example',label:'Example connection'},model:{id:'model-id',label:'Example model'},dimensions:{requested:{aspectRatio:'4:3',imageSize:'large'},dispatched:{aspectRatio:'4:3',imageSize:'large'},effective:{width:1024,height:768}}}); await page.addStyleTag({url:'/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.css'});
 await ui(page).screenshot({path:testInfo.outputPath(`details-${width}.png`)}); expect(await ui(page).evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
 expect((await ui(page).locator('button:visible').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().height))).every(h=>h>=44)).toBe(true);
});
test('cache invalidation revokes previews and stale copy cannot update a reopened dialog', async ({page,context}) => {
 const host=await installHost({page,context}); await host.load();
 await page.evaluate(async png=>{
  const {createRequestDetails}=await import('/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.js');
  const revoke=URL.revokeObjectURL.bind(URL); window.revoked=[]; URL.revokeObjectURL=url=>{revoked.push(url);revoke(url);};
  window.details=createRequestDetails({onCopy:()=>new Promise(resolve=>window.finishCopy=resolve),subscribePreviews:cb=>{window.notifyPreview=cb;return ()=>window.unsubscribed=true;},readPreviews:()=>[{id:'r',role:'avatar',available:true,mimeType:'image/png',imageData:png}]});
  details.open({artifactId:'one',record:{schema:1,scene:'one',references:{used:[{id:'r',role:'avatar'}]}}});
 },imageResponse.responseContent.parts[0].inlineData.data);
 await expect(field(page,'references').locator('img')).toHaveCount(1); await field(page,'copy').click();
 await page.evaluate(()=>notifyPreview({id:'one',reason:'expired'})); await expect(field(page,'references')).toContainText('Preview unavailable'); expect(await page.evaluate(()=>revoked.length)).toBe(1);
 await page.evaluate(()=>{details.close(); details.open({artifactId:'two',record:{schema:1,scene:'two'}}); finishCopy();});
 await expect(field(page,'status')).toBeEmpty(); await page.evaluate(()=>details.dispose()); expect(await page.evaluate(()=>unsubscribed)).toBe(true);
});
test('secret-shaped identities retain their reference ordering', async ({page,context}) => {
 const host=await installHost({page,context}); await host.load();
 await page.evaluate(async png=>{
  const {createRequestDetails}=await import('/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.js');
  window.blobs=[]; const make=URL.createObjectURL.bind(URL); URL.createObjectURL=b=>{blobs.push(b);return make(b);};
  window.details=createRequestDetails({readPreviews:()=>[{id:'sk-aaaaaaaaaaaa',role:'avatar',available:true,mimeType:'image/png',imageData:png},{id:'sk-bbbbbbbbbbbb',role:'avatar',available:false}]});
  details.open({record:{schema:1,references:{used:[{id:'sk-aaaaaaaaaaaa',role:'avatar',label:'First'},{id:'sk-bbbbbbbbbbbb',role:'avatar',label:'Second'}]}}});
 },imageResponse.responseContent.parts[0].inlineData.data);
 const rows=field(page,'references').locator('.cig-details-reference'); await expect(rows.nth(0).locator('img')).toHaveCount(1); await expect(rows.nth(1)).toContainText('Preview unavailable');
 await page.evaluate(()=>details.close()); await expect(field(page,'scene')).toBeEmpty(); await expect(field(page,'generation')).toBeEmpty();
});
test('copy retains scene line breaks', async ({page,context}) => {
 await setup(page,context,{schema:1,scene:'First line\nSecond line'}); await field(page,'copy').click(); expect(await page.evaluate(()=>copied)).toBe('First line\nSecond line');
});
test('expired pending preview cannot reappear and delivery is independent', async ({page,context}) => {
 await installHost({page,context}).then(host=>host.load());
 await page.evaluate(async png=>{
  const {createRequestDetails}=await import('/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.js');
  window.details=createRequestDetails({subscribePreviews:cb=>{window.invalidate=cb;return ()=>{};},readPreviews:()=>new Promise(resolve=>window.finishPreview=()=>resolve([{id:'r',role:'avatar',available:true,mimeType:'image/png',imageData:png}]))});
  details.open({artifactId:'a',record:{schema:1,result:'generated',references:{used:[{id:'r',role:'avatar'}]}},deliveryStatus:'Save pending'});
 },imageResponse.responseContent.parts[0].inlineData.data);
 await expect(field(page,'generation')).toContainText('Provider result'); await expect(field(page,'generation')).toContainText('Save pending');
 await page.evaluate(()=>{invalidate({id:'a',reason:'expired'});finishPreview();}); await expect(field(page,'references')).toContainText('Preview unavailable'); await expect(field(page,'references').locator('img')).toHaveCount(0);
});
