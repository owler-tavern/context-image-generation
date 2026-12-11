import { test, expect } from '@playwright/test';
import axe from 'axe-core';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { installHost, imageResponse } from './host-fixture.js';

const output = process.env.CIG_ACCESSIBILITY_DIR || 'scratch/v3-validation/accessibility';
const png = imageResponse.responseContent.parts[0].inlineData.data;
const gallery = [{ id:'accessibility-seed', chatId:'test-chat', timestamp:1, prompt:'A forest beside a silver river', imageData:png, mimeType:'image/png', sourceMetadata:{generationRecord:{schema:1,artifactId:'accessibility-seed',scene:'A forest beside a silver river',provider:{id:'linkapi',label:'LinkAPI'},model:{id:'gemini-2.5-flash-image',label:'Nano Banana'},references:{used:[],omitted:[]}}} }];
// Host defaults only: no application-specific layout, labels or ARIA repairs.
function hostStyles(theme) {
  const colors = theme === 'dark'
    ? { body:'#eeeeee', background:'#222222', quote:'#444444', border:'#888888', warning:'#f5b84b' }
    : { body:'#202020', background:'#ffffff', quote:'#dedede', border:'#707070', warning:'#835400' };
  return `:root { color-scheme:${theme}; --SmartThemeBodyColor:${colors.body}; --SmartThemeBlurTintColor:${colors.background}; --SmartThemeQuoteColor:${colors.quote}; --SmartThemeBorderColor:${colors.border}; --SmartThemeWarningColor:${colors.warning}; }
  body { margin:8px; font:16px Arial,sans-serif; color:var(--SmartThemeBodyColor); background:var(--SmartThemeBlurTintColor); }
  button,input,select,textarea { font:inherit; }
  .menu_button { color:var(--SmartThemeBodyColor); background:var(--SmartThemeQuoteColor); border:1px solid var(--SmartThemeBorderColor); border-radius:4px; padding:6px 10px; cursor:pointer; }
  .text_pole,select { box-sizing:border-box; color:var(--SmartThemeBodyColor); background:var(--SmartThemeBlurTintColor); border:1px solid var(--SmartThemeBorderColor); padding:6px; }
  .flex-container { display:flex; gap:8px; } .flexFlowColumn { flex-direction:column; } .flex1 { flex:1; }
  .checkbox_label { display:flex; align-items:center; gap:8px; }
  `;
}

