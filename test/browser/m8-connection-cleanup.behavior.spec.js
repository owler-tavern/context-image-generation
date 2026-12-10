import {test,expect} from '@playwright/test';
import {installHost,imageResponse} from './host-fixture.js';
const settings={provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fictional-diagnostic-key'}};
for(const width of [320,470,1024])test(`Connection keeps the model full width and advanced setup tucked away at ${width}px`,async({page,context})=>{
 await page.setViewportSize({width,height:1000});const host=await installHost({page,context,initialSettings:settings});await host.load();
 await page.addStyleTag({content:'#extensions_settings { max-width:470px; }'});
 await expect(page.locator('#cig_settings_done')).toHaveCount(0);await expect(page.locator('#cig_export_diagnostics')).toHaveCount(0);
 await expect(page.locator('#cig_debug_logging')).toBeHidden();await expect(page.locator('#cig_model_method')).toBeHidden();await expect(page.locator('#cig_managed_model_id')).toBeHidden();
 const box=await page.locator('#cig_model').boundingBox(),container=await page.locator('.cig-model-selection').boundingBox();
 expect(box.width).toBeGreaterThanOrEqual(container.width-2);expect(box.x+box.width).toBeLessThanOrEqual(width);
 await page.locator('#cig_model_search_toggle').click();await expect(page.locator('#cig_model_search')).toBeFocused();
 await page.locator('#cig_model_search').fill('nonmatching');await page.locator('#cig_model_search_toggle').click();
 await expect(page.locator('#cig_model_search')).toBeHidden();await expect(page.locator('#cig_model')).toHaveValue(settings.model);
 if(process.env.CIG_UI_SCREENSHOT_DIR)await page.locator('#cig_settings_panel_setup').screenshot({path:`${process.env.CIG_UI_SCREENSHOT_DIR}/connection-${width}-collapsed.png`});
 await page.locator('#cig_advanced_setup > summary').click();await expect(page.locator('#cig_debug_logging')).not.toBeChecked();
 if(process.env.CIG_UI_SCREENSHOT_DIR)await page.locator('#cig_settings_panel_setup').screenshot({path:`${process.env.CIG_UI_SCREENSHOT_DIR}/connection-${width}.png`});
 expect(host.providerCalls).toHaveLength(0);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});
test('preflight failure without Details offers diagnostics beside its error',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:{...settings,model:'unconfigured-catalog-model'},providerHandler:route=>route.fulfill({status:503,body:'Unavailable'})});await host.load();
 await page.evaluate(()=>{host.context.chat[0].mes='PRIVATE_SCENE_FOR_DIAGNOSTICS';});await page.locator('.cig_message_gen').click();
 await expect(page.locator('.cig-run')).toHaveCount(0);await expect(page.locator('#cig_setup_issue')).toBeVisible();
 const downloading=page.waitForEvent('download');await page.locator('#cig_setup_issue_diagnostics').click();
 const download=await downloading;const {readFile}=await import('node:fs/promises');const text=await readFile(await download.path(),'utf8');
 expect(text).not.toContain('fictional-diagnostic-key');expect(text).not.toContain('PRIVATE_SCENE_FOR_DIAGNOSTICS');expect(host.providerCalls).toHaveLength(0);expect(host.unexpected).toEqual([]);
});
test('blocked Gallery clearing explains unsaved images and works after the image is saved',async({page,context})=>{
 const seed={id:'seed',prompt:'Original',imageData:imageResponse.responseContent.parts[0].inlineData.data,mimeType:'image/png'};
 const host=await installHost({page,context,initialSettings:{...settings,gallery:[seed]}});await host.load();
 await page.evaluate(()=>{host.failUploads=true;host.context.chat[0].mes='New paid result';});await page.locator('.cig_message_gen').click();
 await expect(page.locator('.cig_recovery_save')).toBeEnabled();await page.locator('[data-cig-tab=images-cast]').click();await page.locator('#cig_clear_gallery').click();
 await expect(page.locator('#cig_gallery_status')).toContainText('Save or discard');await expect(page.locator('dialog.cig-gallery-clear-confirmation')).not.toBeVisible();
 expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBe(1);
 await page.evaluate(()=>{host.failUploads=false;});await page.locator('.cig_recovery_save').click();await expect(page.locator('.cig_recovery_save')).toHaveCount(0);
 await page.locator('#cig_clear_gallery').click();await expect(page.locator('dialog.cig-gallery-clear-confirmation')).toBeVisible();await page.locator('[data-gallery-clear=confirm]').click();
 await expect(page.locator('#cig_gallery_status')).toContainText('history cleared');expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery)).toEqual([]);expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);
});
