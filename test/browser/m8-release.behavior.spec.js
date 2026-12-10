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


test('Gallery keeps an unset preview hidden even with host flex styles', async ({page,context}) => {
 const host=await installHost({page,context});
 await host.load();
 await page.addStyleTag({content: '.flex-container { display: flex; }'});
 await page.locator('[data-cig-tab="images-cast"]').click();
 await expect(page.locator('#cig_preview_container')).toBeHidden();
 await expect(page.locator('#cig_preview_image')).toBeHidden();
 await expect(page.locator('#cig_gallery_empty')).toBeVisible();
 expect(host.providerCalls).toHaveLength(0);
 expect(host.errors).toEqual([]);
 expect(host.unexpected).toEqual([]);
});


test('one persisted inline Details row follows host image arrows without generation', async ({page,context})=>{
 const host=await installHost({page,context}); await host.load();
 await page.evaluate(async()=>{
  const mes=document.querySelector('.mes'), block=document.createElement('div');block.className='mes_block';
  block.append(mes.querySelector('.mes_text'),mes.querySelector('.extraMesButtons'));mes.append(block);
  const left=document.createElement('button'),right=document.createElement('button');
  left.className='mes_img_swipe_left';right.className='mes_img_swipe_right';
  left.textContent='Previous';right.textContent='Next';block.append(left,right);
  const media=[0,1].map(i=>({url:`/user/images/selected-${i}.png`,cig_owner:'context-image-generation',cig_artifact_id:`artifact-${i}`,cig_generation_record:{schema:1,artifactId:`artifact-${i}`,scene:`Scene for image ${i}`}}));
  host.context.chat[0].extra={media,media_index:0};
  left.addEventListener('click',()=>{host.context.chat[0].extra.media_index=0;});
  right.addEventListener('click',()=>{host.context.chat[0].extra.media_index=1;});
  await host.emit('character_rendered',0);
 });
 const row=page.locator('.mes_block > .cig-run');
 for(const i of [0,1,0]){
  if(i===1)await page.locator('.mes_img_swipe_right').click();
  else await page.locator('.mes_img_swipe_left').click();
  await expect(row).toHaveCount(1);
  await row.getByRole('button',{name:'Details',exact:true}).click();
  await expect(page.locator('[data-details=scene]')).toHaveText(`Scene for image ${i}`);
  await page.locator('[data-details=close]').click();
 }
 expect(host.providerCalls).toHaveLength(0);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
});


test('failed later request keeps Retry but Details belongs to the displayed saved image',async({page,context})=>{
 const host=await installHost({page,context,initialSettings:{provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-key'}},providerHandler:route=>route.fulfill({status:503,body:'Unavailable'})});
 await host.load();
 await page.evaluate(async()=>{
  host.context.chat[0].mes='Request a later scene';
  host.context.chat[0].extra={media_index:0,media:[{url:'/user/images/earlier.png',cig_owner:'context-image-generation',cig_artifact_id:'earlier',cig_generation_record:{schema:1,artifactId:'earlier',scene:'Already displayed image'}}]};
  await host.emit('character_rendered',0);
 });
 await page.locator('.cig_message_gen').click();
 const row=page.locator('.mes .cig-run');await expect(row).toHaveCount(1);await expect(row).toContainText('Failed');
 await expect(row.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
 await row.getByRole('button',{name:'Details',exact:true}).click();
 await expect(page.locator('[data-details=scene]')).toHaveText('Already displayed image');
 expect(host.providerCalls).toHaveLength(1);expect(host.errors.filter(error=>!error.includes('503 (Service Unavailable)'))).toEqual([]);expect(host.unexpected).toEqual([]);
});
