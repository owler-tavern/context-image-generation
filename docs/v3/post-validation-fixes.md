# Privacy and post-validation fixes

This candidate targets v3 and retains the existing release gates. PR #32 separately prevents saved Custom API credentials from following newly introduced server origins and explicitly omits browser cookies/referrers on direct provider POSTs. Neither candidate changes the manifest or promotes main.

| Finding | Resulting behavior |
| --- | --- |
| Previous-image privacy | Only a resolved matching character/group chat key and chat ID permit automatic reuse. Unscoped legacy records remain visible. Captured metadata survives late recovery, reload and immediate slash-preview edits. |
| #25 Stale Details | A detached/recovered run cannot open an unrelated replacement message image. Its own retained/Gallery record remains available. A failed later run may still describe the currently displayed attachment on a validated message, as specified by the existing product behavior. |
| #26 Status focus | Refresh updates the existing row without moving it to compete with another extension's sibling. Focus stays on the existing controls. |
| #27 Host errors | Provider text is used privately for bounded classification and discarded before an error crosses the adapter. Fixed UI copy preserves status, provider/model attribution, network/authentication and safe repeated normalization. |
| #28 Scene preferences | A scene edit uses an explicitly opted-in previous image within verified context, while retaining opt-out and provider limits. Foreign/legacy Gallery context does not acquire private references. |
| #29 Scene text | The bounded plain-text editor trims boundaries and normalizes line endings at capture. Literal angle brackets and entity spellings survive dispatch, recording, reopening and unchanged resubmission. Originals remain unchanged. |
| #30 Incomplete images | Inline/data-URL and downloaded generation artifacts require complete bounded raster container structure before upload/persistence. Byte-sniffed MIME correction remains supported. Invalid artifacts produce fixed provider-response errors, not network errors. |

Raster checks cover PNG chunk framing and final image/end chunks, JPEG bounded segments/scan termination, GIF framed image data/trailer, WebP RIFF/image chunks, and AVIF bounded boxes with metadata/image-data presence. They do not fully decode compressed pixels, validate CRC/entropy integrity, or guarantee that every malformed container is rejected. Complete generated specimens include progressive and animated variants in independent review. No new production dependency is introduced.

Default regressions cover the former defect probes; failures are asserted through real entry points or production adapters. Synthetic signature-only positive fixtures were replaced with complete raster specimens. Browser fixtures intercept all provider traffic. Recovery tests await the receipt/terminal state instead of hiding callbacks still in flight. Independent review caught additional callback-signal and immediate-preview ownership edges; both now have regressions.

Validation results are recorded in the PR and accompanying local evidence. Passing automated checks are not installed-host or paid-provider acceptance. No real settings export was read. Existing historical validation reports remain descriptions of their pinned baseline and should not be read as the status of this candidate.
