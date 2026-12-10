import {test,expect} from '@playwright/test';
import {installHost} from './host-fixture.js';
test('explicit global avatar changes synchronize legacy rollback flags without activating old controls', async({page,context})=>{
 const legacy={identities:{old:{name:'Historical'}}};
 const host=await installHost({page,context,initialSettings:{provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'},use_avatars:true,use_char_avatar:true,use_user_avatar:false,rp_library:legacy}});
 await host.load(); await page.locator('[data-cig-tab=preferences]').click();
 await page.locator('#cig_use_avatars').uncheck();
 expect(await page.evaluate(()=>{const s=host.settings['context-image-generation'];return [s.use_avatars,s.use_char_avatar,s.use_user_avatar];})).toEqual([false,false,false]);
 await page.reload(); await expect(page.locator('#cig_settings')).toBeVisible(); await page.locator('[data-cig-tab=preferences]').click();
 await expect(page.locator('#cig_use_avatars')).not.toBeChecked(); await page.locator('#cig_use_avatars').check();
 expect(await page.evaluate(()=>{const s=host.settings['context-image-generation'];return [s.use_avatars,s.use_char_avatar,s.use_user_avatar];})).toEqual([true,true,true]);
 expect(await page.evaluate(()=>host.settings['context-image-generation'].rp_library)).toEqual(legacy);
 expect(host.providerCalls).toHaveLength(0); expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});
