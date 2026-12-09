import { collectLegacyOwnership, galleryArtifactId } from './legacy-ownership.js';

const clone = value => value === undefined ? undefined : structuredClone(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

/** Compute a record-only change; referenced evictions move to the archive. */
export function stageGalleryMutation({ settings = {}, kind, targetId, targetItem, limit = 50 } = {}) {
    const gallery = Array.isArray(settings.gallery) ? settings.gallery : [];
    const archive = Array.isArray(settings.legacy_gallery_archive) ? [...settings.legacy_gallery_archive] : [];
    const ownership = collectLegacyOwnership(settings.rp_library);
    if (!['clear', 'delete', 'trim'].includes(kind)) throw new TypeError('Unknown Gallery mutation.');
    if (kind === 'trim' && (!Number.isInteger(limit) || limit < 0)) throw new TypeError('Invalid Gallery limit.');
    const targetIndex = kind === 'delete' ? (targetItem
        ? (gallery.includes(targetItem) ? gallery.indexOf(targetItem) : gallery.findIndex(item => same(item, targetItem)))
        : gallery.findIndex(item => galleryArtifactId(item) === targetId)) : -1;
    let index = -1;
    const retained = [], removed = [];
    for (const item of gallery) {
        index += 1;
        const remove = kind === 'clear' || (kind === 'trim' && retained.length >= limit)
            || (kind === 'delete' && index === targetIndex);
        if (!remove) { retained.push(item); continue; }
        removed.push(item);
        if (ownership.isProtected(item) && !archive.some(existing => same(existing, item))) archive.push(item);
    }
    return { gallery: retained, archive, removed };
}

/** Save and verify only Gallery fields. The caller serializes mutations. */
export async function persistGalleryMutation({ settings, staged, saveSettings, readSettings } = {}) {
    if (!settings || !staged || typeof saveSettings !== 'function' || typeof readSettings !== 'function') throw new TypeError('Gallery transaction dependencies are required.');
    const original = { gallery: clone(settings.gallery), archive: clone(settings.legacy_gallery_archive) };
    const candidate = { gallery: clone(staged.gallery), legacy_gallery_archive: clone(staged.archive) };
    try {
        await saveSettings(candidate);
        const read = await readSettings();
        const persisted = read?.status === 'confirmed' ? read.settings : read;
        if (!persisted || (read?.status && read.status !== 'confirmed')) return { status: 'indeterminate', original, candidate };
        if (same(persisted.gallery, candidate.gallery) && same(persisted.legacy_gallery_archive, candidate.legacy_gallery_archive)) {
            return { status: 'confirmed', original, candidate };
        }
        return { status: 'indeterminate', original, candidate };
    } catch (error) {
        return { status: 'indeterminate', original, candidate, error };
    }
}

/** Restore uncertain history without replacing newer records or duplicating moved payloads. */
export function stageGalleryRestoration({ settings = {}, original = {} } = {}) {
    const current = Array.isArray(settings.gallery) ? settings.gallery : [];
    const originals = Array.isArray(original.gallery) ? original.gallery : [];
    const ids = new Set(current.map(galleryArtifactId).filter(Boolean));
    const gallery = [...current];
    const unidentified = new Map();
    for (const item of current) if (!galleryArtifactId(item)) {
        const key = JSON.stringify(item); unidentified.set(key, (unidentified.get(key) || 0) + 1);
    }
    for (const item of originals) {
        const id = galleryArtifactId(item);
        if (id) { if (!ids.has(id)) gallery.push(item); }
        else {
            const key = JSON.stringify(item), count = unidentified.get(key) || 0;
            if (count) unidentified.set(key, count - 1); else gallery.push(item);
        }
    }
    const oldArchive = Array.isArray(original.archive) ? original.archive : [];
    const archive = (Array.isArray(settings.legacy_gallery_archive) ? settings.legacy_gallery_archive : [])
        .filter(item => oldArchive.some(old => same(old, item)) || !gallery.some(restored => same(restored, item)));
    for (const item of oldArchive) if (!archive.some(existing => same(existing, item))) archive.push(item);
    for (const item of originals) if (galleryArtifactId(item) && ids.has(galleryArtifactId(item)) && !current.some(existing => same(existing, item)) && !archive.some(existing => same(existing, item))) archive.push(item);
    return { gallery, archive };
}
