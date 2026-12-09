import {test,expect} from '@playwright/test';
import {installHost,imageResponse} from './host-fixture.js';
test('teardown during reference preparation prevents later paid dispatch',async({page,context})=>{
  let release; const gate=new Promise(resolve=>{release=resolve;}); let reads=0;
  const fixture=await installHost({page,context,initialSettings:{use_avatars:true}});
  await page.route('**/characters/fixture.png',async route=>{reads++;await gate;try{await route.fulfill({body:Buffer.from(imageResponse.responseContent.parts[0].inlineData.data,'base64'),contentType:'image/png'});}catch{}});
  try{
    await fixture.load();await page.evaluate(()=>{host.context.chat[0].mes='A forest';});
    await page.locator('.cig_message_gen').click();await expect.poll(()=>reads).toBe(1);
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})));
    release();await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    await page.waitForTimeout(100);expect(fixture.providerCalls).toHaveLength(0);expect(fixture.errors).toEqual([]);
  }finally{release();}
});
