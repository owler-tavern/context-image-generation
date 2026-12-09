import { buildFocusedMessageContent, normalizeFocusText } from './rp-selection.js';

const OMIT_CONTENT = new Set([
    'scene_plan', 'tracker', 'true_thoughts', 'visuals', 'status', 'threads',
    'plotlines', 'horae', 'horaeevent', 'momentum', 'momentum_route',
    'director_choices', 'parallel', 'script', 'style', 'template', 'noscript',
    'iframe', 'object', 'svg', 'canvas', 'pre', 'code',
    'think', 'thinking', 'analysis', 'reasoning', 'ooc', 'metadata',
    'character_status', 'scene_status', 'stats',
]);
const normalizeName = (name) => name.toLowerCase().replace(/[-_:.\s]/gu, '');
const CODE_TAGS = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'object', 'svg', 'canvas', 'pre', 'code']);
const METADATA_NAMES = new Set([...OMIT_CONTENT].filter((name) => !CODE_TAGS.has(name)).map(normalizeName));
const NARRATIVE_NAMES = new Set(['prose', 'narration', 'narrative', 'story', 'scene']);
const BLOCK_TAGS = new Set(['prose', 'p', 'div', 'br', 'hr', 'li', 'ul', 'ol', 'blockquote', 'section', 'article', 'details', 'summary', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr']);
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
export const MAX_SCENE_INPUT_CODE_UNITS = 100 * 1024;

// Each candidate advances the cursor even if it is incomplete. A later '<'
// outside quotes starts a new candidate, so malformed prefixes cannot cause
// the same suffix to be scanned repeatedly.
function scanTokens(source, bracketsOnly = false) {
    const tokens = [];
    const nextQuote = new Int32Array(source.length);
    let single = -1;
    let double = -1;
    for (let pos = source.length - 1; pos >= 0; pos--) {
        if (source[pos] === "'") { nextQuote[pos] = single; single = pos; }
        else if (source[pos] === '"') { nextQuote[pos] = double; double = pos; }
    }
    const tagEnd = new Int32Array(source.length + 1).fill(-1);
    const nextLess = new Int32Array(source.length + 1).fill(-1);
    const nextBracketEnd = new Int32Array(source.length + 1).fill(-1);
    for (let pos = source.length - 1; pos >= 0; pos--) {
        const c = source[pos];
        nextLess[pos] = c === '<' || c === '[' ? pos : nextLess[pos + 1];
        nextBracketEnd[pos] = c === ']' ? pos : c === '\n' ? -1 : nextBracketEnd[pos + 1];
        if (c === '>') tagEnd[pos] = pos;
        else if (c === '<') tagEnd[pos] = -1;
        else if (c === '"' || c === "'") tagEnd[pos] = nextQuote[pos] < 0 ? -1 : tagEnd[nextQuote[pos] + 1];
        else tagEnd[pos] = tagEnd[pos + 1];
    }
    let i = 0;
    while (i < source.length) {
        const start = i;
        if (!bracketsOnly && source.startsWith('<!--', i)) {
            const end = source.indexOf('-->', i + 4);
            i = end < 0 ? source.length : end + 3;
            tokens.push({ 0: source.slice(start, i), index: start });
            continue;
        }
        if (!bracketsOnly && source[i] === '<' && source[i + 1] === '!') {
            const end = source.indexOf('>', i + 2);
            if (end < 0) break;
            i = end + 1;
            tokens.push({ 0: source.slice(start, i), index: start });
            continue;
        }
        if (!bracketsOnly && source[i] === '<') {
            let j = i + 1;
            if (source[j] === '/') j++;
            if (!/[a-z]/iu.test(source[j] || '')) { i++; continue; }
            while (/[\w:.-]/u.test(source[j] || '')) j++;
            if (source[j] !== '>' && source[j] !== '/' && !/\s/u.test(source[j] || '')) { i = j; continue; }
            const end = tagEnd[j];
            if (end >= 0) {
                i = end + 1;
                tokens.push({ 0: source.slice(start, i), index: start });
            } else {
                const restart = nextLess[j];
                i = restart < 0 ? source.length : restart;
            }
            continue;
        }
        if (source[i] === '[') {
            let j = i + 1;
            if (source[j] === '/') j++;
            if (!/[a-z]/iu.test(source[j] || '')) { i++; continue; }
            while (/[\w:.-]/u.test(source[j] || '')) j++;
            if (source[j] === '=' || source[j] === '|' || source[j] === ' ') {
                const end = nextBracketEnd[j + 1];
                if (end < 0) { i = j + 1; continue; }
                j = end;
            }
            if (source[j] === ']') { j++; tokens.push({ 0: source.slice(start, j), index: start }); }
            i = j;
            continue;
        }
        i++;
    }
    return tokens;
}

function removeParallelBlocks(text) {
    const opening = /\[parallel/giu;
    const closing = /\[\/parallel\]/giu;
    const nextEnd = new Int32Array(text.length + 1).fill(-1);
    for (let i = text.length - 1; i >= 0; i--) {
        nextEnd[i] = text[i] === ']' ? i : text[i] === '\n' ? -1 : nextEnd[i + 1];
    }
    let result = '';
    let cursor = 0;
    let search = 0;
    while (search < text.length) {
        opening.lastIndex = search;
        const match = opening.exec(text);
        if (!match) break;
        const start = match.index;
        const afterName = start + '[parallel'.length;
        const end = text[afterName] === ']' ? afterName : text[afterName] === '|' ? nextEnd[afterName + 1] : -1;
        if (end < 0) { search = afterName; continue; }
        result += text.slice(cursor, start) + '\n';
        closing.lastIndex = end + 1;
        const close = closing.exec(text);
        if (!close) return result;
        cursor = closing.lastIndex;
        search = cursor;
    }
    return result + text.slice(cursor);
}

function decodeEntities(text) {
    return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (entity, name) => {
        if (!name.startsWith('#')) return ENTITIES[name] ?? entity;
        const value = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return value > 0 && value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff)
            ? String.fromCodePoint(value) : '�';
    });
}

function removeFencedCode(text) {
    const lines = [];
    let fence = null;
    for (const line of text.split('\n')) {
        if (fence) {
            const closing = /^[ \t]*(`{3,}|~{3,})[ \t]*$/u.exec(line)?.[1];
            if (closing && closing[0] === fence[0] && closing.length >= fence.length) fence = null;
        } else {
            const opening = /^[ \t]*(`{3,}|~{3,})[^\n]*$/u.exec(line)?.[1];
            if (opening) {
                fence = opening;
                lines.push('');
            } else lines.push(line);
        }
    }
    return lines.join('\n');
}

function parseAttributes(attributes) {
    // Consume each complete quoted value so words inside title/style/etc.
    // cannot be mistaken for attribute names.
    return [...attributes.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gu)]
        .map((attribute) => [attribute[1].toLowerCase(), attribute[2] ?? attribute[3] ?? attribute[4] ?? '']);
}

