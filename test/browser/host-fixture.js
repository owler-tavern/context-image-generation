import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const prefix = '/scripts/extensions/third-party/context-image-generation/';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a4sAAAAASUVORK5CYII=';
export const imageResponse = { responseContent:{ parts:[{ inlineData:{ mimeType:'image/png', data:png } }] } };
const hostModules = {
  '/script.js': `
    export const chat_metadata = window.host.metadata;
    export const event_types = { CHAT_CHANGED:'chat_changed', CHAT_CREATED:'chat_created', CHARACTER_MESSAGE_RENDERED:'character_rendered', USER_MESSAGE_RENDERED:'user_rendered', MESSAGE_SWIPED:'message_swiped' };
    export const eventSource = { on(type, fn) { (window.host.events[type] ||= []).push(fn); } };
    export const saveSettingsDebounced = () => window.host.saveSettings();
    export const saveSettings = async () => window.host.saveSettings();
    export const saveChat = async () => window.host.persistChat();
    export const saveChatConditional = saveChat;
    export const getRequestHeaders = () => ({ 'Content-Type':'application/json' });
    export const appendMediaToMessage = (...args) => window.host.media.push(args);
    export const user_avatar = window.host.userAvatar || ''; export const getUserAvatar = avatar => avatar ? '/User%20Avatars/' + encodeURIComponent(avatar) : ''; export const name1 = 'User';
  `,
  '/scripts/extensions.js': `export const extension_settings = window.host.settings; export const getContext = () => window.host.context;`,
  '/scripts/utils.js': `export const getBase64Async = async () => ''; export const saveBase64AsFile = async (...args) => { window.host.uploads.push(args); if (window.host.failUploads) throw new Error('Upload fixture failed'); if(window.host.holdUploads) await new Promise(resolve=>window.host.releaseUploads.push(resolve)); const url=window.host.uploadResult ?? ('/fake/image.' + args[3]); window.host.files[url]={data:args[0],extension:args[3]}; return url; };`,
  '/scripts/power-user.js': `export const power_user = {};`,
  '/scripts/openai.js': `export const oai_settings = {};`,
  '/scripts/constants.js': `export const MEDIA_DISPLAY = {}; export const MEDIA_SOURCE = {}; export const MEDIA_TYPE = {}; export const SCROLL_BEHAVIOR = {};`,
  '/scripts/slash-commands/SlashCommandParser.js': `export const SlashCommandParser = { addCommandObject(command) { window.host.commands.push(command); } };`,
  '/scripts/slash-commands/SlashCommand.js': `export const SlashCommand = { fromProps: props => props };`,
  '/scripts/slash-commands/SlashCommandArgument.js': `export const ARGUMENT_TYPE = { STRING:'string' }; export const SlashCommandArgument = { fromProps: props => props };`,
  '/scripts/popup.js': `export const POPUP_RESULT = { AFFIRMATIVE:1 }; export const POPUP_TYPE = { CONFIRM:1 }; export class Popup { constructor(message) { this.message=message; } async show() { (window.host.confirmations ||= []).push(this.message); return window.host.cancelConfirmation ? 0 : 1; } }`,
  '/scripts/group-chats.js': `export const saveGroupChat = async () => window.host.persistChat();`,
};

