import { test, expect } from '@playwright/test';
import { imageResponse, installHost } from './host-fixture.js';
import { customCredentialRef } from '../../lib/providers/custom-connections.js';

const extension = 'context-image-generation';
const selected = 'gemini-2.5-flash-image';
const catalogStatus = '#cig_catalog_status';
const settings = page => page.evaluate(extension => host.settings[extension], extension);
const png = Buffer.from(imageResponse.responseContent.parts[0].inlineData.data, 'base64');

for (const provider of ['makersuite', 'linkapi']) {
  test(`${provider} refresh adds new inventory after expiry and preserves the selection across reload`, async ({ page, context }) => {
    const host = await installHost({ page, context, initialSettings: {
      provider, model: selected, ...(provider === 'linkapi' ? { provider_keys: { linkapi: 'fixture-catalog-key' } } : {}),
    } });
    const requests = [];
    let records = [{ id: 'first-catalog-model' }];
    const pattern = provider === 'makersuite' ? '**/api/backends/chat-completions/status' : 'https://linkapi.ai/v1/models';
    await page.route(pattern, route => {
      requests.push(route.request().method());
      if (provider === 'makersuite') expect(route.request().postDataJSON()).toEqual({ chat_completion_source: provider });
      return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { data: records } });
    });
    await host.load();
    await expect.poll(async () => (await settings(page)).model_records?.[provider]?.map(model => model.id)).toContain('first-catalog-model');
    expect(requests).toEqual([provider === 'makersuite' ? 'POST' : 'GET']);
    await host.load();
    expect(requests).toHaveLength(1);
    records = [{ id: 'second-catalog-model' }];
    await page.evaluate(({ extension, provider }) => {
      const saved = JSON.parse(localStorage.getItem('host-settings'));
      saved[extension].catalog_refresh[provider].lastSuccessAt = Date.now() - 25 * 60 * 60 * 1000;
      localStorage.setItem('host-settings', JSON.stringify(saved));
    }, { extension, provider });
    await host.load();
    await expect.poll(async () => (await settings(page)).model_records?.[provider]?.map(model => model.id))
      .toEqual(expect.arrayContaining(['first-catalog-model', 'second-catalog-model']));
    expect(requests).toHaveLength(2);
    await expect(page.locator('#cig_model')).toHaveValue(selected);
    records = [{ id: 'manual-refresh-model' }];
    await page.locator('#cig_model_refresh').click();
    await expect.poll(async () => (await settings(page)).model_records?.[provider]?.map(model => model.id)).toContain('manual-refresh-model');
    expect(requests).toHaveLength(3);
    expect(host.providerCalls).toEqual([]);
    expect(await page.evaluate(() => host.uploads.length)).toBe(0);
    expect(host.unexpected).toEqual([]);
  });
}

test('manual refresh coalesces with the pending startup catalog request', async ({ page, context }) => {
  const host = await installHost({ page, context });
  let requests = 0;
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/api/backends/chat-completions/status', async route => {
    requests++;
    await hold;
    return route.fulfill({ json: { data: [{ id: 'after-hold' }] } });
  });
  await page.goto('http://cig.test/');
  await expect.poll(() => requests).toBe(1);
  try { await page.locator('#cig_model_refresh').click(); } finally { release(); }
  await expect.poll(async () => (await settings(page)).model_records?.makersuite?.map(model => model.id)).toContain('after-hold');
  expect(requests).toBe(1);
  expect(host.providerCalls).toEqual([]);
});

test('a Custom API with no catalog stays manual-only and keeps its saved model', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const connection = { schema: 1, id, label: 'Manual gateway', protocol: 'openai-images',
    baseUrl: 'https://manual.example', modelsPath: '/v1/models', generationPath: '/v1/images/generations', enabled: true, credentialRef: null };
  const model = { id: 'manual-image', providerId: id, connectionId: id, source: { kind: 'manual' } };
  const host = await installHost({ page, context, initialSettings: {
    provider: id, model: model.id, custom_connections: { schema: 1, connections: { [id]: connection }, models: { [id]: [model] } },
  } });
  let requests = 0;
  await page.route('https://manual.example/v1/models', route => {
    requests++;
    return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
  });
  await host.load();
  await expect(page.locator(catalogStatus)).toContainText('does not offer a model catalog');
  await expect(page.locator('#cig_model')).toHaveValue(model.id);
  await host.load();
  expect(requests).toBe(1);
  await expect(page.locator('#cig_model')).toHaveValue(model.id);
  expect(host.providerCalls).toEqual([]);
  expect(host.unexpected).toEqual([]);
});

