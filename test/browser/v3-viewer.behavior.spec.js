import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const png = imageResponse.responseContent.parts[0].inlineData.data;
const item = (id, extra = {}) => ({ id, prompt:id, timestamp:1, imageData:png, mimeType:'image/png', ...extra });
const dialog = page => page.locator('dialog.cig-image-viewer');
const control = (page, name) => dialog(page).locator(`[data-viewer="${name}"]`);
async function setup(page, context, items) {
  const host = await installHost({ page, context, initialSettings:{ gallery:items } });
  await host.load();
  await page.locator('[data-cig-tab="images-cast"]').click();
  return host;
}
async function open(page, index = 0) {
  await page.locator('.cig_gallery_preview').nth(index).focus(); await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
}
function clean(host) {
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
}

test('empty Gallery has no viewer action', async ({page, context}) => {
  const host = await setup(page, context, []);
  await expect(page.locator('.cig_gallery_preview')).toHaveCount(0);
  await expect(dialog(page)).not.toBeVisible();
  clean(host);
});

test('single image supports zoom, fit, download, keyboard close and focus restoration', async ({page, context}) => {
  const host = await setup(page, context, [item('Only image')]);
  const opener = page.locator('.cig_gallery_preview');
  await open(page);
  await expect(control(page, 'prompt')).toContainText('Only image');
  await expect(control(page, 'previous')).toBeDisabled();
  await expect(control(page, 'next')).toBeDisabled();
  await control(page, 'zoom-in').click();
  await control(page, 'zoom-out').click();
  await control(page, 'fit').click();
  await control(page, 'reset').click();
  const download = page.waitForEvent('download');
  await control(page, 'download').click();
  expect((await download).suggestedFilename()).toMatch(/\.(png|jpg|jpeg|webp|gif|avif)$/i);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible();
  await expect(opener).toBeFocused();
  await opener.focus(); await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await control(page, 'close').click();
  await expect(opener).toBeFocused();
  clean(host);
});

test('Gallery navigation uses buttons and arrow keys with hostile prompt as text', async ({page, context}) => {
  const hostile = '<img src=x onerror="window.viewerPwned=1">' + ' long prompt '.repeat(200);
  const host = await setup(page, context, [item('First'), item('Second', {prompt:hostile}), item('Third')]);
  await open(page);
  await control(page, 'next').click();
  await expect(control(page, 'prompt').locator('p')).toHaveText(hostile);
  expect(await page.evaluate(() => window.viewerPwned)).toBeUndefined();
  await expect(control(page, 'prompt').locator('img')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(control(page, 'prompt')).toContainText('Third');
  await page.keyboard.press('ArrowLeft');
  await expect(control(page, 'prompt').locator('p')).toHaveText(hostile);
  await control(page, 'previous').click();
  await expect(control(page, 'prompt')).toContainText('First');
  await control(page, 'close').click();
  clean(host);
});

test('invalid and active-content sources do not fetch unsafe paths or display active content', async ({page, context}) => {
  const host = await installHost({page, context, initialSettings:{gallery:[
    item('missing', {imageData:undefined, url:'/user/images/missing.png'}),
    item('unsafe', {imageData:undefined, url:'/api/private.png'}),
    item('external', {imageData:undefined, url:'https://evil.test/image.png'}),
    item('active', {imageData:undefined, url:'/user/images/active.svg'})
  ]}});
  const forbidden=[];
  await page.route('**/api/private.png', route => { forbidden.push(route.request().url()); return route.abort(); });
  await page.route('https://evil.test/**', route => { forbidden.push(route.request().url()); return route.abort(); });
  await page.route('**/user/images/active.svg', route => route.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg"><script>window.viewerPwned=1</script></svg>'}));
  await page.route('**/user/images/missing.png', route => route.fulfill({status:404, body:'missing'}));
  await host.load(); await page.locator('[data-cig-tab="images-cast"]').click();
  await open(page);
  for (let i=0;i<4;i++) {
    await expect(control(page,'status')).toHaveText('Could not load this image.');
    await expect(control(page,'image')).not.toHaveAttribute('src', /^https?:/);
    if (i<3) await control(page,'next').click();
  }
  expect(forbidden).toEqual([]);
  await control(page,'close').click();
  expect(host.providerCalls).toHaveLength(0); expect(host.unexpected).toEqual([]);
  expect(host.errors.every(error => error.includes('404 (Not Found)'))).toBe(true);
});

for (const width of [320,768,1024,1440]) test(`viewer fits ${width}px viewport with visible touch controls`, async ({page, context}, testInfo) => {
  await page.setViewportSize({width,height:800});
  const host = await setup(page, context, [item('Responsive image')]);
  await open(page);
  await expect(control(page,'close')).toBeVisible();
  await expect(control(page,'zoom-in')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`viewer-${width}.png`)});
  await control(page,'close').click();
  clean(host);
});



test('removing an earlier tile preserves the remaining preview association', async ({page, context}) => {
  const host = await setup(page, context, [item('First'), item('Second')]);
  await page.locator('.cig_gallery_preview').nth(1).click();
  await expect(control(page,'prompt')).toContainText('Second');
  await control(page,'close').click();
  await page.locator('.cig_gallery_delete').first().click();
  await expect(page.locator('.cig_gallery_preview')).toHaveCount(1);
  await page.locator('.cig_gallery_preview').click();
  await expect(control(page,'prompt')).toContainText('Second');
  await control(page,'close').click(); clean(host);
});

