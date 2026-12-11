import { JPEG_BASE64 } from '../fixtures/raster-images.mjs';
import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const png = imageResponse.responseContent.parts[0].inlineData.data;

test.beforeEach(async ({ page }) => {
  await page.route('**/api/backends/chat-completions/status', route => route.fulfill({ json:{ data:[{ id:'gemini-2.5-flash-image' }, { id:'gemini-3.1-flash-image-preview' }] } }));
});

test('production generation cleans message metadata before provider dispatch', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  await page.evaluate(() => {
    host.context.chat[0] = { mes: '<tracker>TRACKER_SECRET</tracker><prose>Mira entered the quiet office.</prose><true_thoughts>THOUGHT_SECRET</true_thoughts>', is_user: false, name: 'Character' };
  });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  const request = JSON.stringify(host.providerCalls[0]);
  expect(request).toContain('Mira entered the quiet office.');
  expect(request).not.toContain('TRACKER_SECRET');
  expect(request).not.toContain('THOUGHT_SECRET');
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

test('registry options render and an OpenAI model routes a real generation', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings: { provider:'openai', model:'gpt-image-2', provider_keys:{ openai:'fixture-key' } } });
  const requests = [];
  await page.route('https://api.openai.com/v1/images/generations', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[{ b64_json:png }] } });
  });
  await host.load();
  const values = await page.locator('#cig_provider option').evaluateAll(options => options.map(option => option.value));
  expect(values).toEqual(expect.arrayContaining(['makersuite', 'openrouter', 'openai']));
  await expect(page.locator('#cig_provider')).toHaveValue('openai');
  await expect(page.locator('#cig_model')).toHaveValue('gpt-image-2');
  await page.evaluate(() => { host.context.chat[0] = { mes:'A forest at dawn', is_user:false, name:'Character' }; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => requests.length).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(requests[0].model).toBe('gpt-image-2');
  expect(requests[0].prompt).toContain('A forest at dawn');
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});


test('settings tabs support roving keyboard focus and persist the chosen panel', async ({ page, context }) => {
  const host = await installHost({ page, context });
  await host.load();
  const setup = page.locator('#cig_settings_tab_setup');
  const preferences = page.locator('#cig_settings_tab_preferences');
  const library = page.locator('#cig_settings_tab_images_cast');
  await setup.focus();
  await setup.press('ArrowRight');
  await expect(preferences).toBeFocused();
  await expect(preferences).toHaveAttribute('aria-selected', 'true');
  await expect(preferences).toHaveAttribute('tabindex', '0');
  await expect(setup).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('#cig_settings_panel_preferences')).toBeVisible();
  await expect(page.locator('#cig_settings_panel_setup')).toBeHidden();
  await preferences.press('End');
  await expect(library).toBeFocused();
  await library.press('ArrowRight');
  await expect(setup).toBeFocused();
  await setup.press('ArrowLeft');
  await expect(library).toBeFocused();
  await library.press('Home');
  await expect(setup).toBeFocused();
  await setup.press('ArrowRight');
  expect(await page.evaluate(() => host.settings['context-image-generation'].ui_last_settings_tab)).toBe('preferences');
  await page.reload();
  await expect(preferences).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#cig_settings_panel_preferences')).toBeVisible();
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

test('the production plan inspector exposes safe route information without scene or credential data', async ({ page, context }) => {
  const secret = 'private-secret-93jkd';
  const prompt = 'private-prompt-bp592';
  const host = await installHost({ page, context, initialSettings:{ provider:'openai', model:'gpt-image-2', provider_keys:{ openai:secret } } });
  await page.route('https://api.openai.com/v1/images/generations', route => route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[{ b64_json:png }] } }));
  await host.load();
  await page.evaluate(prompt => { host.context.chat[0] = { mes:prompt, is_user:false, name:'Character' }; }, prompt);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  await page.locator('#cig_advanced_setup > summary').click();
  await page.locator('#cig_show_preflight').click();
  const inspection = await page.locator('#cig_preflight_summary').textContent();
  expect(inspection).toContain('gpt-image-2');
  expect(inspection).not.toContain(secret);
  expect(inspection).not.toContain(prompt);
  expect(inspection).not.toContain(png);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

