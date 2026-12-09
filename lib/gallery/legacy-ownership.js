const isRecord = value => value !== null && typeof value === 'object';
const entries = value => isRecord(value) ? Object.entries(value) : [];
const identifiers = value => typeof value === 'string' || typeof value === 'number' && Number.isFinite(value);

function addId(set, value) {
    if (identifiers(value) && String(value)) set.add(String(value));
}

function addUrl(set, value) {
    if (typeof value === 'string' && value) set.add(value);
}

export function galleryArtifactId(item) {
    const id = item?.id || item?.assetId || item?.sourceMetadata?.artifactId;
    return identifiers(id) ? String(id) : typeof item?.url === 'string' && item.url ? `url:${item.url}` : null;
}

// Interpret only references that the old data already contains. No library
// migration, recovery execution, path access or settings writes live here.
export function collectLegacyOwnership(library = {}) {
    const ids = new Set();
    const urls = new Set();
    const assetIds = new Set();
    const addSource = source => {
        addId(ids, source?.galleryId);
        addId(ids, source?.galleryArtifactId);
        addUrl(urls, source?.url);
        addUrl(urls, source?.targetUrl);
    };
    for (const [identityKey, identity] of entries(library?.identities)) {
        for (const [, look] of entries(identity?.looks)) {
            if (!isRecord(look)) continue;
            const identityId = identifiers(identity?.id) && identity.id ? identity.id : identityKey;
            const lookId = identifiers(look.id) && look.id ? look.id : `look:${identityId}`;
            addId(assetIds, look.assetId || `asset:${lookId}`);
            addSource(look.source);
        }
    }
    for (const [, operation] of entries(library?.operations)) {
        addSource(operation);
        addId(assetIds, operation?.assetId);
        addId(assetIds, operation?.sourceAssetId);
        addId(assetIds, operation?.targetAssetId);
        for (const [, id] of entries(operation?.sourceAssetIds)) addId(assetIds, id);
        for (const [, mapping] of entries(operation?.mappings)) {
            addId(assetIds, mapping?.sourceAssetId);
            addId(assetIds, mapping?.assetId);
            addSource(mapping);
            addSource(mapping?.source);
        }
    }
    for (const [key, asset] of entries(library?.assets)) {
        const assetId = identifiers(asset?.id) ? String(asset.id) : '';
        if (!assetIds.has(key) && !assetIds.has(assetId)) continue;
        addSource(asset);
        addSource(asset?.source);
    }
    const isProtected = item => ids.has(galleryArtifactId(item)) || (typeof item?.url === 'string' && urls.has(item.url));
    return { ids, urls, isProtected };
}
