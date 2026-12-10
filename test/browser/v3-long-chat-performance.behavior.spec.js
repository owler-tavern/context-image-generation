import { test, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { installHost, imageResponse } from './host-fixture.js';

// Source interception is test-only: the real index entrypoint and timer execute unchanged.
const prefix = '/scripts/extensions/third-party/context-image-generation/';
const output = process.env.CIG_PERFORMANCE_DIR || 'scratch/v3-validation/performance';
const summarize = values => {
  const sorted = [...values].sort((a,b) => a-b);
  return { count:sorted.length, median:sorted[Math.floor(sorted.length/2)] ?? null,
    p95:sorted[Math.max(0, Math.ceil(sorted.length*.95)-1)] ?? null,
    min:sorted[0] ?? null, max:sorted.at(-1) ?? null };
};

for (const size of [500, 1000]) {
  test(`long chat ${size}: active ticks, persisted records, and extension row coexistence`, async ({ page, context, browser }, testInfo) => {
    test.setTimeout(60000);
    let release;
    const gate = new Promise(resolve => { release=resolve; });
    const fixture = await installHost({page,context,providerHandler:async route => {
      await gate;
      await route.fulfill({json:imageResponse}).catch(()=>{});
    }});
    const source = await readFile('index.js','utf8');
    expect(source.match(/function renderGenerationRuns\(\) \{/g)).toHaveLength(1);
    await page.route(`**${prefix}index.js`, route => route.fulfill({contentType:'text/javascript',body:
      source.replace('function renderGenerationRuns() {','function renderGenerationRunsMeasuredBody() {') + `
      function renderGenerationRuns() {
        const start=performance.now();
        try { return renderGenerationRunsMeasuredBody(); }
        finally { if(window.cigPerf) window.cigPerf.samples.push({phase:window.cigPerf.phase,ms:performance.now()-start}); }
      }
    `}));
    try {
      await fixture.load();
      await page.evaluate(size => {
        document.querySelector('.mes').remove();
        const chat=document.createElement('main');chat.id='chat';document.body.append(chat);
        host.context.chat=Array.from({length:size},(_,i)=>({mes:`Forest scene ${i}`,is_user:false,name:'Character',send_date:'2026-12-10',
          ...(i>0 && i<=50 ? {extra:{media_index:0,media:[{url:`/persisted/context-image-generation/${i}.png`,type:'image',cig_owner:'context-image-generation',cig_artifact_id:`persisted-${i}`,cig_generation_record:{schema:1,artifactId:`persisted-${i}`,scene:`Forest scene ${i}`,references:{used:[],omitted:[]}}}]}} : {})}));
        chat.innerHTML=host.context.chat.map((message,i)=>`<div class="mes" mesid="${i}"><div class="mes_block"><div class="mes_text">${message.mes}</div><div class="extraMesButtons"></div></div></div>`).join('');
        window.cigPerf={samples:[],phase:'setup',mutations:[],frames:[]};
      },size);
      await page.evaluate(()=>host.emit('character_rendered',0));
      await expect(page.locator('.cig-run[data-run-id^="message:"]')).toHaveCount(50);
      await page.locator('.mes[mesid="0"] .cig_message_gen').click();
      await expect.poll(()=>fixture.providerCalls.length).toBe(1);
      await expect(page.locator('.mes[mesid="0"] .cig-run')).toHaveAttribute('data-state','generating');
      await page.evaluate(()=>{
        cigPerf.samples=[];cigPerf.phase='native-tick';
        cigPerf.row=document.querySelector('.mes[mesid="0"] .cig-run');
        cigPerf.control=cigPerf.row.querySelector('button:not([hidden])');cigPerf.control.focus();
        cigPerf.top=cigPerf.row.getBoundingClientRect().top;
        cigPerf.observer=new MutationObserver(records=>cigPerf.mutations.push(...records.map(r=>({phase:cigPerf.phase,type:r.type,attribute:r.attributeName,added:r.addedNodes.length,removed:r.removedNodes.length,rowAdded:[...r.addedNodes].filter(n=>n.matches?.('.cig-run')).length,rowRemoved:[...r.removedNodes].filter(n=>n.matches?.('.cig-run')).length}))));
        cigPerf.observer.observe(document.querySelector('#chat'),{subtree:true,attributes:true,childList:true,characterData:true});
      });
      await expect.poll(()=>page.evaluate(()=>cigPerf.samples.filter(x=>x.phase==='native-tick').length),{timeout:15000}).toBeGreaterThanOrEqual(8);
      const nativeStability=await page.evaluate(()=>({sameRow:document.querySelector('.mes[mesid="0"] .cig-run')===cigPerf.row,focused:document.activeElement===cigPerf.control,topBefore:cigPerf.top,topAfter:cigPerf.row.getBoundingClientRect().top}));
      expect(nativeStability.sameRow).toBe(true);expect(nativeStability.focused).toBe(true);expect(nativeStability.topAfter).toBe(nativeStability.topBefore);
      await page.evaluate(async()=>{
        cigPerf.phase='host-rerender';
        for(let i=0;i<20;i++) await host.emit('character_rendered',i%2);
      });
      const coexistence = await page.evaluate(async()=>{
        cigPerf.phase='coexistence';
        const block=document.querySelector('.mes[mesid="0"] .mes_block');
        const row=block.querySelector('.cig-run'); const control=row.querySelector('button:not([hidden])');
        control.focus();const focusedBefore=document.activeElement===control;
        const extension=document.createElement('button');extension.textContent='Other extension action';extension.className='other-extension';block.append(extension);
        const orderBefore=[...block.children].map(n=>n.className);
        const topBefore=row.getBoundingClientRect().top;
        let focusouts=0;control.addEventListener('blur',()=>focusouts++);
        await host.emit('character_rendered',0);
        const orderAfter=[...block.children].map(n=>n.className);
        const immediate={focusedBefore,focusedAfter:document.activeElement===control,focusouts,sameRow:block.querySelector('.cig-run')===row,otherExtensionConnected:extension.isConnected,orderBefore,orderAfter,topBefore,topAfter:row.getBoundingClientRect().top};
        for(let i=0;i<6;i++) { await new Promise(requestAnimationFrame);cigPerf.frames.push({connected:row.isConnected,visible:row.getBoundingClientRect().height>0,focused:document.activeElement===control}); }
        cigPerf.phase='settle'; return immediate;
      });
      expect(coexistence.sameRow).toBe(true);
      expect(coexistence.focusedBefore).toBe(true);
      expect(coexistence.otherExtensionConnected).toBe(true);
      await expect(page.locator('.cig-run')).toHaveCount(51);
      expect(fixture.providerCalls).toHaveLength(1);
      const raw=await page.evaluate(()=>{cigPerf.observer.disconnect();return {samples:cigPerf.samples,mutations:cigPerf.mutations,frames:cigPerf.frames};});
      const phases=Object.fromEntries(['native-tick','host-rerender','coexistence'].map(phase=>{
        const mutations=raw.mutations.filter(m=>m.phase===phase);
        return [phase,{durationMs:summarize(raw.samples.filter(x=>x.phase===phase).map(x=>x.ms)),mutationRecords:mutations.length,
          attributes:mutations.filter(x=>x.type==='attributes').length,childList:mutations.filter(x=>x.type==='childList').length,
          rowsAdded:mutations.reduce((n,x)=>n+x.rowAdded,0),rowsRemoved:mutations.reduce((n,x)=>n+x.rowRemoved,0)}];
      }));
      const report={size,persistedRecords:50,providerCalls:fixture.providerCalls.length,environment:{node:process.version,platform:os.platform(),release:os.release(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,browser:browser.version(),viewport:page.viewportSize(),workers:testInfo.config.workers},phases,nativeStability,coexistence,frames:raw.frames,raw};
      await mkdir(output,{recursive:true});
      await writeFile(path.join(output,`long-chat-${size}.json`),JSON.stringify(report,null,2));
      await testInfo.attach(`long-chat-${size}`,{body:Buffer.from(JSON.stringify(report,null,2)),contentType:'application/json'});
      // Optional intentionally failing reproduction, run only into scratch evidence output.
      if(process.env.CIG_ASSERT_ROW_FOCUS==='1') expect(coexistence.focusedAfter,'Focused run control survives another extension appending a sibling').toBe(true);
      expect(fixture.errors).toEqual([]);expect(fixture.unexpected).toEqual([]);
      await page.locator('.mes[mesid="0"] .cig-run').getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(page.locator('.mes[mesid="0"] .cig-run')).toHaveAttribute('data-state','cancelled');
      expect(fixture.providerCalls).toHaveLength(1);
    } finally {release();}
  });
}
