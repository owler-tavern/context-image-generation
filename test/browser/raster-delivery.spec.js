import { JPEG_BASE64, WEBP_BASE64 } from '../fixtures/raster-images.mjs';
import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

for (const [type, encoded, extension] of [['image/jpeg', JPEG_BASE64, 'jpg'], ['image/webp', WEBP_BASE64, 'webp']]) {
  for (const entry of ['wand', 'slash']) {
    test(`${entry} saves detected ${type} with the correct file type and Gallery metadata`, async ({ page, context }) => {
      const host = await installHost({ page, context, initialSettings: { extra_story_tools: { schema: 1, enabled: true, gallery: true } },
        providerHandler: route => route.fulfill({ json: { responseContent: { parts: [{ inlineData: { data: encoded, mimeType: 'image/png' } }] } } }),
      });
      await host.load();
      if (entry === 'wand') {
        await page.evaluate(() => { host.context.chat[0].mes = 'A quiet scene'; });
        await page.locator('.cig_message_gen').click();
      } else {
        await expect.poll(() => page.evaluate(() => host.commands.map(command => command.name))).toContain('proimagine');
        const result = await page.evaluate(() => host.commands.find(command => command.name === 'proimagine').callback({}, 'A quiet scene'));
        expect(result).toMatch(new RegExp(`^data:${type};base64,`));
      }
      await expect.poll(() => page.evaluate(() => host.settings['context-image-generation'].gallery?.length || 0)).toBe(1);
      const persisted = await page.evaluate(() => ({
        extensions: host.uploads.map(args => args[3]),
        gallery: host.settings['context-image-generation'].gallery.map(item => ({ mime: item.mimeType, url: item.url, sourceMime: item.sourceMetadata?.mimeType })),
        attached: host.context.chat[0].extra?.media?.[0]?.url,
      }));
      expect(persisted.extensions).toEqual([extension]);
      expect(persisted.gallery).toEqual([{ mime: type, url: `/fake/image.${extension}`, sourceMime: type }]);
      if (entry === 'wand') expect(persisted.attached).toBe(`/fake/image.${extension}`);
      expect(host.providerCalls).toHaveLength(1);
      expect(host.unexpected).toEqual([]);
      expect(host.errors).toEqual([]);
    });
  }
}

test('a truncated provider response never reaches the upload or Gallery', async ({ page, context }) => {
  const host = await installHost({
    page, context,
    providerHandler: route => route.fulfill({ json: {
      responseContent: { parts: [{ inlineData: { data: 'iVBORw0KGgo=', mimeType: 'image/png' } }] },
    } }),
  });
  await host.load();
  await page.evaluate(() => { host.context.chat[0].mes = 'A quiet scene'; });
  await page.locator('.cig_message_gen').click();
  await expect(page.locator('.mes .cig-run')).toHaveAttribute('data-state', 'failed');
  const persisted = await page.evaluate(() => ({
    uploads: host.uploads.length,
    gallery: host.settings['context-image-generation'].gallery.length,
    media: host.context.chat[0].extra?.media?.length || 0,
  }));
  expect(persisted).toEqual({ uploads: 0, gallery: 0, media: 0 });
  expect(host.providerCalls).toHaveLength(1);
  expect(host.unexpected).toEqual([]);
});
