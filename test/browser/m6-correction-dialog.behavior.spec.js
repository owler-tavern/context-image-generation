import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';
const ui = page => page.locator('dialog.cig-correction-dialog').last();
const field = (page, name) => ui(page).locator(`[data-correction="${name}"]`);
async function setup(page, context, options = {}) {
  const host = await installHost({page, context}); await host.load();
  await page.evaluate(async options => {
    const {createCorrectionDialog} = await import('/scripts/extensions/third-party/context-image-generation/lib/ui/correction-dialog.js');
    window.correctionCalls = []; window.fallbackCalls = 0; window.originToken = {};
    window.correction = createCorrectionDialog({onSubmit: value => { window.correctionSignal = value.signal; correctionCalls.push({ originId: value.originId === originToken, change: value.change, useSource: value.useSource }); return new Promise((resolve, reject) => { window.finishCorrection = resolve; window.failCorrection = reject; }); }, onGenerateCurrent: value => { fallbackCalls++; window.fallbackOriginMatches = value.originId === originToken; }});
    correction.open({originId: originToken, ...options});
  }, options);
  return host;
}
test('validation, explicit consent and synchronous duplicate protection', async ({page, context}) => {
  const host = await setup(page, context, {hasScene:true, canUseSource:true});
  await expect(field(page,'source')).not.toBeChecked(); await field(page,'submit').click();
  await expect(field(page,'error')).toContainText('Describe');
  await field(page,'change').fill('Change the sky'); await field(page,'source').check();
  await page.evaluate(() => { const form = [...document.querySelectorAll('.cig-correction-dialog form')].at(-1); form.requestSubmit(); form.requestSubmit(); });
  expect(await page.evaluate(() => correctionCalls)).toEqual([{originId:true, change:'Change the sky', useSource:true}]);
  await expect(field(page,'submit')).toBeDisabled(); await page.evaluate(() => finishCorrection()); await expect(ui(page)).not.toBeVisible();
  expect(host.providerCalls).toEqual([]); expect(host.errors).toEqual([]);
});
test('text only and legacy fallback remain explicit', async ({page, context}) => {
  await setup(page, context, {hasScene:true}); await expect(field(page,'source')).toBeDisabled();
  await expect(field(page,'source-help')).toContainText('text only'); await field(page,'cancel').click();
  await page.evaluate(() => correction.open({originId:originToken, canGenerateCurrent:true}));
  await expect(field(page,'submit')).toBeHidden(); await field(page,'fallback').click();
  expect(await page.evaluate(() => [fallbackCalls, correctionCalls.length, fallbackOriginMatches])).toEqual([1,0,true]);
  await page.evaluate(() => correction.open({originId:originToken})); await expect(field(page,'fallback')).toBeHidden();
  await expect(field(page,'source-help')).toContainText('original message');
});
test('source-only correction requires consent and failures are sanitized', async ({page, context}) => {
  await setup(page, context, {canUseSource:true}); await field(page,'change').fill('Brighter'); await field(page,'submit').click();
  await expect(field(page,'error')).toContainText('reference'); await field(page,'source').check(); await field(page,'submit').click();
  await page.evaluate(() => failCorrection(new Error('private provider details'))); await expect(field(page,'error')).toHaveText('Could not generate the image. Please try again.');
});
test('keyboard and native close restore focus and do not submit', async ({page, context}) => {
  await setup(page, context, {hasScene:true, canUseSource:true});
  for (let i=0;i<12;i++) { await page.keyboard.press('Tab'); expect(await ui(page).evaluate(d => d.contains(document.activeElement))).toBe(true); }
  await page.keyboard.press('Escape'); await expect(ui(page)).not.toBeVisible();
  await page.evaluate(() => { correction.open({originId:originToken,hasScene:true}); [...document.querySelectorAll('.cig-correction-dialog')].at(-1).close(); });
  await expect(ui(page)).not.toBeVisible(); expect(await page.evaluate(() => correctionCalls.length)).toBe(0);
});
for (const width of [320,768,1024,1440]) test(`controls fit at ${width}px`, async ({page, context}, testInfo) => {
  await page.setViewportSize({width,height:800}); await setup(page, context, {hasScene:true,canUseSource:true});
  await page.addStyleTag({url:'/scripts/extensions/third-party/context-image-generation/lib/ui/correction-dialog.css'});
  const sizes = await ui(page).locator('button:visible').evaluateAll(nodes => nodes.map(n => ({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height})));
  expect(sizes.every(s => s.width >= 44 && s.height >= 44)).toBe(true);
  expect(await ui(page).evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`correction-${width}.png`)});
});

test('cancel aborts pending pre-admission submission', async ({page, context}) => {
  await setup(page, context, {hasScene:true}); await field(page,'change').fill('A change'); await field(page,'submit').click();
  await field(page,'cancel').click(); expect(await page.evaluate(() => correctionSignal.aborted)).toBe(true);
});
