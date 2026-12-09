import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

test('renders hostile notification text literally without changing host Toastr', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  const message = `<img src=x onerror="window.attacked=1"> & <b>hello</b> ' "`;
  const title = `<svg onload="window.attacked=2"></svg> & <i>title</i>`;
  await page.evaluate(async ({ message, title }) => {
    const { createTextNotifications } = await import('/scripts/extensions/third-party/context-image-generation/lib/ui/text-notifications.js');
    window.attacked = 0;
    createTextNotifications(window.toastr).error(message, title, { escapeHtml: false, timeOut: 0 });
    window.toastr.info('<b id="host-toast">host markup</b>', '', { timeOut: 0 });
  }, { message, title });
  const toast = page.locator('.toast-error');
  await expect(toast.locator('.toast-message')).toHaveText(message);
  await expect(toast.locator('.toast-title')).toHaveText(title);
  await expect(toast.locator('img, svg, b, i')).toHaveCount(0);
  await expect(page.locator('#host-toast')).toHaveText('host markup');
  expect(await page.evaluate(() => window.attacked)).toBe(0);
  expect(host.unexpected).toEqual([]);
});
