import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

test('host rendered-message callbacks inject one wand without generation authority', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  await page.evaluate(async () => {
    document.querySelector('.cig_message_gen').remove();
    await host.emit('character_rendered', 0);
    await host.emit('user_rendered', 0);
  });
  await expect(page.locator('.cig_message_gen')).toHaveCount(1);
  expect(host.providerCalls).toHaveLength(0);
  expect(host.errors).toEqual([]);
  expect(host.unexpected).toEqual([]);
});

test('registered slash command and aliases generate once through the real entry point', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  await expect.poll(() => page.evaluate(() => host.commands.map(c => c.name))).toContain('proimagine');
  expect(await page.evaluate(() => host.commands.find(c => c.name === 'proimagine').aliases)).toEqual(['proimg', 'geminiimg']);
  const result = await page.evaluate(() => host.commands.find(c => c.name === 'proimagine').callback({}, 'A castle by the sea'));
  expect(result).toMatch(/^data:image\/png;base64,/);
  expect(host.providerCalls).toHaveLength(1);
  expect(JSON.stringify(host.providerCalls[0])).toContain('A castle by the sea');
  expect(await page.locator('#cig_preview_image').getAttribute('src')).toBe(result);
  expect(await page.evaluate(() => [host.chatSaves, host.media.length])).toEqual([0, 0]);
  expect(host.errors).toEqual([]);
  expect(host.unexpected).toEqual([]);
});


test('startup removes legacy post-image surfaces without adding them to ordinary chat', async ({ page, context }) => {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    for (const name of ['cig_visible_canon', 'cig_scene_inspection', 'cig_continuity_shelf']) {
      const node = document.createElement('div'); node.className = name; document.querySelector('.mes').append(node);
    }
    window.legacySurfacesSeeded = true;
  }));
  const host = await installHost({ page, context });
  await host.load();
  expect(await page.evaluate(() => window.legacySurfacesSeeded)).toBe(true);
  await expect(page.locator('.cig_visible_canon, .cig_scene_inspection, .cig_continuity_shelf')).toHaveCount(0);
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});