test('legacy story, appearance and cinematic data stays opaque and cannot affect ordinary generation', async ({ page, context }) => {
  const legacy = {
    extra_story_tools:{ schema:1, enabled:true, storyMemory:true, appearanceMemory:true, cinematic:true, iteration:true, gallery:true },
    cinematic_automation:{ schema:1, enabled:true, mode:'balanced', generationLimit:5, marker:'CINEMATIC_SECRET' },
    cinematic_automation_sessions:{ schema:1, chats:{ 'test-chat':{ stage:'STAGED_SECRET', marker:'SESSION_SECRET' } } },
    rp_library:{ schema:1, identities:{ legacy:{ marker:'REMEMBERED_SECRET' } }, assets:{}, preferences:{}, marker:'LIBRARY_SECRET' },
  };
  const historical = { story_memory:{ marker:'STORY_SECRET' }, cig_chat_canon:{ marker:'CANON_SECRET' }, cinematicAutomation:{ stage:'CHAT_STAGE_SECRET' } };
  await page.addInitScript(data => {
    let current;
    Object.defineProperty(window, 'host', { configurable:true, get:() => current, set(value) { current = value; Object.assign(value.metadata, structuredClone(data)); } });
  }, historical);
  const host = await installHost({ page, context, personaAvatar:'user.png', initialSettings:{ ...legacy, use_avatars:true, use_previous_image:false } });
  await page.route('**/characters/fixture.png', route => route.fulfill({ body:Buffer.from(png, 'base64'), contentType:'image/png' }));
  await page.route('**/User%20Avatars/user.png', route => route.fulfill({ body:Buffer.from(png, 'base64'), contentType:'image/png' }));
  try { await host.load(); } catch (error) { throw new Error(`${error.message}; host errors: ${JSON.stringify(host.errors)}; unexpected: ${JSON.stringify(host.unexpected)}`); }
  await page.evaluate(async () => { for (const type of ['character_rendered','user_rendered','message_swiped','chat_changed','chat_created']) await host.emit(type, 0); });
  await page.waitForTimeout(600);
  expect(host.providerCalls).toHaveLength(0);
  await expect(page.locator('#cig_story_memory, #cig_cast_settings, #cig_extra_story_tools_enabled, .cig_cinematic_suggestion')).toHaveCount(0);
  await page.evaluate(() => { host.context.chat[0] = { mes:'The real source prose', is_user:false, name:'Character' }; });
  await page.locator('.cig_message_gen').click();
  try { await expect.poll(() => host.providerCalls.length).toBe(1); } catch (error) { throw new Error(`${error.message}; notices: ${JSON.stringify(await page.evaluate(() => host.notices))}; errors: ${JSON.stringify(host.errors)}; unexpected: ${JSON.stringify(host.unexpected)}`); }
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  await expect.poll(() => page.evaluate(() => host.chatSaves)).toBeGreaterThan(0);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  const payload = JSON.stringify(host.providerCalls[0]);
  expect(payload).toContain('The real source prose');
  expect(payload).toContain(png);
  for (const secret of ['CINEMATIC_SECRET','STAGED_SECRET','SESSION_SECRET','REMEMBERED_SECRET','LIBRARY_SECRET','STORY_SECRET','CANON_SECRET','CHAT_STAGE_SECRET']) expect(payload).not.toContain(secret);
  expect(await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, host.settings['context-image-generation'][key]])), Object.keys(legacy))).toEqual(legacy);
  expect(await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, host.metadata[key]])), Object.keys(historical))).toEqual(historical);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

test('Setup model search filters choices while preserving the selected model', async ({ page, context }) => {
  const selected = 'gemini-2.5-flash-image';
  const host = await installHost({ page, context, initialSettings:{ provider:'makersuite', model:selected } });
  await host.load();
  await expect(page.locator('#cig_model')).toHaveValue(selected);
  await page.locator('#cig_model_search_toggle').click();
  await page.locator('#cig_model_search').fill('3.1');
  await expect(page.locator('#cig_model option[value="gemini-3.1-flash-image-preview"]')).toHaveCount(1);
  await expect(page.locator('#cig_model option[value="gemini-3-pro-image-preview"]')).toHaveCount(0);
  expect(await page.evaluate(() => host.settings['context-image-generation'].model)).toBe(selected);
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
  expect(host.errors).toEqual([]);
});

for (const enabled of [false, true]) {
  test(`previous-image reference is ${enabled ? 'included only when enabled' : 'omitted when disabled'}`, async ({ page, context }) => {
    const previous = JPEG_BASE64;
    const host = await installHost({ page, context, initialSettings:{ use_avatars:false, use_previous_image:enabled, previous_image_opt_in_version:1, gallery:[{ id:'prior', chatId:'test-chat', chatKey:JSON.stringify(['test-chat',null,'fixture.png']), timestamp:Date.now(), prompt:'past', imageData:previous, mimeType:'image/jpeg' }] } });
    await host.load();
    await page.evaluate(() => { host.context.chat[0] = { mes:'The present scene', is_user:false, name:'Character' }; });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    const request = JSON.stringify(host.providerCalls[0]);
    expect(request.includes(previous)).toBe(enabled);
    expect(host.unexpected).toEqual([]);
    expect(host.errors).toEqual([]);
  });
}

for (const enabled of [false, true]) {
  test(`character description is ${enabled ? 'included when enabled' : 'omitted when disabled'}`, async ({ page, context }) => {
    const host = await installHost({ page, context, initialSettings:{ include_descriptions:enabled, use_avatars:false } });
    await host.load();
    await page.evaluate(() => { host.context.chat[0] = { mes:'An ordinary scene', is_user:false, name:'Character' }; host.context.characters[0].description = 'DESCRIPTION_ONLY_GOLD_COAT'; });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => host.providerCalls.length).toBe(1);
    await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
    expect(JSON.stringify(host.providerCalls[0]).includes('DESCRIPTION_ONLY_GOLD_COAT')).toBe(enabled);
    expect(host.unexpected).toEqual([]);
    expect(host.errors).toEqual([]);
  });
}