function isMetadataName(name) {
    const normalized = normalizeName(name);
    return METADATA_NAMES.has(normalized)
        || METADATA_NAMES.has(normalized.replace(/(?:container|panel|block|wrapper)$/u, ''));
}

function shouldOmitElement(name, attributes, summary) {
    if (OMIT_CONTENT.has(name) || isMetadataName(name)) return true;
    for (const [attribute, value] of parseAttributes(attributes)) {
        if (attribute === 'hidden' || attribute === 'aria-hidden' && value.trim().toLowerCase() === 'true') return true;
        if (['id', 'class', 'data-type', 'data-role'].includes(attribute) && value.split(/\s+/u).some(isMetadataName)) return true;
    }
    if (name === 'details' && summary) return true;
    return false;
}

/** Extract narrative without rendering HTML or modifying the stored chat. */
export function extractSceneText(value) {
    const input = String(value ?? '');
    if (input.length > MAX_SCENE_INPUT_CODE_UNITS) {
        const error = new Error('Scene input exceeds the 100 Ki UTF-16 code-unit limit.');
        error.code = 'SCENE_INPUT_TOO_LARGE';
        throw error;
    }
    const source = removeParallelBlocks(removeFencedCode(input.replace(/\r\n?/gu, '\n')));
    const tokens = scanTokens(source);
    // Build one normalized text stream with HTML tokens removed. Record each
    // token's position so even nested, unclosed summaries are inspected once.
    const positions = new Map();
    const pieces = [];
    let cleanLength = 0;
    let cleanCursor = 0;
    for (const token of tokens) {
        if (token[0][0] !== '<') continue;
        const piece = source.slice(cleanCursor, token.index);
        pieces.push(piece);
        cleanLength += piece.length;
        positions.set(token.index, cleanLength);
        cleanCursor = token.index + token[0].length;
    }
    const rawClean = pieces.join('');
    const offsets = new Uint32Array(rawClean.length + 1);
    const normalized = [];
    const entity = /&(#x[\da-f]+|#\d+|[a-z]+);/giyu;
    let normalizedLength = 0;
    for (let pos = 0; pos < rawClean.length;) {
        const start = pos;
        entity.lastIndex = pos;
        const match = rawClean[pos] === '&' ? entity.exec(rawClean) : null;
        const value = match ? decodeEntities(match[0]) : rawClean[pos];
        pos += match ? match[0].length : 1;
        const part = normalizeName(value);
        normalized.push(part);
        for (let at = start; at < pos; at++) offsets[at] = normalizedLength;
        normalizedLength += part.length;
    }
    offsets[rawClean.length] = normalizedLength;
    const clean = normalized.join('');
    const nextClosingSummary = new Array(tokens.length);
    let closingSummary = null;
    for (let i = tokens.length - 1; i >= 0; i--) {
        nextClosingSummary[i] = closingSummary;
        if (/^<\/summary\s*>$/iu.test(tokens[i][0])) closingSummary = tokens[i];
    }
    const summaries = new Map();
    const maxMetadataLength = Math.max(...[...METADATA_NAMES].map((name) => name.length)) + 'container'.length;
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (!/^<details(?:\s|>)/iu.test(token[0])) continue;
        const next = tokens[i + 1];
        if (!next || !/^<summary(?:\s|>)/iu.test(next[0]) || source.slice(token.index + token[0].length, next.index).trim()) continue;
        const end = nextClosingSummary[i + 1];
        if (!end) continue;
        const startPosition = offsets[positions.get(next.index)];
        const endPosition = offsets[positions.get(end.index)];
        if (endPosition - startPosition <= maxMetadataLength) summaries.set(token.index, isMetadataName(clean.slice(startPosition, endPosition)));
    }
    const bracketOpenings = new Map();
    const pairedBrackets = new Set();
    for (const token of tokens) {
        const match = /^\[(\/?)([a-z][\w:.-]*)/iu.exec(token[0]);
        if (!match) continue;
        const name = match[2].toLowerCase();
        if (!isMetadataName(name) && !NARRATIVE_NAMES.has(name)) continue;
        const openings = bracketOpenings.get(name) || [];
        if (match[1]) {
            const opening = openings.pop();
            if (opening !== undefined) {
                pairedBrackets.add(opening);
                pairedBrackets.add(token.index);
            }
        } else openings.push(token.index);
        bracketOpenings.set(name, openings);
    }
    const allText = [];
    const omitted = [];
    const omittedPositions = new Map();
    let cursor = 0;
    const append = (text) => {
        if (omitted.length) return;
        allText.push(text);
    };
    for (const token of tokens) {
        append(source.slice(cursor, token.index));
        cursor = token.index + token[0].length;
        const tag = /^[<\[](\/?)([\w:.-]+)/u.exec(token[0]);
        if (!tag) continue;
        const closing = Boolean(tag[1]);
        const name = tag[2].toLowerCase();
        const bracket = token[0][0] === '[';
        const key = `${bracket ? 'bracket' : 'html'}:${name}`;
        // Unpaired labels and ordinary bracketed dialogue are not block
        // boundaries. Preserve them instead of guessing where narration ends.
        if (bracket && !pairedBrackets.has(token.index)) {
            append(token[0]);
            continue;
        }
        if (closing) {
            const index = omittedPositions.get(key) ?? -1;
            if (index !== -1) {
                while (omitted.length > index) {
                    const entry = omitted.pop();
                    if (entry.previous === undefined) omittedPositions.delete(entry.key);
                    else omittedPositions.set(entry.key, entry.previous);
                }
                append('\n');
                continue;
            }
            if (omitted.length) continue;
            if (BLOCK_TAGS.has(name) || NARRATIVE_NAMES.has(name)) append('\n');
        } else {
            const selfClosing = !bracket && (/\/\s*>$/u.test(token[0]) || VOID_TAGS.has(name));
            if (shouldOmitElement(name, token[0].slice(tag[0].length, -1), summaries.get(token.index))) {
                append('\n');
                if (!selfClosing) {
                    omitted.push({ key, previous: omittedPositions.get(key) });
                    omittedPositions.set(key, omitted.length - 1);
                }
                continue;
            }
            if (omitted.length) {
                if (!selfClosing) {
                    omitted.push({ key, previous: omittedPositions.get(key) });
                    omittedPositions.set(key, omitted.length - 1);
                }
                continue;
            }
            if (BLOCK_TAGS.has(name) || NARRATIVE_NAMES.has(name)) append('\n');
        }
    }
    append(source.slice(cursor));
    // Decode after stripping tags: escaped literal markup remains story text.
    return decodeEntities(allText.join(''))
        .replace(/[\t \u00a0]+/gu, ' ').replace(/ *\n */gu, '\n')
        .replace(/\n{3,}/gu, '\n\n').trim();
}

/** Clean all scene sources before focus/context assembly and cast inference. */
export function buildScenePrompt({ sourceMessage, focusText = null, nearbyMessages = [], sender = '', useStoryContext = false } = {}) {
    const source = extractSceneText(sourceMessage);
    if (!source) throw new Error('No scene text remains after removing trackers and markup.');
    const nearby = nearbyMessages.map((message) => ({ ...message, text: extractSceneText(message.text) })).filter((message) => message.text);
    const focus = normalizeFocusText(focusText);
    const normalizedSource = source.replace(/\s+/gu, ' ');
    const acceptedFocus = focus && (normalizedSource.includes(focus) || normalizedSource.replace(/[*_~`]/gu, '').includes(focus)) ? focus : null;
    const storyContext = useStoryContext && nearby.length
        ? `[Story Context - Generate an image for the final message]:\n\n${nearby.map((message) => `[${message.isUser ? '{{user}}' : '{{char}}'} (${message.name})]: ${message.text}`).join('\n\n')}`
        : undefined;
    return {
        sourceMessage: source,
        focusText: acceptedFocus,
        nearbyMessages: nearby,
        messageContent: buildFocusedMessageContent({ sourceMessage: source, focusText: acceptedFocus, sender, storyContext }),
    };
}
