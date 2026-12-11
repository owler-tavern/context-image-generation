import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';
const png = imageResponse.responseContent.parts[0].inlineData.data;
const chatKey = (avatar = 'fixture.png', group = null) => JSON.stringify(['test-chat', group, group ? null : avatar]);
const item = (id, ownership) => ({ id, chatId:'test-chat', ...(ownership ? {chatKey:ownership} : {}), url:`/user/images/${id}.png`, prompt:'A saved scene' });
const settings = { provider:'linkapi', model:'gemini-2.5-flash-image', provider_keys:{linkapi:'fixture-key'}, use_avatars:false, use_previous_image:true, previous_image_opt_in_version:1 };
for (const scenario of [
    {name:'unresolved character namespace', gallery:[item('unknown',JSON.stringify(['test-chat',null,null]))], unknown:true, expected:[]},
    {name:'legacy unscoped', gallery:[item('legacy')], expected:[]},
    {name:'same filename under another character', gallery:[item('foreign',chatKey('other.png'))], expected:[]},
    {name:'another group', gallery:[item('other-group',chatKey(null,'other-group'))], group:'active-group', expected:[]},
    {name:'owned character image after foreign and legacy records', gallery:[item('foreign',chatKey('other.png')),item('legacy'),item('owned',chatKey())], expected:['owned']},
    {name:'owned group image', gallery:[item('owned-group',chatKey(null,'active-group'))], group:'active-group', expected:['owned-group']},
    {name:'explicit preference off', gallery:[item('owned',chatKey())], disabled:true, expected:[]},
]) test(`previous-image ownership: ${scenario.name}`, async ({page,context}) => {
    const reads=[];
    const host=await installHost({page,context,initialSettings:{...settings,use_previous_image:!scenario.disabled,gallery:scenario.gallery}});
    await page.route('**/user/images/*.png', route=>{reads.push(new URL(route.request().url()).pathname.split('/').at(-1).slice(0,-4));return route.fulfill({body:Buffer.from(png,'base64'),contentType:'image/png'});});
    await host.load();
    await page.evaluate(({group,unknown})=>{host.context.chat[0].mes='A quiet forest';if(unknown){host.context.characterId=null;host.context.characters=[];}if(group){host.context.groupId=group;host.context.groups=[{id:group,members:['fixture.png']}];}},{group:scenario.group,unknown:scenario.unknown});
    if(scenario.unknown){
        await page.evaluate(()=>host.commands.find(c=>c.name==='proimagine').callback({},'A quiet forest'));
        await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');
    }else{
        await page.locator('.cig_message_gen').click();
        await expect(page.locator('.cig-run[data-state=completed]')).toHaveCount(1);
    }
    expect(host.providerCalls).toHaveLength(1);
    expect(reads).toEqual(scenario.expected);
    const payload=JSON.stringify(host.providerCalls[0].messages);
    expect(payload.includes(png)).toBe(scenario.expected.length>0);
    expect(host.unexpected).toEqual([]);expect(host.errors).toEqual([]);
});

test('late Gallery save retains admission ownership through a same-filename character switch and reload', async ({page,context}) => {
    let release;
    const host=await installHost({page,context,initialSettings:{...settings,gallery:[]},providerHandler:async route=>{await new Promise(resolve=>{release=resolve;});await route.fulfill({json:imageResponse});}});
    await host.load();
    await page.evaluate(()=>{void host.commands.find(c=>c.name==='proimagine').callback({},'A quiet forest');});
    await expect.poll(()=>host.providerCalls.length).toBe(1);
    await page.evaluate(async()=>{host.context.characters.push({avatar:'other.png',name:'Other'});host.context.characterId=1;await host.emit('chat_changed');});
    release();
    await expect.poll(()=>page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBe(1);
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('host-settings'))['context-image-generation'].gallery.length)).toBe(1);
    expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery[0].chatKey)).toBe(chatKey());
    // Await the receipt read before replacing the document.
    await expect(page.locator('#cig_pending_images')).toBeHidden();
    await page.reload();
    await expect(page.locator('#cig_settings')).toBeAttached();
    expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery[0].chatKey)).toBe(chatKey());
    expect(host.providerCalls).toHaveLength(1);expect(host.unexpected).toEqual([]);expect(host.errors).toEqual([]);
});

for (const owned of [true, false]) test(`reloaded Gallery scene edit ${owned ? 'uses verified' : 'excludes legacy'} contextual references`, async ({page,context}) => {
    const entry = {id:'scene-source',chatId:'test-chat',...(owned ? {chatKey:chatKey()} : {}),imageData:png,mimeType:'image/png',prompt:'Original scene',sourceMetadata:{generationRecord:{schema:1,artifactId:'scene-source',scene:'Original scene'}}};
    const host=await installHost({page,context,initialSettings:{...settings,gallery:[entry]}});
    await host.load();
    await page.reload();
    await expect(page.locator('#cig_settings')).toBeAttached();
    await page.locator('[data-cig-tab=images-cast]').click();
    await page.locator('.cig_gallery_preview').first().click();
    await page.locator('[data-viewer=details]').click();
    await page.locator('[data-details=edit-scene]').click();
    await page.locator('[data-details=scene-draft]').fill('A different forest');
    await page.locator('[data-details=generate-scene]').click();
    await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');
    expect(host.providerCalls).toHaveLength(1);
    expect(JSON.stringify(host.providerCalls[0].messages).includes(png)).toBe(owned);
    const saved=await page.evaluate(()=>host.settings['context-image-generation'].gallery[0]);
    expect(saved.chatKey || null).toBe(owned ? chatKey() : null);
    expect(host.unexpected).toEqual([]);expect(host.errors).toEqual([]);
});

test('immediate slash preview scene edit preserves admitted Gallery ownership', async ({page,context}) => {
    const host=await installHost({page,context,initialSettings:{...settings,gallery:[]}});
    await host.load();
    await page.evaluate(()=>host.commands.find(c=>c.name==='proimagine').callback({},'An original forest'));
    await expect(page.locator('.cig-run-title')).toContainText('Saved to gallery');
    await page.locator('[data-cig-tab=images-cast]').click();
    await page.locator('#cig_preview_image').click();
    await page.locator('[data-viewer=details]').click();
    await page.locator('[data-details=edit-scene]').click();
    await page.locator('[data-details=scene-draft]').fill('A revised forest');
    await page.locator('[data-details=generate-scene]').click();
    await expect.poll(()=>page.evaluate(()=>host.settings['context-image-generation'].gallery.length)).toBe(2);
    await expect(page.locator('.cig-run-title').last()).toContainText('Saved to gallery');
    await expect(page.locator('#cig_pending_images')).toBeHidden();
    expect(host.providerCalls).toHaveLength(2);
    expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery.every(item=>item.chatId==='test-chat' && item.chatKey===JSON.stringify(['test-chat',null,'fixture.png'])))).toBe(true);
    await page.reload();
    await expect(page.locator('#cig_settings')).toBeAttached();
    expect(await page.evaluate(()=>host.settings['context-image-generation'].gallery.every(item=>item.chatKey===JSON.stringify(['test-chat',null,'fixture.png'])))).toBe(true);
    expect(host.unexpected).toEqual([]);expect(host.errors).toEqual([]);
});
