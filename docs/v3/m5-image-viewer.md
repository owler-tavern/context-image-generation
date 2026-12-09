# M5 shared image viewer

The chat and Gallery entrypoints open the same read-only native dialog. Opening, browsing, zooming, downloading and closing cannot invoke generation. Correction and request Details remain M6/M7.

## Integration and contract

`lib/ui/image-viewer.js` exports `createImageViewer({ document, read, download? })`, returning `open({ items, index, opener })`, `close()` and `dispose()`. Items are snapshotted with their source and optional prompt. The reader is injected by host composition; the view has no settings, provider, persistence or generation dependencies.

Gallery navigation uses the selected history snapshot. Chat navigation uses CIG-owned media in the current chat and begins at the clicked message's active image; other host images are excluded. Browsing never changes `media_index`, writes chats or removes files. Existing inline swipes retain host behavior. Ownership metadata is only a presentation filter, never URL authorization. Gallery action indices are read from current DOM attributes, so a reused tile remains correct after removal/prepend.

The slash preview also opens the viewer when its result is a data URL or has not yet acquired a Gallery record. A changed/created chat closes the viewer. Nonpersisted pagehide disposes it.

## Media boundaries and lifetime

Every source is read through `readHostImage(..., { kind: 'gallery' })`, retaining narrow same-origin host paths, no redirects, raster signature/MIME validation and the 32 MiB image-byte cap. Inline sources use the same decoder. Stored URLs are never assigned directly to viewer image `src` or download `href`.

The viewer owns one current Blob/object URL. Navigation aborts the previous read and fences non-cooperating completions; close/dispose revokes the URL and clears the collection. Download uses the current validated Blob without another fetch and a fixed filename with canonical raster extension. It becomes available only after the browser successfully loads the raster. Decode/load/download failures use fixed text; late errors cannot overwrite a newer selection. These byte limits do not bound decoded pixel memory or total browser heap.

Explicit Close, native Escape, external native-dialog close and page teardown clean the same lifecycle. A queued old close event cannot clear an immediately reopened viewer. Escape capture is installed only while open, before document-level host handlers, and removed on cleanup; an already-installed window-level capture listener remains outside that ordering guarantee.

## Interaction and accessibility

Native dialog supplies top-layer modality, including inside an existing host popup. Previous/Next and arrow keys navigate without wrapping; Fit/Reset restore fit, zoom controls announce scale, and pointer pan/pinch is clamped. Pointer state clears on cancellation, lost capture, navigation and close. Touch controls remain visible and at least 44px. Gallery viewing and removal have separate hit targets, even in narrow tiles.

Closing restores the associated focusable opener, captured ancestor/chat scroll and window position. Disabling a focused navigation button moves focus to the available navigation control. Prompt text is optional, collapsed and rendered literally with a 4,000-character display cap; it is not a full request Details surface.

## Verification

Behavior coverage lives in `test/browser/v3-viewer.behavior.spec.js` and `v3-viewer-lifecycle.behavior.spec.js`: zero provider dispatch, empty/single/multiple images, chat ownership, keyboard focus, nested host document-capture Escape, scroll, download and failures, hostile sources/content, browser decode failure, wide/tall raster fit, stale reads, URL revocation, immediate reopen, external close and pagehide. Responsive screenshots use test output directories, not repository assets.

The orphaned old popup controller, its mock-DOM test and popup styles were removed after real-browser replacement coverage landed. Node entrypoint-source readers remain zero. Final suite results are recorded in STATUS.md. Independent scoped review found no remaining P1/P2 after three rounds of corrections.

All engineering tests use an intercepted host fixture; no live provider call, paid generation, installed-runtime deployment or release bump is part of M5. Physical touch gestures, actual host popup integration, provider quality and the existing release gates still require live acceptance.
