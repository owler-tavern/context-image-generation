import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const prefix = '/scripts/extensions/third-party/context-image-generation/';
const hostModules = {
  '/script.js': `
    export const chat_metadata = window.host.metadata;
    export const event_types = { CHAT_CHANGED:'chat_changed', CHAT_CREATED:'chat_created', CHARACTER_MESSAGE_RENDERED:'character_rendered', USER_MESSAGE_RENDERED:'user_rendered' };
    export const eventSource = { on(type, fn) { (window.host.events[type] ||= []).push(fn); } };
    export const saveSettingsDebounced = () => window.host.settingsSaves++;
    export const saveSettings = async () => { window.host.settingsSaves++; };
    export const saveChat = async () => { window.host.chatSaves++; window.host.savedMetadata = structuredClone(chat_metadata); };
    export const saveChatConditional = saveChat;
    export const getRequestHeaders = () => ({ 'Content-Type':'application/json' });
    export const appendMediaToMessage = (...args) => window.host.media.push(args);
    export const user_avatar = ''; export const getUserAvatar = () => ''; export const name1 = 'User';
  `,
  '/scripts/extensions.js': `export const extension_settings = window.host.settings; export const getContext = () => window.host.context;`,
  '/scripts/utils.js': `export const getBase64Async = async () => ''; export const saveBase64AsFile = async (...args) => { window.host.uploads.push(args); return '/fake/image.png'; };`,
  '/scripts/power-user.js': `export const power_user = {};`,
  '/scripts/openai.js': `export const oai_settings = {};`,
  '/scripts/constants.js': `export const MEDIA_DISPLAY = {}; export const MEDIA_SOURCE = {}; export const MEDIA_TYPE = {}; export const SCROLL_BEHAVIOR = {};`,
  '/scripts/slash-commands/SlashCommandParser.js': `export const SlashCommandParser = { addCommandObject(command) { window.host.commands.push(command); } };`,
  '/scripts/slash-commands/SlashCommand.js': `export const SlashCommand = { fromProps: props => props };`,
  '/scripts/slash-commands/SlashCommandArgument.js': `export const ARGUMENT_TYPE = { STRING:'string' }; export const SlashCommandArgument = { fromProps: props => props };`,
  '/scripts/popup.js': `export const POPUP_RESULT = {}; export const POPUP_TYPE = {}; export class Popup {}`,
  '/scripts/group-chats.js': `export const saveGroupChat = async () => { window.host.chatSaves++; };`,
};

test('loads real settings, saves a preference, and completes mocked wand generation', async ({ page, context }) => {
  const errors = [], unexpected = [], providerCalls = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://cig.test') { unexpected.push(url.href); return route.abort(); }
    if (url.pathname === '/') return route.fulfill({ contentType:'text/html', body:`<!doctype html><style>.mes_button { display:inline-block; width:24px; height:24px }</style><div id="extensions_settings"></div><div class="mes" mesid="0"><div class="extraMesButtons"></div></div><script>window.host={settings:{},metadata:{},savedMetadata:{},events:{},commands:[],settingsSaves:0,chatSaves:0,uploads:[],media:[],notices:[],context:{chatId:'test-chat',chat:[{mes:'',is_user:false}],name2:'Character',characters:[],groups:[]}}; window.toastr={error:(...a)=>host.notices.push(['error',...a]),warning:(...a)=>host.notices.push(['warning',...a]),info:(...a)=>host.notices.push(['info',...a]),success:(...a)=>host.notices.push(['success',...a])};</script><script src="/jquery.js"></script><script type="module" src="${prefix}index.js"></script>` });
    if (url.pathname === '/api/chats/get') return route.fulfill({json:[{chat_metadata:await page.evaluate(() => window.host.savedMetadata)}]});
    if (url.pathname === '/api/backends/chat-completions/generate') { providerCalls.push(route.request().postDataJSON()); return route.fulfill({json:{responseContent:{parts:[{inlineData:{mimeType:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a4sAAAAASUVORK5CYII='}}]}}}); }
    if (url.pathname === '/jquery.js') return route.fulfill({ path:path.join(root,'node_modules/jquery/dist/jquery.min.js'), contentType:'text/javascript' });
    if (hostModules[url.pathname]) return route.fulfill({ contentType:'text/javascript', body:hostModules[url.pathname] });
    if (url.pathname.startsWith(prefix)) {
      const relative = url.pathname.slice(prefix.length);
      if (!relative || relative.split('/').includes('..')) return route.abort();
      try { const body = await readFile(path.join(root, relative)); return route.fulfill({ body, contentType: relative.endsWith('.js') ? 'text/javascript' : 'text/html' }); } catch { unexpected.push(url.href); return route.abort(); }
    }
    unexpected.push(url.href); return route.abort();
  });
  await page.goto('http://cig.test/');
  await expect(page.locator('#cig_settings')).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.host.commands.map(c => c.name))).toContain('proimagine');
  await expect(page.locator('.cig_message_gen')).toHaveCount(1);
  await page.locator('#cig_settings_tab_preferences').click();
  const savesBeforeChange = await page.evaluate(() => window.host.settingsSaves);
  await page.locator('#cig_use_previous_image').check();
  await expect.poll(() => page.evaluate(() => window.host.settings['context-image-generation'].use_previous_image)).toBe(true);
  expect(await page.evaluate(() => window.host.settingsSaves)).toBeGreaterThan(savesBeforeChange);
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => page.evaluate(() => window.host.notices.map(n => n[1]))).toContain('No message content to generate from.');
  expect(await page.evaluate(() => [window.host.uploads.length, window.host.chatSaves, window.host.media.length])).toEqual([0,0,0]);
  await page.evaluate(() => { window.host.context.chat[0].mes = 'A quiet forest'; });
  await page.locator('.cig_message_gen').click();
  await expect.poll(() => providerCalls.length, { timeout: 5000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => window.host.chatSaves), { timeout: 5000 }).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.host.context.chat[0].extra?.media?.[0]?.url)).toBe('/fake/image.png');
  await expect(page.locator('.cig_message_gen')).not.toHaveClass(/cig_busy/);
  expect(await page.evaluate(() => window.host.uploads.length)).toBe(1);
  expect(providerCalls).toHaveLength(1);
  expect(JSON.stringify(providerCalls[0])).toContain('A quiet forest');
  expect(await page.evaluate(() => Object.keys(window.host.settings['context-image-generation'].scene_state_pending?.pending || {}))).toEqual([]);
  expect(unexpected).toEqual([]);
  expect(errors).toEqual([]);
});
