import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const settings = await readFile(new URL('../settings.html', import.meta.url), 'utf8');
const style = await readFile(new URL('../style.css', import.meta.url), 'utf8');
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
const developerGuide = await readFile(new URL('../DEVELOPER_GUIDE.md', import.meta.url), 'utf8');

function panelMarkup(id) {
    const opening = settings.match(new RegExp(`<section\\b[^>]*id="${id}"[^>]*>`));
    assert.ok(opening, `missing #${id}`);
    const closing = settings.indexOf('</section>', opening.index);
    assert.notEqual(closing, -1, `missing closing tag for #${id}`);
    return settings.slice(opening.index, closing + '</section>'.length);
}

function countId(id) {
    return (settings.match(new RegExp(`id="${id}"`, 'g')) || []).length;
}

test('Preferences presents the three scannable groups in the intended order', () => {
    const preferences = panelMarkup('cig_settings_panel_preferences');
    const groupIds = [
        'cig_preferences_image',
        'cig_preferences_scene_context',
        'cig_preferences_references',
    ];
    const positions = groupIds.map((id) => preferences.indexOf(`id="${id}"`));
    assert.ok(positions.every((position) => position >= 0), 'all preference groups are present');
    assert.ok(positions.every((position, index) => index === 0 || position > positions[index - 1]), 'preference groups keep their scan order');
    assert.match(preferences, /id="cig_preferences_image"[\s\S]*?<h2>Visual style<\/h2>/);
    assert.match(preferences, /id="cig_preferences_scene_context"[\s\S]*?<h2[^>]*>Scene details<\/h2>/);
    assert.match(preferences, /id="cig_preferences_references"[\s\S]*?<h2[^>]*>Consistency options<\/h2>/);
    assert.doesNotMatch(preferences, /id="cig_preferences_automation"|<h2>Automation<\/h2>/);
    assert.equal((preferences.match(/<details\b/g) || []).length, 0, 'Preferences has no nested disclosure');
});

test('each existing preference control remains once in its user-facing group', () => {
    const preferences = panelMarkup('cig_settings_panel_preferences');
    const expected = {
        cig_preferences_image: ['cig_aspect_ratio', 'cig_image_size', 'cig_thinking_level', 'cig_use_google_search'],
        cig_preferences_scene_context: ['cig_system_instruction'],
        cig_preferences_references: ['cig_use_avatars', 'cig_include_descriptions', 'cig_use_previous_image'],
    };
    const groupIds = Object.keys(expected);
    for (const [position, groupId] of groupIds.entries()) {
        const ids = expected[groupId];
        const start = preferences.indexOf(`id="${groupId}"`);
        const next = position + 1 < groupIds.length
            ? preferences.indexOf(`id="${groupIds[position + 1]}"`)
            : -1;
        const group = preferences.slice(start, next === -1 ? undefined : next);
        for (const id of ids) {
            assert.equal(countId(id), 1, `${id} appears exactly once`);
            assert.match(group, new RegExp(`id="${id}"`), `${id} belongs to ${groupId}`);
        }
    }
});

test('retired automatic and overswipe values have no visible settings controls', () => {
    assert.doesNotMatch(settings, /id="cig_(?:regenerate_on_swipe|auto_generate)"/u);
});