for (const missingSpeaker of [false, true]) {
  test(`group references prioritize speaker, active avatar, and persona${missingSpeaker ? ' with missing speaker bytes' : ''}`, async ({ page, context }) => {
    const host = await installHost({ page, context, personaAvatar: 'user.png', initialSettings: { use_avatars: true, use_previous_image: false } });
    const reads = [];
    await page.route(/\/(?:characters|User%20Avatars)\//u, route => {
      const avatar = new URL(route.request().url()).pathname.split('/').at(-1);
      reads.push(avatar);
      if (avatar === 'speaker.png' && missingSpeaker) return route.fulfill({ body: 'unavailable', contentType: 'text/plain' });
      return route.fulfill({ body: png, contentType: 'image/png' });
    });
    await host.load();
    await page.evaluate(() => {
      Object.assign(host.context, {
        groupId: 'group-1', groups: [{ id: 'group-1', members: ['other.png', 'speaker.png', 'fixture.png', 'speaker.png'] }],
        characters: [{ avatar: 'fixture.png', name: 'Active' }, { avatar: 'speaker.png', name: 'Speaker' }, { avatar: 'other.png', name: 'Other' }],
        chat: [{ mes: 'Rain taps against the windows.', is_user: false, name: 'Speaker' }],
      });
    });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    expect(reads.slice(0, 3)).toEqual(['speaker.png', 'fixture.png', 'user.png']);
    const payload = JSON.stringify(host.providerCalls[0]);
    expect(payload).toContain('Rain taps');
    expect(payload.match(/data:image\/png/gu)).toHaveLength(missingSpeaker ? 2 : 3);
    if (missingSpeaker) expect(await page.evaluate(() => host.notices.map(([, notice]) => notice))).toContainEqual(expect.stringMatching(/reference images were unavailable/iu));
    expect(host.unexpected).toEqual([]);
  });
}

test('rotating a built-in key rejects the completion for its previous credential', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: {
    provider: 'linkapi', model: selected, provider_keys: { linkapi: 'old-fixture-key' },
  } });
  const keys = [];
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('https://linkapi.ai/v1/models', async route => {
    const key = route.request().headers().authorization;
    keys.push(key);
    if (key === 'Bearer old-fixture-key') await hold;
    try {
      return await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: {
        data: [{ id: key === 'Bearer old-fixture-key' ? 'stale-catalog-model' : 'current-catalog-model' }],
      } });
    } catch (error) {
      if (key !== 'Bearer old-fixture-key') throw error;
    }
  });
  try {
    await page.goto('http://cig.test/');
    await expect.poll(() => keys).toEqual(['Bearer old-fixture-key']);
    await page.locator('#cig_edit_connection').click();
    await page.locator('#cig_connection_preset').selectOption('linkapi');
    await page.locator('#cig_provider_api_key').fill('new-fixture-key');
    await page.locator('#cig_builtin_connection_save').click();
    await expect.poll(() => keys).toEqual(['Bearer old-fixture-key', 'Bearer new-fixture-key']);
    await expect.poll(async () => (await settings(page)).model_records?.linkapi?.map(model => model.id)).toContain('current-catalog-model');
    release();
    await expect(page.locator('#cig_settings')).not.toHaveAttribute('data-cig-catalog-pending', 'true');
    expect((await settings(page)).model_records.linkapi.map(model => model.id)).not.toContain('stale-catalog-model');
    await expect(page.locator('#cig_model')).toHaveValue(selected);
    expect(host.providerCalls).toEqual([]);
  } finally {
    release();
  }
});

