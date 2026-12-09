import test from 'node:test';
import assert from 'node:assert/strict';
import { collectLegacyOwnership } from '../lib/gallery/legacy-ownership.js';
import { stageGalleryMutation, stageGalleryRestoration, persistGalleryMutation } from '../lib/gallery/transactions.js';

function fixture() {
    return {
        rp_library: {
            identities: { person: { looks: [{ id: 'look', assetId: 'asset' }] } },
            assets: { asset: { id: 'asset', source: { galleryId: 'inline', url: 'data:image/png;base64,AAAA' } }, pending: { source: { galleryId: 'pending', url: '/pending.png' } } },
            operations: { migration: { status: 'pending-migration', sourceAssetIds: ['pending'], mappings: [{ sourceAssetId: 'pending' }], targetUrl: '/target.png' } },
        },
        gallery: [{ id: 'inline', url: 'data:image/png;base64,AAAA' }, { id: 'pending', url: '/pending.png' }, { id: 'other', url: '/other.png' }],
    };
}

test('clear preserves referenced inline and pending records without modifying historical data', async () => {
    const settings = fixture(), before = structuredClone(settings);
    const staged = stageGalleryMutation({ settings, kind: 'clear' });
    assert.deepEqual(settings, before);
    assert.deepEqual(staged.gallery, []);
    assert.deepEqual(staged.archive, before.gallery.slice(0, 2));
    let stored;
    const result = await persistGalleryMutation({ settings, staged,
        saveSettings: async candidate => { stored = structuredClone(candidate); },
        readSettings: async () => ({ status: 'confirmed', settings: stored }),
    });
    assert.equal(result.status, 'confirmed');
    assert.deepEqual(settings.rp_library, before.rp_library);
    assert.equal(JSON.stringify(stored).match(/AAAA/g).length, 1);
    assert.equal(collectLegacyOwnership(settings.rp_library).urls.has('/target.png'), true);
});

test('failure or uncertain readback never confirms or destroys original records', async () => {
    for (const mode of ['save', 'read', 'missing', 'different']) {
        const settings = fixture(), before = structuredClone(settings);
        const staged = stageGalleryMutation({ settings, kind: 'clear' });
        const result = await persistGalleryMutation({ settings, staged,
            saveSettings: async () => { if (mode === 'save') throw Error('failed'); },
            readSettings: async () => { if (mode === 'read') throw Error('failed'); return mode === 'missing' ? { status: 'indeterminate' } : { gallery: [{ id: 'newer' }], legacy_gallery_archive: staged.archive }; },
        });
        assert.equal(result.status, 'indeterminate', mode);
        assert.deepEqual(result.original.gallery, before.gallery);
        assert.deepEqual(settings, before);
    }
});

test('delete and trim archive protected evictions, retain existing archives, and bound active Gallery', () => {
    const settings = fixture(); settings.legacy_gallery_archive = [{ id: 'earlier', url: '/earlier' }];
    const deleted = stageGalleryMutation({ settings, kind: 'delete', targetId: 'inline' });
    assert.deepEqual(deleted.archive, [settings.legacy_gallery_archive[0], settings.gallery[0]]);
    const trimmed = stageGalleryMutation({ settings, kind: 'trim', limit: 1 });
    assert.deepEqual(trimmed.gallery, [settings.gallery[0]]);
    assert.deepEqual(trimmed.archive, [settings.legacy_gallery_archive[0], settings.gallery[1]]);
    assert.deepEqual(settings.rp_library, fixture().rp_library);
});

test('default trim caps active records at fifty while preserving a referenced eviction', () => {
    const settings = fixture();
    settings.gallery = Array.from({ length: 50 }, (_, i) => ({ id: `ordinary-${i}` })).concat(settings.gallery[0]);
    const result = stageGalleryMutation({ settings, kind: 'trim' });
    assert.equal(result.gallery.length, 50);
    assert.deepEqual(result.archive, [settings.gallery[50]]);
});

test('ownership tolerates malformed pending operation data and resolves legacy look fallbacks', () => {
    const settings = {
        rp_library: {
            identities: { person: { looks: [{ id: 'old-look' }, { id: 'numeric-look', assetId: 42 }] } },
            assets: { 'asset:old-look': { source: { galleryId: 'old' } }, fallback: { id: 42, source: { galleryId: 12 } } },
            operations: { malformed: { sourceAssetIds: { bad: null }, mappings: 34 } },
        },
        gallery: [{ id: 'old' }, { id: 12 }, { id: 'ordinary' }],
    };
    const before = structuredClone(settings);
    const result = stageGalleryMutation({ settings, kind: 'clear' });
    assert.deepEqual(result.archive, before.gallery.slice(0, 2));
    assert.deepEqual(settings, before);
});

test('trim keeps record identity for incremental Gallery rendering', () => {
    const settings = fixture();
    const result = stageGalleryMutation({ settings, kind: 'trim', limit: 1 });
    assert.equal(result.gallery[0], settings.gallery[0]);
});

test('restoration preserves unidentified multiplicity and newer conflicting records without duplicating moved inline payloads', () => {
    const inline = { imageData:'old-inline', mimeType:'image/png' };
    const old = { id:'same', imageData:'old' }, newer = { id:'same', imageData:'new' };
    const restored = { id:'restored', imageData:'retained' }, archived = { id:'archive', imageData:'historical' };
    const settings = { gallery:[newer, inline], legacy_gallery_archive:[old, restored, archived] };
    const original = { gallery:[old, inline, inline, restored], archive:[archived] };
    const snapshot = structuredClone({ settings, original });
    const result = stageGalleryRestoration({ settings, original });
    assert.deepEqual(result.gallery, [newer, inline, inline, restored]);
    assert.deepEqual(result.archive, [old, archived]);
    assert.deepEqual(stageGalleryRestoration({ settings:{gallery:result.gallery, legacy_gallery_archive:result.archive}, original }), result);
    assert.deepEqual({settings,original},snapshot);
});

for (const id of [undefined, 'duplicate']) {
    test(`delete targets the captured visible record when artifact IDs are ${id || 'missing'}`, () => {
        const first = { ...(id ? {id} : {}), imageData:'first' }, second = { ...(id ? {id} : {}), imageData:'second' };
        const settings = {gallery:[first,second]};
        const staged = stageGalleryMutation({settings,kind:'delete',targetItem:second});
        assert.deepEqual(staged.gallery,[first]); assert.deepEqual(staged.removed,[second]);
        const replaced = {gallery:[first,{...second,imageData:'newer'}]};
        assert.deepEqual(stageGalleryMutation({settings:replaced,kind:'delete',targetItem:second}).removed,[]);
    });
}
