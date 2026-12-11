import { PNG_BASE64 } from '../fixtures/raster-images.mjs';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const png = Buffer.from(PNG_BASE64, 'base64');

async function installDownloads({ page, context }) {
  const requests = [], unexpected = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.addCookies([{ name: 'host_session', value: 'fixture-session', url: 'https://app.example.com', secure: true, httpOnly: true }]);
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://app.example.com') { unexpected.push(url.href); return route.abort(); }
    if (url.pathname === '/chat/private') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Download test</title>' });
    if (url.pathname.startsWith('/lib/providers/') && url.pathname.endsWith('.js')) {
      return route.fulfill({ contentType: 'text/javascript', body: await readFile(path.join(process.cwd(), url.pathname.slice(1))) });
    }
    requests.push({ path: url.pathname, headers: await route.request().allHeaders() });
    if (url.pathname === '/image.png') return route.fulfill({ contentType: 'image/png', body: png });
    if (url.pathname === '/redirect') return route.fulfill({ status: 302, headers: { location: 'https://127.0.0.1/private' }, body: '' });
    unexpected.push(url.href); return route.abort();
  });
  await page.goto('https://app.example.com/chat/private?context=fixture');
  return { requests, unexpected, errors };
}

test('real browser image fetch omits even same-origin cookies and referrer', async ({ page, context }) => {
  const host = await installDownloads({ page, context });
  expect((await context.cookies()).some(cookie => cookie.name === 'host_session')).toBe(true);
  const result = await page.evaluate(async () => {
    const { downloadImageData } = await import('/lib/providers/safe-image-download.js');
    return downloadImageData('https://app.example.com/image.png');
  });
  expect(result.mimeType).toBe('image/png');
  expect(result.bytes).toBe(png.length);
  expect(host.requests).toHaveLength(1);
  expect(host.requests[0].headers.cookie).toBeUndefined();
  expect(host.requests[0].headers.referer).toBeUndefined();
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

test('real browser opaque manual redirect cannot trigger a private destination request', async ({ page, context }) => {
  const host = await installDownloads({ page, context });
  const message = await page.evaluate(async () => {
    const { downloadImageData } = await import('/lib/providers/safe-image-download.js');
    try { await downloadImageData('https://app.example.com/redirect'); return 'unexpected success'; }
    catch (error) { return error.message; }
  });
  expect(message).toBe('Image redirect destination could not be validated.');
  expect(host.requests.map(request => request.path)).toEqual(['/redirect']);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});
