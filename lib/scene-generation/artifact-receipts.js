import { SCENE_STATE_METADATA_KEY } from '../rp/scene-generation.js';
import { getMessageFingerprint } from '../rp-target.js';
import { readProviderResponseBytes } from '../providers/http-response.js';

const MAX_BYTES = 32 * 1024 * 1024;
const result = (status) => ({ status });

/** Accept only local image paths; return the exact path for later comparisons and I/O. */
export function validateArtifactFilePath(path) {
    if (typeof path !== 'string' || !path || path.length > 4096 || /[\x00-\x20\x7f\\?#%]/.test(path)
        || path.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(path)
        || path.split('/').some(part => part === '.' || part === '..')
        || /^\/?api(?:\/|$)/i.test(path) || !/\.(?:png|jpe?g|webp|gif|avif|bmp)$/i.test(path)) {
        throw new TypeError('Invalid artifact path.');
    }
    return path;
}

function safeName(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= 1024
        && !/[\x00-\x1f\x7f\\/%?#]/.test(value) && value !== '.' && value !== '..';
}

function safeFileComponent(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= 1024
        && !/[\x00-\x1f\x7f\\/]/.test(value) && value !== '.' && value !== '..';
}

function capturedBody(chat) {
    const body = chat?.requestBody;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    const keys = Object.keys(body);
    const required = chat.groupId ? ['id'] : ['avatar_url', 'file_name'];
    if (keys.length !== required.length || !required.every(key => Object.hasOwn(body, key) && safeFileComponent(body[key]))) return null;
    return Object.fromEntries(required.map(key => [key, body[key]]));
}

function cancelBody(response) {
    try { Promise.resolve(response?.body?.cancel?.()).catch(() => {}); } catch { /* Best effort. */ }
}

/** Bounded, authenticated reads of the host's fixed read-only endpoints. */
export async function readHostArtifactJson({ endpoint, body, fetchImpl = fetch, getHeaders, timeoutMs = 10000 } = {}) {
    try {
        const allowed = ['/api/settings/get', '/api/chats/get', '/api/chats/group/get'];
        if (!allowed.includes(endpoint) || typeof fetchImpl !== 'function' || typeof getHeaders !== 'function'
            || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || !body || typeof body !== 'object' || Array.isArray(body)) return result('indeterminate');
        if (endpoint === '/api/settings/get') {
            if (Object.keys(body).length) return result('indeterminate');
        } else if (!capturedBody({ groupId: endpoint === '/api/chats/group/get', requestBody: body })) {
            return result('indeterminate');
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const pending = Promise.resolve().then(() => fetchImpl(endpoint, {
                method: 'POST', headers: getHeaders(), body: JSON.stringify(body), signal: controller.signal,
                credentials: 'same-origin', redirect: 'error',
            }));
            pending.then(response => { if (controller.signal.aborted) cancelBody(response); }, () => {});
            const response = await Promise.race([pending, new Promise((_, reject) => {
                controller.signal.addEventListener('abort', () => reject(new Error('Timed out')), { once: true });
            })]);
            if (!response?.ok) { cancelBody(response); return result('indeterminate'); }
            const bytes = await readProviderResponseBytes(response, MAX_BYTES, controller.signal);
            return { status: 'confirmed', payload: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
        } finally { clearTimeout(timer); }
    } catch { return result('indeterminate'); }
}

export async function verifyArtifactReceipt({ kind, id, url, chat, target, fetchImpl = fetch, getHeaders, timeoutMs = 10000, expectedSceneState } = {}) {
    try {
        validateArtifactFilePath(url);
        if (!safeName(id) || !['gallery', 'message'].includes(kind)) return result('indeterminate');
        let body = {};
        if (kind === 'message') {
            body = capturedBody(chat);
            if (!body || !Number.isSafeInteger(target?.messageId) || target.messageId < 0
                || typeof target.messageFingerprint !== 'string' || !target.messageFingerprint) return result('indeterminate');
        }
        const endpoint = kind === 'gallery' ? '/api/settings/get' : chat.groupId ? '/api/chats/group/get' : '/api/chats/get';
        const read = await readHostArtifactJson({ endpoint, body, fetchImpl, getHeaders, timeoutMs });
        if (read.status !== 'confirmed') return result('indeterminate');
        const payload = read.payload;
        if (kind === 'gallery') {
            const settings = typeof payload?.settings === 'string' ? JSON.parse(payload.settings) : payload;
            if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return result('indeterminate');
            const gallery = settings.extension_settings?.['context-image-generation']?.gallery;
            if (gallery !== undefined && !Array.isArray(gallery)) return result('indeterminate');
            return result(gallery?.some(item => item && item.id === id && item.url === url) ? 'confirmed' : 'confirmed-absent');
        }
        const entries = Array.isArray(payload) ? payload : Array.isArray(payload?.chat) ? payload.chat : payload?.messages;
        if (!Array.isArray(entries)) return result('indeterminate');
        const message = entries[target.messageId + 1];
        const match = message && getMessageFingerprint(message) === target.messageFingerprint
            && Array.isArray(message.extra?.media)
            && message.extra.media.some(item => item && item.cig_artifact_id === id && item.url === url);
        const receipt = result(match ? 'confirmed' : 'confirmed-absent');
        if (expectedSceneState !== undefined) {
            const storedScene = entries[0]?.chat_metadata?.[SCENE_STATE_METADATA_KEY] ?? entries[0]?.metadata?.[SCENE_STATE_METADATA_KEY];
            receipt.sceneStateConfirmed = Boolean(match && JSON.stringify(storedScene) === JSON.stringify(expectedSceneState));
        }
        return receipt;
    } catch { return result('indeterminate'); }
}
