import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const png = imageResponse.responseContent.parts[0].inlineData.data;
const jpeg = '/9j/2Q==';
for (const enabled of [true, false]) {
  test(`avatar references ${enabled ? 'include character and persona bytes' : 'do not read either avatar'}`, async ({ page, context }) => {
    const host = await installHost({ page, context, personaAvatar:'user.png', initialSettings:{ use_avatars:enabled, regenerate_on_swipe:true } });
    const requests = [];
    await page.route('**/characters/fixture.png', route => { requests.push('character'); return route.fulfill({ body:Buffer.from(png, 'base64'), contentType:'image/png' }); });
    await page.route('**/User%20Avatars/user.png', route => { requests.push('persona'); return route.fulfill({ body:Buffer.from(jpeg, 'base64'), contentType:'image/jpeg' }); });
    await host.load();
    await page.evaluate(() => { host.context.chat[0] = { mes:'A forest with Character and User', is_user:false, name:'Character' }; });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    const payload = JSON.stringify(host.providerCalls[0]);
    if (enabled) {
      expect(requests.sort()).toEqual(['character', 'persona']);
      expect(payload).toContain(png); expect(payload).toContain(jpeg);
      expect(payload).toContain('image/png'); expect(payload).toContain('image/jpeg');
    } else {
      expect(requests).toEqual([]); expect(payload).not.toContain('data:image/');
    }
    await page.evaluate(async () => { for (const type of ['message_swiped', 'character_rendered', 'user_rendered', 'chat_changed']) await host.emit(type, 0); });
    await page.waitForTimeout(600);
    expect(host.providerCalls).toHaveLength(1);
    expect(host.unexpected).toEqual([]);
  });
}

test('text-only model preserves avatar preference but sends no references', async ({ page, context }) => {
  const host = await installHost({ page, context, personaAvatar:'user.png', initialSettings:{ provider:'openai', model:'gpt-image-2', provider_keys:{ openai:'fixture-key' }, use_avatars:true } });
  let avatarReads = 0; const requests = [];
  await page.route('**/characters/**', route => { avatarReads++; return route.abort(); });
  await page.route('**/User%20Avatars/**', route => { avatarReads++; return route.abort(); });
  await page.route('https://api.openai.com/v1/images/generations', route => { requests.push(route.request().postDataJSON()); return route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[{ b64_json:png }] } }); });
  await host.load();
  await page.locator('#cig_settings_tab_preferences').click();
  await expect(page.locator('#cig_use_avatars')).toBeChecked();
  await expect(page.locator('#cig_use_avatars')).toBeDisabled();
  await page.evaluate(() => { host.context.chat[0] = { mes:'A forest with Character and User', is_user:false, name:'Character' }; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => requests.length).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(avatarReads).toBe(0);
  expect(JSON.stringify(requests[0])).not.toContain('data:image/');
  expect(await page.evaluate(() => host.settings['context-image-generation'].use_avatars)).toBe(true);
  expect(host.unexpected).toEqual([]);
});