test('setup tabs remain keyboard navigable at desktop and phone widths', async ({ page, context }, testInfo) => {
  const host = await installHost({ page, context });
  await page.setViewportSize({ width: 1200, height: 900 });
  await host.load();
  const tabs = page.getByRole('tablist');
  const connection = page.locator('#cig_settings_tab_setup');
  const preferences = page.getByRole('tab', { name: 'Preferences' });
  const gallery = page.getByRole('tab', { name: 'Gallery' });
  await expect(tabs).toBeVisible();
  await connection.focus();
  await page.keyboard.press('ArrowRight');
  await expect(preferences).toBeFocused();
  await expect(preferences).toHaveAttribute('aria-selected', 'true');
  await page.screenshot({ path: testInfo.outputPath('desktop-preferences.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toBeFocused();
  await expect(gallery).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(preferences).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(connection).toBeFocused();
  const overflow = await page.locator('#cig_settings').evaluate(node => node.scrollWidth > node.clientWidth + 1);
  expect(overflow).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('phone-connection.png'), fullPage: true });
  expect(host.providerCalls).toEqual([]);
});

test('installed LinkAPI 3-c configuration keeps its Gemini-proxy route and avatar preferences through refresh', async ({ page, context }) => {
  const model = 'gemini-nano-banana-3-c';
  const transportId = 'sillyTavernGeminiProxy';
  const capabilityNames = ['imageGeneration', 'referenceImages', 'editing', 'multipleOutputs', 'responseFormat', 'aspectRatios', 'sizes'];
  const capabilities = Object.fromEntries(capabilityNames.map(name => [name, { state: 'unknown', source: 'heuristic', confidence: 'low' }]));
  const routeEvidence = { state: 'configured', source: 'user-configured-protocol', observedAt: '2026-12-09T17:20:12.813Z',
    protocol: 'gemini-compatible', requestShapeRevision: 'st-gemini-proxy-v1' };
  const host = await installHost({ page, context, personaAvatar: 'user.png', initialSettings: {
    provider: 'linkapi', model, aspect_ratio: '16:9', image_size: '2K',
    use_avatars: true, use_previous_image: false, previous_image_opt_in_version: 1,
    provider_keys: { linkapi: 'fictional-baseline-fixture-key' },
    provider_models: { linkapi: [{ id: model, transport: transportId, source: 'manual' }] },
    model_records: { linkapi: [{ id: model, providerId: 'linkapi', transportId, source: { kind: 'manual' }, routeEvidence, capabilities }] },
  } });
  await page.route('https://linkapi.ai/v1/models', route => route.fulfill({
    headers: { 'access-control-allow-origin': '*' }, json: { data: [{ id: model }, { id: 'catalog-new-image' }] },
  }));
  const reads = [];
  await page.route(/\/(?:characters|User%20Avatars)\//u, route => {
    reads.push(new URL(route.request().url()).pathname.split('/').at(-1));
    return route.fulfill({ body: png, contentType: 'image/png' });
  });
  await host.load();
  await expect.poll(async () => (await settings(page)).model_records.linkapi.map(entry => entry.id)).toContain('catalog-new-image');
  await host.load();
  await expect(page.locator('#cig_model')).toHaveValue(model);
  const saved = await settings(page);
  const savedModel = saved.model_records.linkapi.find(entry => entry.id === model);
  expect(savedModel.transportId).toBe(transportId);
  expect(savedModel.routeEvidence).toMatchObject(routeEvidence);
  expect([saved.use_avatars, saved.use_previous_image, saved.aspect_ratio, saved.image_size]).toEqual([true, false, '16:9', '2K']);
  expect(host.providerCalls).toHaveLength(0);
  await page.evaluate(() => { host.context.chat[0] = { mes: 'The street lamps flicker in the evening rain.', is_user: false, name: 'Character' }; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  const request = host.providerCalls[0];
  expect(request.model).toBe(model);
  expect(request.chat_completion_source).toBe('makersuite');
  expect(request.reverse_proxy).toBe('https://api.linkapi.ai');
  expect(request.request_image_aspect_ratio).toBe('16:9');
  expect(request.request_image_resolution).toBeUndefined();
  expect(JSON.stringify(request.messages).match(/data:image\/png/gu)).toHaveLength(2);
  expect(reads).toEqual(['fixture.png', 'user.png']);
  expect(await page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  expect(host.unexpected).toEqual([]);
});

for (const [provider, label, original] of [
  ['makersuite', 'Google AI Studio', selected],
  ['openrouter', 'OpenRouter', 'google/gemini-2.5-flash-image-preview'],
]) {
  test(`${label} requires explicit selection, remembers a new model route, and omits unverified optional inputs`, async ({ page, context }) => {
    const model = provider === 'makersuite' ? 'future-catalog-image' : 'fixture/future-catalog-image';
    const host = await installHost({ page, context, personaAvatar: 'user.png', initialSettings: {
      provider, model: original, use_avatars: true, image_size: '2K', aspect_ratio: '16:9',
    } });
    let catalogs = 0;
    let avatarReads = 0;
    await page.route('**/api/backends/chat-completions/status', route => {
      catalogs++;
      return route.fulfill({ json: { data: [{ id: model, architecture: { output_modalities: ['image'] } }] } });
    });
    await page.route(/\/(?:characters|User%20Avatars)\//u, route => {
      avatarReads++;
      return route.fulfill({ body: png, contentType: 'image/png' });
    });
    await host.load();
    await expect(page.locator('#cig_model')).toHaveValue(original);
    expect((await settings(page)).model_records[provider].find(entry => entry.id === model).transportId).toBeNull();
    expect(host.providerCalls).toHaveLength(0);
    await page.locator('#cig_model').selectOption(model);
    expect(host.providerCalls).toHaveLength(0);
    const configured = (await settings(page)).model_records[provider].find(entry => entry.id === model);
    expect(configured).toMatchObject({ transportId: 'host-chat-image', routeEvidence: { state: 'configured' } });
    expect(configured.capabilities.imageGeneration.state).toBe('unknown');
    expect(configured.capabilities.referenceImages.state).toBe('unknown');
    expect(configured.capabilities.sizes.state).toBe('unknown');
    await host.load();
    await expect(page.locator('#cig_model')).toHaveValue(model);
    expect(catalogs).toBe(1);
    await page.evaluate(() => {
      host.context.chat[0] = { mes: 'Lanterns shine over the harbour.', is_user: false, name: 'Character' };
    });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    const request = host.providerCalls[0];
    expect(request).toMatchObject({ model, chat_completion_source: provider, request_images: true });
    expect(request.request_image_resolution).toBeUndefined();
    expect(request.reasoning_effort).toBeUndefined();
    expect(request.enable_web_search).toBeUndefined();
    expect(JSON.stringify(request.messages)).not.toContain('data:image/');
    expect(avatarReads).toBe(0);
    const record = await page.evaluate(() => host.savedChats['test-chat']?.[1]?.extra?.media?.[0]?.cig_generation_record);
    expect(record).toMatchObject({ provider: { id: provider, label }, model: { id: model }, result: 'attached' });
    expect(record.references.used).toEqual([]);
    expect(host.unexpected).toEqual([]);
  });
}

test('turning avatar references off during a held fetch removes avatar bytes before dispatch', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: { use_avatars: true } });
  let reads = 0;
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/characters/fixture.png', async route => {
    reads++;
    await hold;
    return route.fulfill({ body: png, contentType: 'image/png' });
  });
  try {
    await host.load();
    await page.evaluate(() => {
      host.context.chat[0] = { mes: 'Soft snow gathers on the railway platform.', is_user: false, name: 'Character' };
    });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => reads).toBe(1);
    await page.getByRole('tab', { name: 'Preferences' }).click();
    await page.locator('#cig_use_avatars').uncheck();
    expect(host.providerCalls).toHaveLength(0);
    release();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    expect(JSON.stringify(host.providerCalls[0].messages)).not.toContain('data:image/');
    const record = await page.evaluate(() => host.savedChats['test-chat']?.[1]?.extra?.media?.[0]?.cig_generation_record);
    expect(record.references.used).toEqual([]);
    expect(record.references.omitted).toContainEqual(expect.objectContaining({ role: 'host-avatar' }));
    expect(host.unexpected).toEqual([]);
  } finally {
    release();
  }
});

