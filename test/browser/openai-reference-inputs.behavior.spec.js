import { test, expect } from '@playwright/test';
import { imageResponse, installHost } from './host-fixture.js';

const model = 'gpt-image-2.6-flare-h';
const png = Buffer.from(imageResponse.responseContent.parts[0].inlineData.data, 'base64');
const initialSettings = {
  provider: 'linkapi', model, aspect_ratio: '4:3', use_avatars: false, use_previous_image: false,
  provider_keys: { linkapi: 'fictional-reference-key' },
  model_records: { linkapi: [{ id: model, providerId: 'linkapi', transportId: 'openAiImages', source: { kind: 'manual' },
    routeEvidence: { state: 'configured', source: 'user-configured-protocol', observedAt: '2026-12-13T00:00:00.000Z', protocol: 'openai-images', requestShapeRevision: 'openai-images-v1' } }] },
};

for (const outcome of ['references', 'text-only', 'rejected', 'unavailable']) {
  test(`unverified LinkAPI avatar references: ${outcome}`, async ({ page, context }, testInfo) => {
    const host = await installHost({ page, context, personaAvatar: 'user.png', initialSettings });
    await page.route('https://linkapi.ai/v1/models', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { data: [{ id: model }] } }));
    let avatarReads = 0;
    await page.route(/\/(?:characters|User%20Avatars)\//u, route => {
      avatarReads++;
      return outcome === 'unavailable' ? route.fulfill({ status: 404, body: 'Missing' }) : route.fulfill({ body: png, contentType: 'image/png' });
    });
    const calls = [];
    await page.route('https://linkapi.ai/v1/images/*', async route => {
      const request = route.request();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (request.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 });
      calls.push({ url: request.url(), type: request.headers()['content-type'], body: request.postDataBuffer() });
      return outcome === 'rejected'
        ? route.fulfill({ headers, status: 400, json: { error: { message: 'Reference images not supported by fixture' } } })
        : route.fulfill({ headers, json: { data: [{ b64_json: png.toString('base64') }] } });
    });
    await host.load();
    await page.getByRole('tab', { name: 'Preferences', exact: true }).click();
    const avatars = page.locator('#cig_use_avatars');
    await expect(avatars).toBeEnabled();
    await expect(page.locator('#cig_reference_capability_note')).toContainText('unverified');
    await avatars.check();
    if (outcome === 'text-only') await avatars.uncheck();
    if (outcome === 'references') await page.screenshot({ path: testInfo.outputPath('unverified-avatar-option.png'), fullPage: true });
    await page.evaluate(() => { host.context.chat[0] = { mes: 'Two characters walk along a torchlit corridor.', is_user: false, name: 'Character' }; });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => calls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    const useImages = outcome === 'references' || outcome === 'rejected';
    expect(calls[0].url).toBe(`https://linkapi.ai/v1/images/${useImages ? 'edits' : 'generations'}`);
    if (useImages) {
      const form = await new Request(calls[0].url, { method: 'POST', headers: { 'content-type': calls[0].type }, body: calls[0].body }).formData();
      expect(form.get('model')).toBe(model);
      expect(form.get('prompt')).toContain('torchlit corridor');
      expect(form.get('prompt')).toContain('4:3');
      const files = form.getAll('image[]');
      expect(files).toHaveLength(2);
      for (const file of files) expect(Buffer.from(await file.arrayBuffer())).toEqual(png);
      expect(avatarReads).toBe(2);
    } else {
      expect(calls[0].type).toContain('application/json');
      expect(JSON.parse(calls[0].body).model).toBe(model);
      expect(avatarReads).toBe(outcome === 'unavailable' ? 2 : 0);
    }
    const evidence = await page.evaluate(model => host.settings['context-image-generation'].model_records.linkapi.find(entry => entry.id === model).capabilities.referenceImages.state, model);
    expect(evidence).toBe('unknown');
    expect(calls).toHaveLength(1);
    if (outcome === 'rejected') expect(await page.evaluate(() => host.notices.some(([level]) => level === 'error'))).toBe(true);
    else await expect.poll(() => page.evaluate(() => host.uploads.length)).toBe(1);
    expect(host.unexpected).toEqual([]);
  });
}

test('known unsupported LinkAPI model keeps avatar references disabled', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: { provider: 'linkapi', model: 'gpt-image-2-c', provider_keys: { linkapi: 'fictional-reference-key' } } });
  await page.route('https://linkapi.ai/v1/models', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { data: [] } }));
  await host.load();
  await page.getByRole('tab', { name: 'Preferences', exact: true }).click();
  await expect(page.locator('#cig_use_avatars')).toBeDisabled();
  expect(host.providerCalls).toEqual([]);
  expect(host.unexpected).toEqual([]);
});