export async function installHost({ page, context, initialSettings = {}, providerHandler, personaAvatar = '' } = {}) {
  const errors = [], unexpected = [], providerCalls = [];
  const fixtureCatalogUrls = new Set(['https://api.openai.com/v1/models','https://linkapi.ai/v1/models','https://api.tokenreply.com/v1/models']);
  for (const connection of Object.values(initialSettings.custom_connections?.connections || {})) {
    try { fixtureCatalogUrls.add(new URL(connection.modelsPath || '/v1/models', connection.baseUrl).href); } catch { /* Malformed fixture connections remain rejected by production validation. */ }
  }
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'GET' && fixtureCatalogUrls.has(url.href)) return route.fulfill({ headers:{ 'access-control-allow-origin':'*' }, json:{ data:[] } });
    if (url.origin !== 'http://cig.test') { unexpected.push(url.href); return route.abort(); }
    if (url.pathname === '/') return route.fulfill({ contentType:'text/html', body:`<!doctype html><link rel="stylesheet" href="${prefix}style.css"><style>.mes_button { display:inline-block; width:24px; height:24px }</style><div id="extensions_settings"></div><div class="mes" mesid="0"><div class="mes_text">A quiet forest with a silver river</div><div class="extraMesButtons"></div></div><script>
      window.host={settings:JSON.parse(localStorage.getItem('host-settings') || ${JSON.stringify(JSON.stringify({ "context-image-generation": initialSettings }))}),metadata:{},savedMetadata:{},events:{},commands:[],settingsSaves:0,chatSaves:0,uploads:[],media:[],notices:[],context:{chatId:'test-chat',chat:[{mes:'',is_user:false}],name2:'Character',characterId:0,characters:[{avatar:'fixture.png',name:'Character'}],groups:[]}};
      host.userAvatar=${JSON.stringify(personaAvatar)}; host.files=Object.create(null); host.savedChats=Object.create(null); host.releaseChatSaves=[]; host.releaseUploads=[];
      host.persistChat=async()=>{ const id=host.context.chatId; const record=[{chat_metadata:structuredClone(host.metadata)},...structuredClone(host.context.chat)]; host.chatSaves++; if(host.holdChatSaves) await new Promise(resolve=>host.releaseChatSaves.push(resolve)); host.savedChats[id]=record; host.savedMetadata=record[0].chat_metadata; };
      host.saveSettings=()=>{ host.settingsSaves++; if(host.failSettings) throw new Error('Settings fixture failed'); localStorage.setItem('host-settings', JSON.stringify(structuredClone(host.settings))); };
      host.emit=async (type, ...args)=>{ for (const fn of host.events[type] || []) await fn(...args); };
      </script><script src="/jquery.js"></script><script src="/toastr.js"></script><script>
      for (const level of ['error','warning','info','success']) { const original=toastr[level]; toastr[level]=(...args)=>{host.notices.push([level,args[0],args[1]]); return original(...args);}; }
      </script><script type="module" src="${prefix}index.js"></script>` });
    if (url.pathname === '/api/chats/get' || url.pathname === '/api/chats/group/get') { const body=route.request().postDataJSON(); return route.fulfill({json:await page.evaluate(body=>host.savedChats[body.file_name || body.id || body.chat_id] || [{chat_metadata:host.savedMetadata}],body)}); }
    if (url.pathname === '/api/settings/get') return route.fulfill({json:{extension_settings:await page.evaluate(()=>JSON.parse(localStorage.getItem('host-settings') || '{}'))}});
    if (url.pathname === '/api/backends/chat-completions/status') return route.fulfill({ json:{ data:[] } });
    if (url.pathname === '/api/backends/chat-completions/generate') {
      providerCalls.push(route.request().postDataJSON());
      return providerHandler ? providerHandler(route, providerCalls) : route.fulfill({json:imageResponse});
    }
    if (url.pathname.startsWith('/fake/image.')) {
      const file = await page.evaluate(path => host.files[path], url.pathname);
      if (file) return route.fulfill({ body: Buffer.from(file.data, 'base64'), contentType: ({png:'image/png',jpg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif'})[file.extension] });
    }
    if (url.pathname === '/toastr.js') return route.fulfill({ path:path.join(root,'node_modules/toastr/build/toastr.min.js'), contentType:'text/javascript' });
    if (url.pathname === '/jquery.js') return route.fulfill({ path:path.join(root,'node_modules/jquery/dist/jquery.min.js'), contentType:'text/javascript' });
    if (hostModules[url.pathname]) return route.fulfill({ contentType:'text/javascript', body:hostModules[url.pathname] });
    if (url.pathname.startsWith(prefix)) {
      const relative = url.pathname.slice(prefix.length);
      if (!relative || relative.split('/').includes('..')) return route.abort();
      try { const body = await readFile(path.join(root, relative)); return route.fulfill({ body, contentType: relative.endsWith('.js') ? 'text/javascript' : relative.endsWith('.css') ? 'text/css' : 'text/html' }); } catch { unexpected.push(url.href); return route.abort(); }
    }
    unexpected.push(url.href); return route.abort();
  });
  return { errors, unexpected, providerCalls, async load() {
    await page.goto('http://cig.test/');
    await expect(page.locator('#cig_settings')).toBeAttached();
    await expect(page.locator('.cig_message_gen')).toHaveCount(1);
    await expect(page.locator('#cig_settings')).not.toHaveAttribute('data-cig-catalog-pending', 'true');
  } };
}
