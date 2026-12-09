import { ownValue } from '../providers/safe-map.js';

export function materializeReferences(candidates = [], { assets = {} } = {}) {
    const references = [];
    const omitted = [];
    for (const candidate of candidates) {
        const asset = ownValue(assets, candidate.assetId);
        if (!asset || (!asset.url && !asset.data)) {
            omitted.push({ candidate, reason: 'missing-asset' });
            continue;
        }
        const materialized = { url: asset.url, mimeType: asset.mimeType };
        if (asset.data) materialized.data = asset.data;
        references.push({ ...candidate, asset: materialized });
    }
    return { references, omitted };
}