for (const changed of ['route', 'key']) {
  test(`editing a Custom connection ${changed} fences old catalog completion for the same connection ID`, async ({ page, context }) => {
    const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
    const ref = customCredentialRef(id);
    const connection = { schema: 1, id, label: 'Private fixture', protocol: 'openai-images', catalogAuth: 'bearer',
      baseUrl: 'https://custom-old.example', modelsPath: '/v1/models', generationPath: '/v1/images/generations', enabled: true, credentialRef: ref };
    const model = { id: 'chosen-image', providerId: id, connectionId: id, source: { kind: 'manual' } };
    const host = await installHost({ page, context, initialSettings: {
      provider: id, model: model.id, custom_connection_keys: { [ref]: 'fixture-old-custom-key' },
      custom_connections: { schema: 1, connections: { [id]: connection }, models: { [id]: [model] } },
    } });
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    const requests = [];
    await page.route(/https:\/\/custom-(?:old|new)\.example\/v1\/models$/u, async route => {
      const origin = new URL(route.request().url()).origin;
      const auth = route.request().headers().authorization;
      const stale = origin === 'https://custom-old.example' && auth === 'Bearer fixture-old-custom-key';
      requests.push({ origin, auth });
      if (stale) await hold;
      try {
        return await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { data: [
          { id: stale ? 'obsolete-model' : 'current-model' },
        ] } });
      } catch (error) {
        if (!stale) throw error;
      }
    });
    try {
      await page.goto('http://cig.test/');
      await expect.poll(() => requests).toEqual([{ origin: 'https://custom-old.example', auth: 'Bearer fixture-old-custom-key' }]);
      await page.locator('#cig_edit_connection').click();
      if (changed === 'route') {
        await page.locator('#cig_custom_connection_base_url').fill('https://custom-new.example');
      } else {
        await page.locator('#cig_custom_connection_editor details summary').click();
        await page.locator('#cig_custom_connection_key').fill('fixture-new-custom-key');
      }
      await page.locator('#cig_custom_connection_save').click();
      await expect.poll(() => requests.length).toBe(2);
      expect(requests[1]).toEqual({
        origin: changed === 'route' ? 'https://custom-new.example' : 'https://custom-old.example',
        auth: changed === 'key' ? 'Bearer fixture-new-custom-key' : 'Bearer fixture-old-custom-key',
      });
      await expect.poll(async () => (await settings(page)).custom_connections.models[id].map(entry => entry.id)).toContain('current-model');
      release();
      await expect(page.locator('#cig_settings')).not.toHaveAttribute('data-cig-catalog-pending', 'true');
      expect((await settings(page)).custom_connections.models[id].map(entry => entry.id)).not.toContain('obsolete-model');
      await expect(page.locator('#cig_model')).toHaveValue(model.id);
      expect(host.providerCalls).toEqual([]);
      expect(host.unexpected).toEqual([]);
    } finally {
      release();
    }
  });
}

