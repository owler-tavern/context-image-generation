import { test, expect } from '@playwright/test';
import { installHost, imageResponse } from './host-fixture.js';

const settings = {
    provider: 'linkapi',
    model: 'gemini-2.5-flash-image',
    provider_keys: { linkapi: 'fixture-key' },
    use_avatars: false,
    previous_image_opt_in_version: 1,
};
const details = (page, field) => page.locator(`[data-details="${field}"]`);

test('a detached run opens its Gallery record after the target message is replaced', async ({ page, context }) => {
    let finish;
    const host = await installHost({
        page, context, initialSettings: settings,
        providerHandler: async route => {
            await new Promise(resolve => { finish = resolve; });
            await route.fulfill({ json: imageResponse });
        },
    });
    await host.load();
    await page.evaluate(() => { host.context.chat[0].mes = 'Original scene at the station'; });
    await page.locator('.cig_message_gen').click();
    await expect.poll(() => Boolean(finish)).toBe(true);
    await page.evaluate(async () => {
        host.context.chat[0] = {
            mes: 'Replacement at the same index',
            extra: { media_index: 0, media: [{
                url: '/fake/replacement.png',
                cig_owner: 'context-image-generation',
                cig_artifact_id: 'replacement-image',
                cig_generation_record: { schema: 1, artifactId: 'replacement-image', scene: 'Replacement image scene' },
            }] },
        };
        await host.emit('character_rendered', 0);
    });
    finish();

    const galleryRun = page.locator('#cig_run_panel .cig-run');
    await expect(galleryRun).toHaveAttribute('data-state', 'saved-to-gallery');
    await galleryRun.getByRole('button', { name: 'Details', exact: true }).click();
    await expect(details(page, 'scene')).toContainText('Original scene at the station');
    await expect(details(page, 'generation')).toContainText('Saved to Gallery; not attached');
    await expect(details(page, 'edit-scene')).toBeHidden();

    await details(page, 'close').click();
    await page.locator('.mes .cig-run').getByRole('button', { name: 'Details', exact: true }).click();
    await expect(details(page, 'scene')).toHaveText('Replacement image scene');
    expect(host.providerCalls).toHaveLength(1);
    expect(host.errors).toEqual([]);
    expect(host.unexpected).toEqual([]);
});

test('periodic refresh keeps a focused Cancel and leaves existing siblings in place', async ({ page, context }) => {
    let finish;
    await page.clock.install();
    const host = await installHost({
        page, context, initialSettings: settings,
        providerHandler: async (route, calls) => {
            if (calls.length === 2) await new Promise(resolve => { finish = resolve; });
            await route.fulfill({ json: imageResponse });
        },
    });
    await host.load();
    await page.evaluate(() => host.commands.find(cmd => cmd.name === 'proimagine').callback({}, 'First image'));
    const rows = page.locator('#cig_run_panel .cig-run');
    await expect(rows.first()).toHaveAttribute('data-state', 'saved-to-gallery');
    await page.evaluate(() => { void host.commands.find(cmd => cmd.name === 'proimagine').callback({}, 'Second image'); });
    await expect.poll(() => Boolean(finish)).toBe(true);
    await expect(rows).toHaveCount(2);
    const cancel = rows.last().getByRole('button', { name: 'Cancel', exact: true });
    await page.locator('#cig_run_panel').evaluate(panel => {
        const sibling = document.createElement('div');
        sibling.id = 'fixture-panel-sibling';
        panel.append(sibling);
        window.panelMutations = [];
        new MutationObserver(records => window.panelMutations.push(...records)).observe(panel, { childList: true });
    });
    await cancel.focus();
    await page.clock.fastForward(2100);
    await expect(cancel).toBeFocused();
    await expect(rows.last().locator('.cig-run-elapsed')).toContainText('2s');
    expect(await page.evaluate(() => window.panelMutations.length)).toBe(0);
    await expect(page.locator('#cig_run_panel > :last-child')).toHaveAttribute('id', 'fixture-panel-sibling');
    finish();
    await expect(rows.last()).toHaveAttribute('data-state', 'saved-to-gallery');

    expect(host.providerCalls).toHaveLength(2);
    expect(host.errors).toEqual([]);
    expect(host.unexpected).toEqual([]);
});

for (const optedIn of [true, false]) {
    test(`scene edit dispatches literal text with previous-image opt-in ${optedIn ? 'on' : 'off'}`, async ({ page, context }) => {
        const png = imageResponse.responseContent.parts[0].inlineData.data;
        const previous = {
            id: 'previous-image',
            chatId: 'test-chat',
            chatKey: JSON.stringify(['test-chat', null, 'fixture.png']),
            imageData: png,
            mimeType: 'image/png',
        };
        const host = await installHost({ page, context, initialSettings: {
            ...settings, use_previous_image: optedIn, gallery: [previous],
        } });
        await host.load();
        await page.evaluate(async () => {
            host.context.chat[0].mes = 'Current message';
            host.context.chat[0].extra = { media_index: 0, media: [{
                url: '/fake/original.png',
                cig_owner: 'context-image-generation',
                cig_artifact_id: 'original-image',
                cig_generation_record: { schema: 1, artifactId: 'original-image', scene: 'Original scene' },
            }] };
            await host.emit('character_rendered', 0);
        });

        await page.locator('.mes .cig-run').getByRole('button', { name: 'Details', exact: true }).click();
        await details(page, 'edit-scene').click();
        await details(page, 'scene-draft').fill('A wooden sign painted <EXIT> beside &lt;ENTRANCE&gt;.');
        await details(page, 'generate-scene').click();
        await expect.poll(() => page.evaluate(() => host.context.chat[0].extra.media.length)).toBe(2);

        expect(host.providerCalls).toHaveLength(1);
        const payload = JSON.stringify(host.providerCalls[0]);
        const scene = 'A wooden sign painted <EXIT> beside &lt;ENTRANCE&gt;.';
        expect(payload).toContain(scene);
        expect(payload).not.toContain('Original scene');
        expect(payload.includes(`data:image/png;base64,${png}`)).toBe(optedIn);
        const [original, edited] = await page.evaluate(() => host.context.chat[0].extra.media.map(entry => entry.cig_generation_record));
        expect(original.scene).toBe('Original scene');
        expect(edited.scene).toBe(scene);
        expect(edited.references.used.map(ref => ref.role)).toEqual(optedIn ? ['legacy-previous'] : []);
        await expect(page.locator('.mes .cig-run')).toHaveAttribute('data-state', 'completed');
        await page.locator('.mes .cig-run').getByRole('button', { name: 'Details', exact: true }).click();
        await details(page, 'edit-scene').click();
        await expect(details(page, 'scene-draft')).toHaveValue(scene);
        await details(page, 'generate-scene').click();
        await expect.poll(() => page.evaluate(() => host.context.chat[0].extra.media.length)).toBe(3);
        await expect(page.locator('.mes .cig-run')).toHaveAttribute('data-state', 'completed');
        expect(host.providerCalls).toHaveLength(2);
        expect(JSON.stringify(host.providerCalls[1])).toContain(scene);
        expect(await page.evaluate(() => host.context.chat[0].extra.media[2].cig_generation_record.scene)).toBe(scene);

        expect(host.errors).toEqual([]);
        expect(host.unexpected).toEqual([]);
    });
}
