import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

for (const width of [320, 768, 1024, 1440]) {
  test(`recovery controls fit and support keyboard at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    const host = await installHost({ page, context });
    await host.load();
    await page.evaluate(() => { host.failUploads = true; host.context.chat[0].mes = 'A quiet forest'; });
    await page.locator('.cig_message_gen').click();
    const panel = page.locator('#cig_pending_images');
    await expect(panel).toBeVisible();
    const save = panel.locator('.cig_recovery_save');
    await expect(save).toBeEnabled();
    await panel.scrollIntoViewIfNeeded();
    for (const control of await panel.locator('button').all()) {
      const box = await control.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await save.focus();
    await expect(save).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(panel.locator('.cig_recovery_download')).toBeFocused();
    expect(host.providerCalls).toHaveLength(1);
    expect(host.unexpected).toEqual([]);
    if (width === 320 && process.env.CIG_REVIEW_SCREENSHOT) await panel.screenshot({ path: process.env.CIG_REVIEW_SCREENSHOT });
  });
}