test('editing a Custom connection prevents an old catalog response from replacing the new revision', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const connection = { schema:1, id, label:'Custom gateway', protocol:'openai-images', baseUrl:'https://old.example', modelsPath:'/v1/models', generationPath:'/v1/images/generations', enabled:true, credentialRef:null };
  const host = await installHost({ page, context, initialSettings:{ provider:id, model:'manual-image', custom_connections:{ schema:1, connections:{ [id]:connection }, models:{ [id]:[{ id:'manual-image', providerId:id, connectionId:id, source:{ kind:'manual' } }] } } } });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  let oldRequests = 0;
  await page.route('https://old.example/v1/models', async route => { oldRequests++; await held; try { await route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[{ id:'old-revision-model' }] } }); } catch {} });
  await page.route('https://new.example/v1/models', route => route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[{ id:'new-revision-model' }] } }));
  try {
    await page.goto('http://cig.test/');
    await expect.poll(() => oldRequests).toBe(1);
    await page.locator('#cig_edit_connection').click();
    await page.locator('#cig_custom_connection_base_url').fill('https://new.example');
    await page.locator('#cig_custom_connection_save').click();
    release();
    await expect.poll(() => page.evaluate(id => host.settings['context-image-generation'].custom_connections.connections[id].baseUrl, id)).toBe('https://new.example');
    await expect(page.locator('#cig_settings')).not.toHaveAttribute('data-cig-catalog-pending', 'true');
    const all = await page.evaluate(() => JSON.stringify(host.settings['context-image-generation']));
    expect(all).not.toContain('old-revision-model');
    expect(host.providerCalls).toHaveLength(0);
    expect(host.unexpected).toEqual([]);
  } finally { release(); }
});

test('legacy LinkAPI recovery flag cannot expose a control or alter the declared route', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings:{ provider:'linkapi', model:'gemini-2.5-flash-image', linkapi_use_legacy_routing:true, provider_keys:{ linkapi:'fixture-key' } } });
  await page.route('https://linkapi.ai/v1/models', route => route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[] } }));
  await host.load();
  await expect(page.locator('#cig_linkapi_use_legacy_routing')).toHaveCount(0);
  expect(await page.evaluate(() => Object.hasOwn(host.settings['context-image-generation'], 'linkapi_use_legacy_routing'))).toBe(false);
  await page.evaluate(() => { host.context.chat[0] = { mes:'A clean scene', is_user:false, name:'Character' }; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => host.providerCalls.length).toBe(1);
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(host.providerCalls[0].model).toBe('gemini-2.5-flash-image');
  expect(host.unexpected).toEqual([]);
});

test('Custom editor changes generation-path visibility with its selected protocol', async ({ page, context }) => {
  await page.addInitScript(() => { if (!crypto.randomUUID) crypto.randomUUID = () => '123e4567-e89b-42d3-a456-426614174099'; });
  const host = await installHost({ page, context });
  await host.load();
  await page.locator('#cig_add_connection').click();
  await page.locator('#cig_connection_preset').selectOption('custom');
  await expect(page.locator('#cig_custom_connection_editor'), JSON.stringify(host.errors)).toBeVisible();
  await page.locator('#cig_custom_connection_editor details summary').click();
  await page.locator('#cig_custom_connection_protocol').selectOption('openai-images');
  await expect(page.locator('#cig_custom_connection_generation_path')).toBeVisible();
  await page.locator('#cig_custom_connection_protocol').selectOption('gemini-compatible');
  await expect(page.locator('#cig_custom_connection_generation_path')).toBeHidden();
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
});

test('host compatibility warning is advisory, selection-aware, and cached', async ({ page, context }) => {
  const host = await installHost({ page, context, initialSettings:{ provider:'makersuite', model:'gemini-2.5-flash-image' } });
  let reads = 0;
  await page.route('**/scripts/openai.js', route => {
    if (route.request().resourceType() === 'fetch') reads++;
    return route.fulfill({ contentType:'text/javascript', body:`export const oai_settings = {}; /* oldValue: 'gemini-2.5-flash-image', newValue: 'replacement-model' */` });
  });
  await host.load();
  const note = page.locator('#cig_host_compatibility_note');
  await expect(note).toContainText('replacement-model');
  await expect(page.locator('#cig_model')).toHaveValue('gemini-2.5-flash-image');
  expect(reads).toBe(1);
  await page.locator('#cig_model').selectOption('gemini-3.1-flash-image-preview');
  await expect(note).toBeHidden();
  await page.locator('#cig_model').selectOption('gemini-2.5-flash-image');
  await expect(note).toContainText('replacement-model');
  expect(reads).toBeLessThanOrEqual(2);
  expect(host.providerCalls).toHaveLength(0);
  expect(host.unexpected).toEqual([]);
});
