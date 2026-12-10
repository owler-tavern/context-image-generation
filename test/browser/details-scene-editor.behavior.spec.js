import {test,expect} from '@playwright/test';
import {installHost} from './host-fixture.js';

const dialog = page => page.locator('dialog.cig-request-details').last();
const field = (page,name) => dialog(page).locator(`[data-details="${name}"]`);
async function setup(page,context,{record={schema:1,scene:'First line\nA fixture-secret sky'},enabled=true,handler=true}={}) {
 const host=await installHost({page,context}); await host.load();
 await page.evaluate(async ({record,enabled,handler})=>{
  const {createRequestDetails}=await import('/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.js');
  window.sceneRecord=record;window.sceneToken={id:'private-origin'};window.sceneCalls=[];window.sceneSignals=[];
  window.sceneDetails=createRequestDetails({
   ...(handler?{onGenerateScene:({originToken,scene,signal})=>{
    sceneCalls.push({scene,correctOrigin:originToken===sceneToken});sceneSignals.push(signal);
    return new Promise((resolve,reject)=>{window.resolveScene=resolve;window.rejectScene=reject;});
   }}:{}),
   subscribePreviews:callback=>{window.scenePreviewEvent=callback;return ()=>{};}
  });
  sceneDetails.open({record:sceneRecord,artifactId:'scene-source',activeSecrets:['fixture-secret'],originToken:sceneToken,canGenerateScene:enabled});
 },{record,enabled,handler});
 return host;
}

test('editing and cancel preserve recorded scene and never send a request',async({page,context})=>{
 const host=await setup(page,context);
 const original=await field(page,'scene').textContent();expect(original).not.toContain('fixture-secret');
 await field(page,'edit-scene').click();await expect(field(page,'scene-draft')).toHaveValue(original);
 await expect(field(page,'scene-draft')).toBeFocused();
 await field(page,'scene-draft').fill('A rewritten scene');
 await field(page,'cancel-scene').click();await expect(field(page,'scene-editor')).toBeHidden();
 await expect(field(page,'scene')).toHaveText(original);await expect(field(page,'edit-scene')).toBeFocused();
 await field(page,'edit-scene').click();await expect(field(page,'scene-draft')).toHaveValue(original);
 expect(await page.evaluate(()=>sceneCalls)).toEqual([]);
 expect(await page.evaluate(()=>sceneRecord.scene)).toBe('First line\nA fixture-secret sky');
 expect(host.providerCalls).toEqual([]);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});

test('explicit generation sends edited text once, with origin and abort signal',async({page,context})=>{
 const host=await setup(page,context);await field(page,'edit-scene').click();
 await expect(field(page,'scene-editor')).toContainText('may incur a charge');
 await field(page,'scene-draft').fill('Edited first line\n<img src=x onerror=alert(1)>');
 await field(page,'generate-scene').evaluate(button=>{button.click();button.click();});
 await expect(field(page,'generate-scene')).toBeDisabled();await expect(field(page,'scene-draft')).toBeDisabled();
 expect(await page.evaluate(()=>sceneCalls)).toEqual([{scene:'Edited first line\n<img src=x onerror=alert(1)>',correctOrigin:true}]);
 expect(await page.evaluate(()=>sceneSignals[0] instanceof AbortSignal && !sceneSignals[0].aborted)).toBe(true);
 expect(await page.evaluate(()=>sceneRecord.scene)).toBe('First line\nA fixture-secret sky');
 await page.evaluate(()=>{scenePreviewEvent({id:'scene-source',reason:'expired'});resolveScene();});
 await expect(dialog(page)).not.toBeVisible();expect(host.providerCalls).toEqual([]);expect(host.errors).toEqual([]);
});

