# Paid-image recovery — M1b

The generation kernel reserves recovery storage before provider dispatch and retains decoded image bytes before optional provider bookkeeping or host writes. A host upload or recording failure leaves Save again, Download and Discard in Settings, independently of the optional Gallery toggle. Save again persists the existing result to Gallery; it does not regenerate or reattach to a changed message. Download keeps the recovery copy until explicit discard or confirmed persistence.

## Ownership and limits

The session-only store allows four entries / 96 MiB, including worst-case UTF-16 base64, bounded metadata and path storage. Each request reserves against the enforced 32 MiB decoded image limit (about 85.4 MiB retained representation). One maximum-bound dispatch fits; another is refused before spending until sufficient capacity is released or a small returned result shrinks its reservation. The budget bounds store accounting, not total browser heap or transient provider decoding copies. Visible unsaved results are never evicted.

Raw image bytes and captured host identity remain private to the active transaction/store. No new persistent base64 or credentials are written to Gallery. Stable IDs and canonical extensions identify upload checkpoints and Gallery upserts. Readback accepts only fixed same-origin host endpoints, bounded strict UTF-8 JSON, exact request shapes, and matching artifact ID/path plus captured chat/message identity.

## Indeterminate writes

After 15 seconds of delivery, the coordinator releases the generation slot while retaining the unresolved write's chat fence and image. Save again and Discard stay disabled until the write actually settles; Download remains available. A host write is never assumed cancelled. Late success releases recovery ownership once; late failure retains the image for explicit retry. Chat lifecycle epochs prevent a late upload from attaching after switching away and back. Queued cancellation cannot unlock another run's unresolved write.

A confirmed chat artifact does not wait on optional Gallery indexing. Its background callback receives only the saved path/metadata and a separately scoped telemetry wrapper, without retaining the generated artifact. Failed/stale chat delivery and slash output require durable Gallery confirmation. Own Gallery mutations and writes share an ordering fence through actual settlement; destructive Gallery actions are blocked while pending results exist. Unrelated host/extension or other-client settings writes are outside this fence.

## Session loss and remaining scope

Reload/closing loses unsaved session bytes; Settings states this, beforeunload warns, and page teardown clears ownership. A download can survive independently. Downgrading does not add durable raw-image recovery, and the release manifest remains unchanged.

Legacy scene-pending retry hardening, other M1b security findings, M0.5 source-test conversion, and M2's read-only historical-appearance/Gallery-clear replacement remain open. This slice does not activate automatic model discovery or paid generation replay. Browser coverage uses the real entry module with a simulated host and intercepted providers; live host/provider persistence remains unverified.

## Verification

1,092 Node tests and 29 Chromium browser cases pass. Recovery cases cover pre-spend capacity, competing reservations, upload and Gallery failures, retries without generation, stuck/late host saves, queued cancellation, stale target and A-to-B-to-A chat switching. Keyboard and layout checks run at 320, 768, 1024 and 1440 pixels. The final detached Gallery callback extraction passes 23 focused tests.