for (const theme of ['light','dark']) for (const width of [320,390,1280]) {
  test(`${theme} ${width}px: accessibility diagnostics and modal keyboard/layout`, async ({page,context,browser}, testInfo) => {
    test.setTimeout(120000);
    await page.setViewportSize({width,height:900});
    const host = await installHost({page,context,initialSettings:{provider:'linkapi',model:'gemini-2.5-flash-image',provider_keys:{linkapi:'fixture-only'},use_avatars:false,use_previous_image:false,gallery}});
    await host.load();
    await page.evaluate(() => { document.documentElement.lang='en'; document.title='Context Image Generation isolated host fixture'; });
    await page.addStyleTag({content:hostStyles(theme)});
    await page.addScriptTag({content:axe.source});
    const scans = [];
    const prefix = `${theme}-${width}`;
    await mkdir(output,{recursive:true});
    async function scan(surface, selector, modalName) {
      const target = page.locator(selector);
      await expect(target).toBeVisible();
      if (modalName) {
        await expect(target).toHaveAccessibleName(modalName);
        for (let i=0;i<16;i++) {
          await page.keyboard.press(i<12?'Tab':'Shift+Tab');
          expect(await target.evaluate(node=>node.contains(document.activeElement)),`${surface}: modal retains keyboard focus`).toBe(true);
        }
        const box = await target.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(-1);
        expect(box.x+box.width).toBeLessThanOrEqual(width+1);
        expect(await target.evaluate(node=>node.scrollWidth<=node.clientWidth+1),`${surface}: no internal horizontal overflow`).toBe(true);
      }
      const layout = await target.evaluate(node=>({viewport:{width:innerWidth,height:innerHeight},rect:node.getBoundingClientRect().toJSON(),scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,documentScrollWidth:document.documentElement.scrollWidth,focused:{tag:document.activeElement?.tagName,id:document.activeElement?.id}}));
      const result = await page.evaluate(async selector => {
        const result=await axe.run(document.querySelector(selector),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}});
        return {testEngine:result.testEngine,url:result.url,timestamp:result.timestamp,passes:result.passes.length,inapplicable:result.inapplicable.length,violations:result.violations,incomplete:result.incomplete};
      },selector);
      const compact = entries => entries.map(rule=>({id:rule.id,impact:rule.impact,help:rule.help,helpUrl:rule.helpUrl,nodes:rule.nodes.map(node=>({target:node.target,html:node.html,failureSummary:node.failureSummary,any:node.any,all:node.all,none:node.none}))}));
      const report={surface,theme,width,selector,layout,...result,violations:compact(result.violations),incomplete:compact(result.incomplete)};
      scans.push(report);
      await writeFile(path.join(output,`${prefix}-${surface}.json`),JSON.stringify(report,null,2));
      await page.screenshot({path:path.join(output,`${prefix}-${surface}.png`),fullPage:!modalName});
    }
    for (const [tab,surface] of [['setup','settings-connection'],['preferences','settings-preferences'],['images-cast','settings-gallery']]) {
      const tabButton=page.locator(`[data-cig-tab="${tab}"]`);
      await tabButton.click();
      await expect(tabButton).toHaveAttribute('aria-selected','true');
      await scan(surface,'#cig_settings');
    }
    const selected=page.locator('[data-cig-tab="images-cast"]');
    await selected.focus();await page.keyboard.press('Home');
    await expect(page.locator('[data-cig-tab="setup"]')).toBeFocused();
    await page.locator('[data-cig-tab="images-cast"]').click();
    await page.locator('.cig_gallery_preview').first().focus();await page.keyboard.press('Enter');
    await expect(page.locator('[data-viewer="image"]')).toHaveAttribute('src',/^blob:/);
    await scan('viewer','dialog.cig-image-viewer','Image viewer');
    await page.locator('[data-viewer="details"]').click();
    await scan('details','dialog.cig-request-details',/details/i);
    await page.locator('[data-details="edit-scene"]').click();
    await expect(page.locator('[data-details="scene-draft"]')).toHaveAccessibleName(/scene/i);
    await scan('scene-editor','dialog.cig-request-details',/details/i);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.cig-request-details')).not.toBeVisible();
    await page.locator('[data-viewer="adjust"]').click();
    await expect(page.locator('[data-correction="change"]')).toHaveAccessibleName(/change/i);
    await scan('correction','dialog.cig-correction-dialog',/adjust|correct/i);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.cig-correction-dialog')).not.toBeVisible();
    await page.locator('[data-viewer="close"]').click();
    await expect(page.locator('.cig_gallery_preview').first()).toBeFocused();
    await page.locator('#cig_clear_gallery').click();
    await expect(page.locator('dialog.cig-gallery-clear-confirmation').getByRole('button',{name:'Cancel',exact:true})).toBeFocused();
    await scan('gallery-clear','dialog.cig-gallery-clear-confirmation',/clear.*gallery/i);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.cig-gallery-clear-confirmation')).not.toBeVisible();
    await expect(page.locator('#cig_clear_gallery')).toBeFocused();
    expect(host.providerCalls).toHaveLength(0);expect(host.errors).toEqual([]);expect(host.unexpected).toEqual([]);
    const summary={theme,width,browser:browser.version(),node:process.version,axeVersion:axe.version,scope:'Simulated host themes; not native-host or screen-reader acceptance',surfaces:scans.map(scan=>({surface:scan.surface,violations:scan.violations.map(rule=>({id:rule.id,impact:rule.impact,targets:rule.nodes.map(node=>node.target)})),incomplete:scan.incomplete.map(rule=>({id:rule.id,targets:rule.nodes.map(node=>node.target)})),layout:scan.layout}))};
    await writeFile(path.join(output,`${prefix}-summary.json`),JSON.stringify(summary,null,2));
    await testInfo.attach('accessibility-summary',{body:Buffer.from(JSON.stringify(summary,null,2)),contentType:'application/json'});
    // Opt-in failing acceptance probe: diagnostics never imply a clean compliance gate.
    if(process.env.CIG_ASSERT_AXE_CLEAN==='1') expect(scans.flatMap(scan=>[...scan.violations.map(rule=>`${scan.surface}: violation ${rule.id}`),...scan.incomplete.map(rule=>`${scan.surface}: incomplete ${rule.id}`)])).toEqual([]);
  });
}