test('empty and over-limit edits are rejected without silently truncating or submitting',async({page,context})=>{
 await setup(page,context);await field(page,'edit-scene').click();
 await field(page,'scene-draft').fill('  ');await field(page,'generate-scene').click();
 await expect(field(page,'scene-error')).toContainText('Enter a scene');await expect(field(page,'scene-draft')).toHaveAttribute('aria-invalid','true');
 await field(page,'scene-draft').evaluate(input=>{input.value='x'.repeat(102401);});
 await field(page,'generate-scene').click();await expect(field(page,'scene-error')).toContainText('102,400');
 expect(await field(page,'scene-draft').inputValue()).toHaveLength(102401);expect(await page.evaluate(()=>sceneCalls)).toEqual([]);
 await field(page,'scene-draft').fill('Valid now');await field(page,'generate-scene').click();expect(await page.evaluate(()=>sceneCalls.length)).toBe(1);
 await page.evaluate(()=>rejectScene(new Error('private response fixture-secret')));
 await expect(field(page,'scene-error')).toHaveText('Could not generate the image. Please try again.');await expect(field(page,'generate-scene')).toBeEnabled();
});

test('closing aborts admission and a late completion cannot close another image Details',async({page,context})=>{
 await setup(page,context);await field(page,'edit-scene').click();await field(page,'scene-draft').fill('Pending scene');await field(page,'generate-scene').click();
 await field(page,'close').click();expect(await page.evaluate(()=>sceneSignals[0].aborted)).toBe(true);
 await page.evaluate(()=>{sceneDetails.open({record:{schema:1,scene:'Another image'},originToken:sceneToken,canGenerateScene:true});resolveScene();});
 await expect(dialog(page)).toBeVisible();await expect(field(page,'scene')).toHaveText('Another image');await expect(field(page,'scene-editor')).toBeHidden();await expect(field(page,'status')).toBeEmpty();
});

test('cancel during admission aborts and discards without stale failure',async({page,context})=>{
 await setup(page,context);await field(page,'edit-scene').click();await field(page,'scene-draft').fill('Pending scene');await field(page,'generate-scene').click();
 await field(page,'cancel-scene').click();expect(await page.evaluate(()=>sceneSignals[0].aborted)).toBe(true);
 await page.evaluate(()=>rejectScene(new Error('Late error')));await expect(field(page,'scene-editor')).toBeHidden();
 await field(page,'edit-scene').click();await expect(field(page,'scene-error')).toBeEmpty();await expect(field(page,'scene-draft')).not.toHaveValue('Pending scene');
});

for(const options of [{enabled:false},{handler:false},{record:null},{record:{schema:1,scene:''}},{record:{schema:1,scene:'x'.repeat(102401)}}]) {
 test(`editor unavailable for ${!options.enabled&&options.enabled!==undefined?'read-only context':options.handler===false?'missing callback':options.record===null?'legacy image':options.record?.scene?'oversized recorded scene':'missing recorded scene'}`,async({page,context})=>{
  await setup(page,context,options);await expect(field(page,'edit-scene')).toBeHidden();await expect(field(page,'scene-editor')).toBeHidden();expect(await page.evaluate(()=>sceneCalls)).toEqual([]);
 });
}

for(const width of [320,1024]) test(`scene editor fits ${width}px and stays keyboard accessible`,async({page,context},testInfo)=>{
 await page.setViewportSize({width,height:800});await setup(page,context);await field(page,'edit-scene').click();
 await page.addStyleTag({url:'/scripts/extensions/third-party/context-image-generation/lib/ui/request-details.css'});
 expect(await dialog(page).evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 expect(await field(page,'scene-draft').evaluate(el=>el.getBoundingClientRect().right<=innerWidth)).toBe(true);
 for(let i=0;i<14;i++){await page.keyboard.press('Tab');expect(await dialog(page).evaluate(el=>el.contains(document.activeElement))).toBe(true);}
 await dialog(page).screenshot({path:testInfo.outputPath(`scene-editor-${width}.png`)});
 await page.keyboard.press('Escape');await expect(dialog(page)).not.toBeVisible();
});