test('late image read cannot overwrite a newer navigation', async ({page, context}) => {
  const host = await installHost({page, context, initialSettings:{gallery:[item('Slow', {imageData:undefined,url:'/user/images/slow.png'}),item('Fast')]}});
  let release; const hold = new Promise(resolve => { release=resolve; });
  let started; const requested = new Promise(resolve => { started=resolve; });
  await page.route('**/user/images/slow.png', async route => { started(); await hold; try { await route.fulfill({contentType:'image/png',body:Buffer.from(png,'base64')}); } catch {} });
  try {
    await host.load(); await page.locator('[data-cig-tab="images-cast"]').click();
    await open(page); await requested; await control(page,'next').click();
    await expect(control(page,'prompt')).toContainText('Fast');
    await expect(control(page,'download')).toBeEnabled(); release();
    await expect(control(page,'prompt')).toContainText('Fast');
    await control(page,'close').click(); clean(host);
  } finally { release(); }
});

test('nested host modal capture listener does not close host and scroll is restored', async ({page, context}) => {
  const host = await setup(page, context, [item('Nested')]);
  await page.evaluate(() => {
    const parent=document.createElement('dialog'); parent.id='host-popup';
    parent.innerHTML='<div style="height:100px;overflow:auto" id="host-scroll"><div style="height:500px"></div></div>';
    document.body.append(parent); parent.showModal();
    parent.querySelector('#host-scroll').append(document.querySelector('.cig_gallery_preview'));
    parent.querySelector('#host-scroll').scrollTop=120;
    document.addEventListener('keydown', event => { if(event.key==='Escape') { window.hostEscapeCount=(window.hostEscapeCount||0)+1; parent.close(); } }, true);
  });
  await page.locator('.cig_gallery_preview').focus();
  await page.locator('#host-scroll').evaluate(el=>el.scrollTop=120);
  await page.keyboard.press('Enter'); await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible(); await expect(page.locator('#host-popup')).toBeVisible();
  expect(await page.evaluate(() => window.hostEscapeCount || 0)).toBe(0);
  expect(await page.locator('#host-scroll').evaluate(el=>el.scrollTop)).toBe(120);
  await expect(page.locator('.cig_gallery_preview')).toBeFocused(); clean(host);
});


test('owned chat images open in one collection without changing inline selection', async ({page, context}) => {
  const host = await installHost({page, context});
  await page.route('**/user/images/*.png', route => route.fulfill({contentType:'image/png',body:Buffer.from(png,'base64')}));
  await host.load();
  await page.evaluate(async () => {
    host.context.chat[0].extra={media_index:0,media:[{url:'/user/images/first.png',cig_owner:'context-image-generation',title:'Chat first'},{url:'/user/images/other.png',title:'Other'},{url:'/user/images/last.png',cig_owner:'context-image-generation',title:'Chat last'}]};
    await host.emit('character_rendered',0);
  });
  await page.locator('.cig_view_image').click();
  await expect(control(page,'prompt')).toContainText('Chat first');
  await control(page,'next').click();
  await expect(control(page,'prompt')).toContainText('Chat last');
  expect(await page.evaluate(() => host.context.chat[0].extra.media_index)).toBe(0);
  await page.evaluate(() => host.emit('chat_changed'));
  await expect(dialog(page)).not.toBeVisible(); clean(host);
});

test('simulated pointer pinch changes scale and fit restores it', async ({page, context}) => {
  const host = await setup(page, context, [item('Pointer')]);
  await open(page); await expect(control(page,'download')).toBeEnabled();
  const image = control(page,'image');
  await control(page,'stage').evaluate(stage => {
    stage.setPointerCapture=()=>{}; stage.hasPointerCapture=()=>false;
    const send=(type,id,x,y)=>stage.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,pointerType:'touch',clientX:x,clientY:y}));
    send('pointerdown',1,100,100); send('pointerdown',2,140,100); send('pointermove',2,180,100);
  });
  await expect(image).toHaveAttribute('style', /scale\(2\)/);
  await control(page,'fit').click();
  await expect(image).toHaveAttribute('style', /scale\(1\)/);
  await control(page,'close').click(); clean(host);
});

test('wide and tall rasters fit the stage and pagehide disposes the viewer', async ({page, context}) => {
  const images = await page.evaluate(() => [[1200,200],[200,1200]].map(([w,h]) => {
    const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
    canvas.getContext('2d').fillRect(0,0,w,h); return canvas.toDataURL('image/png').split(',')[1];
  }));
  const host = await setup(page, context, [item('Wide',{imageData:images[0]}),item('Tall',{imageData:images[1]})]);
  await open(page);
  for (let i=0; i<2; i++) {
    await expect(control(page,'download')).toBeEnabled();
    const rects=await page.evaluate(() => {
      const stage=document.querySelector('[data-viewer=stage]').getBoundingClientRect();
      const img=document.querySelector('[data-viewer=image]').getBoundingClientRect();
      return {sw:stage.width,sh:stage.height,iw:img.width,ih:img.height};
    });
    expect(rects.iw).toBeLessThanOrEqual(rects.sw+1); expect(rects.ih).toBeLessThanOrEqual(rects.sh+1);
    if (!i) await control(page,'next').click();
  }
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await expect(dialog(page)).toHaveCount(0); clean(host);
});
