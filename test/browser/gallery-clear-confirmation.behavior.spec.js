import {test,expect} from '@playwright/test';
import {installHost} from './host-fixture.js';
const dialog=page=>page.locator('dialog.cig-gallery-clear-confirmation').last();
const action=(page,name)=>dialog(page).getByRole('button',{name,exact:true});
async function setup(page,context){
 const host=await installHost({page,context});await host.load();
 await page.addStyleTag({url:'/scripts/extensions/third-party/context-image-generation/lib/ui/gallery-clear-confirmation.css'});
 await page.evaluate(async()=>{
  const {createGalleryClearConfirmation}=await import('/scripts/extensions/third-party/context-image-generation/lib/ui/gallery-clear-confirmation.js');
  window.clearResults=[];window.clearFailures=[];
  window.galleryConfirmation=createGalleryClearConfirmation({document});
  const opener=document.createElement('button');opener.id='confirmation-test-opener';opener.textContent='Open confirmation';document.body.append(opener);opener.focus();
  window.openGalleryConfirmation=()=>galleryConfirmation.confirm({opener}).then(value=>clearResults.push(value),error=>clearFailures.push(error.message));
 });
 return host;
}

test('Gallery clear defaults to Cancel and requires one explicit confirmation',async({page,context})=>{
 const host=await setup(page,context);await page.evaluate(()=>{void openGalleryConfirmation();});
 await expect(dialog(page)).toBeVisible();await expect(action(page,'Cancel')).toBeFocused();
 await expect(dialog(page)).toContainText('Saved image files, chat attachments and historical references will be kept.');
 await action(page,'Cancel').click();expect(await page.evaluate(()=>clearResults)).toEqual([false]);
 await expect(page.locator('#confirmation-test-opener')).toBeFocused();
 await page.evaluate(()=>{void openGalleryConfirmation();});
 await action(page,'Clear Gallery').evaluate(button=>{button.click();button.click();});
 expect(await page.evaluate(()=>clearResults)).toEqual([false,true]);await expect(dialog(page)).not.toBeVisible();
 expect(host.providerCalls).toEqual([]);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});

test('repeated calls cannot stack dialogs or authorize two clears',async({page,context})=>{
 await setup(page,context);await page.evaluate(()=>{void openGalleryConfirmation();void openGalleryConfirmation();});
 await expect(page.locator('dialog.cig-gallery-clear-confirmation[open]')).toHaveCount(1);
 expect(await page.evaluate(()=>clearResults)).toEqual([false]);
 await action(page,'Clear Gallery').click();expect(await page.evaluate(()=>clearResults)).toEqual([false,true]);
});

test('Escape cancels only Gallery confirmation and focus returns to its host dialog',async({page,context})=>{
 const host=await setup(page,context);
 await page.evaluate(()=>{
  const parent=document.createElement('dialog');parent.id='gallery-confirmation-host';parent.innerHTML='<button id="host-confirmation-opener">Host opener</button>';document.body.append(parent);parent.showModal();
  window.hostEscapes=0;document.addEventListener('keydown',event=>{if(event.key==='Escape')hostEscapes++;},true);
  void galleryConfirmation.confirm({opener:parent.querySelector('button')}).then(value=>clearResults.push(value));
 });
 await page.keyboard.press('Escape');await expect(dialog(page)).not.toBeVisible();
 await expect(page.locator('#gallery-confirmation-host')).toBeVisible();await expect(page.locator('#host-confirmation-opener')).toBeFocused();
 expect(await page.evaluate(()=>({results:clearResults,escapes:hostEscapes}))).toEqual({results:[false],escapes:0});
 await page.keyboard.press('Escape');expect(await page.evaluate(()=>hostEscapes)).toBe(1);expect(host.errors).toEqual([]);
});

test('native close and reopen cannot let a stale event confirm the new operation',async({page,context})=>{
 await setup(page,context);await page.evaluate(()=>{void openGalleryConfirmation();galleryConfirmation.close();void openGalleryConfirmation();});
 await expect(dialog(page)).toBeVisible();expect(await page.evaluate(()=>clearResults)).toEqual([false]);
 await action(page,'Clear Gallery').click();expect(await page.evaluate(()=>clearResults)).toEqual([false,true]);
 await page.evaluate(()=>{void openGalleryConfirmation();document.querySelector('dialog.cig-gallery-clear-confirmation:last-of-type').close();});
 await expect.poll(()=>page.evaluate(()=>clearResults)).toEqual([false,true,false]);
});

test('disposal cancels a pending clear and display failures reject without stale pending state',async({page,context})=>{
 await setup(page,context);
 await page.evaluate(async()=>{
  const node=[...document.querySelectorAll('dialog.cig-gallery-clear-confirmation')].at(-1),show=node.showModal.bind(node);
  node.showModal=()=>{throw new Error('Dialog unavailable');};await openGalleryConfirmation();node.showModal=show;
  void openGalleryConfirmation();galleryConfirmation.dispose();await openGalleryConfirmation();
 });
 expect(await page.evaluate(()=>clearResults)).toEqual([false]);
 expect(await page.evaluate(()=>clearFailures)).toEqual(['Dialog unavailable','Gallery confirmation is disposed.']);
});

for(const width of [320,1024])test(`confirmation remains usable and keyboard-contained at ${width}px`,async({page,context})=>{
 await page.setViewportSize({width,height:800});await setup(page,context);await page.evaluate(()=>{void openGalleryConfirmation();});
 for(let i=0;i<5;i++){await page.keyboard.press('Tab');expect(await dialog(page).evaluate(node=>node.contains(document.activeElement))).toBe(true);}
 const box=await dialog(page).boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
 await action(page,'Cancel').click();
});