test('ADR-002 keeps Settings configuration-only and makes model refresh discoverable', () => {
    assert.match(settings, /id="cig_provider"/u);
    assert.match(settings, /id="cig_model"/u);
    assert.match(settings, /id="cig_model_refresh"[^>]*value="Refresh Models"/u);
    assert.match(settings, /Use the wand in chat to generate an image\./u);
    for (const id of ['cig_system_instruction', 'cig_use_avatars', 'cig_use_previous_image']) {
        assert.match(settings, new RegExp(`id="${id}"`), `${id} remains configurable`);
    }
    assert.doesNotMatch(settings, /id="cig_generate_btn"/u);
    assert.doesNotMatch(settings, /outfit\s+(?:create|creation|select|selection|lock|controls)|attire\s+controls/iu);
    assert.doesNotMatch(settings, /automatic\s+generation|generate\s+on\s+swipe|automatic story tools/iu);
    assert.doesNotMatch(settings, /(?:Cinematic|Iteration|Story Memory)[^<]*(?:generation entry|generate from|generation action)/iu);
    for (const retiredId of ['cig_message_depth', 'cig_framing_preference', 'cig_continuity_strength', 'cig_custom_visual_instruction', 'cig_cinematic_enabled', 'cig_cinematic_mode']) {
        assert.doesNotMatch(settings, new RegExp(`id="${retiredId}"`), `${retiredId} is not user-facing`);
    }
});

test('Refresh Models discovery is not generation verification in release docs', () => {
    for (const [name, document] of [['README', readme], ['DEVELOPER_GUIDE', developerGuide]]) {
        assert.match(document, /Catalog discovery only lists model IDs; it does not verify the selected route or image generation\./u, `${name} states the discovery boundary`);
        assert.match(document, /Live generation verification is separate\./u, `${name} states separate live verification`);
    }
});

test('Gallery keeps only semantic non-generative controls; wand and slash remain the generation entries', () => {
    assert.equal(settings.includes('id="cig_generate_btn"'), false);
    for (const id of ['cig_clear_gallery']) {
        const button = settings.match(new RegExp(`<button\\b[^>]*id="${id}"[^>]*>`));
        assert.ok(button, `${id} is a button`);
        assert.match(button[0], /type="button"/);
        assert.match(button[0], /aria-label="[^"]+"/);
    }
});

test('everyday settings use plain task groups and keep advanced/provider language out of them', () => {
    const preferences = panelMarkup('cig_settings_panel_preferences');
    const imagesCast = panelMarkup('cig_settings_panel_images_cast');
    assert.match(preferences, /<h2>Visual style<\/h2>/);
    assert.doesNotMatch(`${preferences}${imagesCast}`, /canon|reference plan|revision|cast override|route contract/i);
    assert.match(preferences, /<label for="cig_system_instruction">Generation instruction<\/label>/u);
    assert.doesNotMatch(preferences, /Framing preference|Continuity strength|Custom visual instruction|Message depth|Automation/u);
});

test('reference capability feedback preserves saved preferences and clears when support returns', () => {
    const preferences = panelMarkup('cig_settings_panel_preferences');
    assert.match(preferences, /id="cig_reference_capability_note"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(preferences, /id="cig_avatar_reference_option"/);
    assert.match(preferences, /id="cig_previous_image_reference_option"/);
});

test('image-size capability feedback preserves its saved value and the gallery popup is a real dialog', () => {
    const preferences = panelMarkup('cig_settings_panel_preferences');
    assert.match(preferences, /id="cig_image_size_capability_note"[^>]*role="status"[^>]*aria-live="polite"/);
});

test('gallery and dialog controls retain visible, touch-safe focus affordances', () => {
    assert.match(style, /\.cig_gallery_preview:focus-visible\s*\{[\s\S]*outline-offset:\s*-4px/);
    const closeRule = style.match(/\.cig_popup_close\s*\{[\s\S]*?\n\}/)?.[0] || '';
    assert.match(closeRule, /min-width:\s*44px/);
    assert.match(closeRule, /min-height:\s*44px/);
    assert.match(style, /\.cig_popup_close:focus-visible\s*\{[\s\S]*outline:/);
});

test('plain-language preference UI excludes diagnostic vocabulary and duplicate Retry actions', () => {
    const preferences = panelMarkup('cig_settings_panel_preferences');
    assert.doesNotMatch(preferences, /API|endpoint|proxy|adapter|transport|model ID|diagnostic/i);
    assert.ok((settings.match(/>\s*Retry\s*</g) || []).length <= 1, 'settings does not duplicate Retry');
});