test('current aspect ratio, size and options persist across model/provider changes and reload', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: { use_avatars: true, previous_image_opt_in_version: 1, use_previous_image: false } });
  await host.load();
  const preferences = page.getByRole('tab', { name: 'Preferences' });
  const connection = page.locator('#cig_settings_tab_setup');
  const providerSelect = page.locator('#cig_provider');
  const modelSelect = page.locator('#cig_model');
  await preferences.click();
  await page.locator('#cig_aspect_ratio').selectOption('16:9');
  await connection.click();
  await modelSelect.selectOption('gemini-3.1-flash-image-preview');
  await preferences.click();
  await expect(page.locator('#cig_aspect_ratio')).toHaveValue('16:9');
  await page.locator('#cig_image_size').selectOption('2K');
  await page.locator('#cig_thinking_level').selectOption('high');
  await page.locator('#cig_use_google_search').check();
  await page.locator('#cig_aspect_ratio').selectOption('9:16');
  await connection.click();
  await providerSelect.selectOption('openrouter');
  await providerSelect.selectOption('makersuite');
  await expect(modelSelect).toHaveValue('gemini-3.1-flash-image-preview');
  await preferences.click();
  await expect(page.locator('#cig_aspect_ratio')).toHaveValue('9:16');
  await expect(page.locator('#cig_image_size')).toHaveValue('2K');
  await expect(page.locator('#cig_thinking_level')).toHaveValue('high');
  await expect(page.locator('#cig_use_google_search')).toBeChecked();
  await page.locator('#cig_image_size').selectOption('4K');
  await connection.click();
  await modelSelect.selectOption(selected);
  await host.load();
  await preferences.click();
  await expect(page.locator('#cig_aspect_ratio')).toHaveValue('9:16');
  expect((await settings(page)).image_size).toBe('4K');
  expect((await settings(page)).thinking_level).toBe('high');
  expect((await settings(page)).use_google_search).toBe(true);
  await connection.click();
  await modelSelect.selectOption('gemini-3.1-flash-image-preview');
  await preferences.click();
  await expect(page.locator('#cig_image_size')).toHaveValue('4K');
  await expect(page.locator('#cig_aspect_ratio')).toHaveValue('9:16');
  await expect(page.locator('#cig_use_avatars')).toBeChecked();
  await expect(page.locator('#cig_use_previous_image')).not.toBeChecked();
  expect(host.providerCalls).toEqual([]);
});
