import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const rows = page => page.locator('.cig-run');
const button = (row, name) => row.getByRole('button', { name, exact: true });
const startSlash = (page, prompt = 'A quiet forest') => page.evaluate(prompt => {
  void host.commands.find(command => command.name === 'proimagine').callback({}, prompt);
}, prompt);

test('queued and active cancellation affect their own run without dispatching another request', async ({ page, context }) => {
  const releases = [];
  const host = await installHost({ page, context, providerHandler: async route => {
    await new Promise(resolve => releases.push(resolve));
    await route.fulfill({ json: imageResponse }).catch(() => {});
  } });
  await host.load();
  await page.evaluate(async () => {
    host.context.chat[0].mes = 'The first forest';
    host.context.chat.push({ mes:'The second forest', is_user:false, name:'Character' });
    const second = document.createElement('div');
    second.className = 'mes'; second.setAttribute('mesid', '1');
    const text = document.createElement('div'); text.className = 'mes_text'; text.textContent = 'The second forest';
    const controls = document.createElement('div'); controls.className = 'extraMesButtons';
    second.append(text, controls); document.body.append(second);
    await host.emit('character_rendered', 1);
  });
  await page.locator('.mes[mesid="0"] .cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await page.locator('.mes[mesid="1"] .cig_message_gen').click();
  const queued = rows(page).filter({ hasText: 'Queued' });
  await expect(queued).toHaveCount(1);
  await button(queued, 'Cancel').click();
  await expect(queued).toHaveCount(0);
  expect(host.providerCalls).toHaveLength(1);
  const active = rows(page).filter({ hasText: 'Generating' }).first();
  await button(active, 'Cancel').click();
  await expect(rows(page).filter({ hasText: 'Cancelled' })).toHaveCount(2);
  expect(host.providerCalls).toHaveLength(1);
  releases.forEach(resolve => resolve());
});

for (const width of [320, 768, 1024, 1440]) {
  test(`saving controls stay usable at ${width}px without retrying generation`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    const host = await installHost({ page, context });
    await host.load();
    await page.evaluate(() => { host.holdUploads = true; host.context.chat[0].mes = 'A quiet forest'; });
    await page.locator('.cig_message_gen').click();
    const row = rows(page).filter({ hasText: 'Saving' });
    await expect(row).toHaveCount(1);
    await expect(button(row, 'Cancel')).toBeHidden();
    await expect(button(row, 'Retry')).toBeHidden();
    await expect(button(row, 'Download')).toBeVisible();
    await button(row, 'Download').focus();
    await expect(button(row, 'Download')).toBeFocused();
    expect(host.providerCalls).toHaveLength(1);
    await row.scrollIntoViewIfNeeded();
    const box = await row.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    if (process.env.CIG_UI_SCREENSHOT_DIR) await row.screenshot({ path: `${process.env.CIG_UI_SCREENSHOT_DIR}/saving-${width}.png` });
    await page.evaluate(() => host.releaseUploads.forEach(resolve => resolve()));
    await expect(rows(page).filter({ hasText: 'Completed' })).toHaveCount(1);
    expect(host.providerCalls).toHaveLength(1);
    expect(host.errors).toEqual([]);
    expect(host.unexpected).toEqual([]);
  });
}

test('auth failure offers setup without a second provider request', async ({ page, context }) => {
  const host = await installHost({ page, context, providerHandler: route => route.fulfill({ status: 401, json: { error: { message: 'Fixture authentication failure' } } }) });
  await host.load();
  await startSlash(page);
  const row = rows(page).filter({ hasText: 'Failed' });
  await expect(row).toHaveCount(1);
  await expect(button(row, 'Retry')).toBeHidden();
  await button(row, 'Edit connection').click();
  await expect(page.locator('#cig_connection_editor')).toBeVisible();
  expect(host.providerCalls).toHaveLength(1);
  expect(host.unexpected).toEqual([]);
});


test('unconfirmed save becomes still saving and can be downloaded without another generation', async ({ page, context }) => {
  await page.clock.install();
  const host = await installHost({ page, context });
  await host.load();
  await page.evaluate(() => { host.holdUploads = true; host.context.chat[0].mes = 'A quiet forest'; });
  await page.locator('.cig_message_gen').click();
  const row = rows(page);
  await expect(row).toHaveAttribute('data-state', 'saving');
  await page.clock.fastForward(16000);
  await expect(row).toHaveAttribute('data-state', 'save-indeterminate');
  await expect(row).toContainText('Still saving');
  await expect(button(row, 'Download')).toBeVisible();
  await expect(button(row, 'Cancel')).toBeHidden();
  await expect(button(row, 'Save again')).toBeHidden();
  await expect(button(row, 'Retry')).toBeHidden();
  expect(host.providerCalls).toHaveLength(1);
  await page.evaluate(() => host.releaseUploads.forEach(resolve => resolve()));
  await expect(row).toHaveAttribute('data-state', 'completed');
  expect(host.providerCalls).toHaveLength(1);
});

test('changed target saves the result to gallery without attaching it or generating again', async ({ page, context }) => {
  let release;
  const host = await installHost({ page, context, providerHandler: async route => {
    await new Promise(resolve => { release = resolve; });
    await route.fulfill({ json: imageResponse });
  } });
  await host.load();
  await page.evaluate(() => { host.context.chat[0].mes = 'The original message'; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await page.evaluate(() => { host.context.chat[0].mes = 'The changed message'; });
  release();
  const row = rows(page);
  await expect(row).toHaveAttribute('data-state', 'saved-to-gallery');
  await expect(row).toContainText('saved to the gallery');
  await expect(button(row, 'Retry')).toBeHidden();
  expect(await page.evaluate(() => host.media.length)).toBe(0);
  expect(host.providerCalls).toHaveLength(1);
});


for (const width of [375, 1024]) {
 test(`one timer and image-specific Details stay below the image at ${width}px`, async ({page,context}) => {
  await page.setViewportSize({width,height:900});
  const releases=[];
  const host=await installHost({page,context,providerHandler:async route=>{
   await new Promise(resolve=>releases.push(resolve));
   await route.fulfill({json:imageResponse});
  }});
  await host.load();
  await page.addStyleTag({content:'.mes { display:flex; width:100%; } .mes_block { flex:1; min-width:0; }'});
  await page.evaluate(()=>{
   host.context.chat[0].mes='A quiet forest with a silver river';
   const mes=document.querySelector('.mes');
   const block=document.createElement('div'); block.className='mes_block';
   block.append(mes.querySelector('.mes_text'),mes.querySelector('.extraMesButtons'));
   mes.append(block);
  });
  await page.locator('.cig_message_gen').click();
  const rows=page.locator('.mes_block > .cig-run');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Generating');
  await expect(rows.first().locator('.cig-run-elapsed')).not.toHaveText('');
  const initialElapsed=await rows.first().locator('.cig-run-elapsed').textContent();
  await expect(rows.first().locator('.cig-run-elapsed')).not.toHaveText(initialElapsed);
  await expect(rows.first().getByRole('button',{name:'Details',exact:true})).toBeHidden();
  await expect.poll(()=>releases.length).toBe(1);
  await page.evaluate(()=>{
   const image=document.createElement('div');image.id='host-generated-image';
   image.style.height='100px';image.textContent='Host image';
   document.querySelector('.mes_block').append(image);
  });
  releases[0]();
  await expect(rows.first()).toContainText('Completed');
  await expect(rows.first().getByRole('button',{name:'Details',exact:true})).toBeVisible();
  await page.locator('.cig_message_gen').click();
  await expect(rows).toHaveCount(1);
  await expect(rows.last()).toContainText('Generating');
  await expect.poll(()=>releases.length).toBe(2);
  const imageBox=await page.locator('#host-generated-image').boundingBox();
  const first=await rows.first().boundingBox();
  expect(first.y).toBeGreaterThanOrEqual(imageBox.y+imageBox.height);
  expect(first.width).toBeCloseTo(imageBox.width,0);
  releases[1]();
  await expect(rows.last()).toContainText('Completed');
  await expect(rows).toHaveCount(1);
  await page.evaluate(async()=>{host.context.chat[0].extra.media_index=0;await host.emit('character_rendered',0);});
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button',{name:'Details',exact:true}).click();
  await expect(page.locator('dialog.cig-request-details')).toBeVisible();
  await page.locator('[data-details=close]').click();
  expect(host.providerCalls).toHaveLength(2);
  expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
 });
}
