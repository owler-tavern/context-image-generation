# M7 request Details and reference previews

Details is optional and read-only, available from the selected chat/Gallery/Preview artifact or a terminal/recoverable run. No view, copy, preview or diagnostics action can invoke generation. All six approved UI concepts are now implemented; live acceptance/release remains M8.

## Facts and privacy

`projectRequestDetails` copies only supported generation-record fields. Requested and dispatched options are separate from actual image dimensions. PNG IHDR, JPEG SOF, GIF and WebP metadata are read from the already bounded, validated image bytes on inline and URL-result paths without allocating decoded pixels. Malformed/unsupported metadata, including AVIF dimensions, stays unknown. Header dimensions do not prove image quality or likeness.

Provider result and delivery are separate: a generated image may still be retained for recovery or have an uncertain save. Run Details derives delivery from coordinator/pending ownership; a persisted viewer artifact indicates its stored chat/Gallery association. Historical records with unavailable facts show truthful fallback text, never reconstructed setup or current-avatar evidence.

New extension-owned records, compact Gallery/chat labels and scene metadata redact then-active/captured credentials before field truncation, so rotation does not expose an old credential from those new records. The display projection also redacts exact currently known extension credentials, credential-shaped/query values, payload-like strings and links. It preserves safe scene line breaks. Historical data is not rewritten; an unknown old unshaped credential cannot be recovered from its value alone. User chat text itself is not edited.

Copy uses only the displayed sanitized scene. Diagnostics is a separate strict structural allowlist and never includes the full Details record or scene. Its string values and dynamic discovery keys are sanitized before field limits. Bounded generation-time plan inspections preserve masking across credential rotation; missing inspections are omitted instead of replaced with unsafe raw plans. Static schema field names remain unchanged. Advanced plan inspection uses the same masking.

## Reference preview ownership

`createReferencePreviewCache` stores validated private Uint8Arrays for the final selected references actually sent by image-consuming adapters. Transport-unsupported references are recorded as omitted. Failed/unconfirmed requests do not claim confirmed used-image evidence. Provider response completion transfers optional preview ownership from the execution to the cache before host persistence, allowing Details for paid results whose save fails or stalls.

The cache retains at most eight completed-generation entries and 8 MiB of binary image payload, with bounded descriptors and ten-minute idle LRU expiration. It skips oversized previews; it never grows the budget or fetches a changed current avatar. This is separate from the pending paid-image store, Gallery thumbnail views, viewer Blob and replay store. The payload limit does not cap total JS heap, temporary base64 conversion or decoded pixels.

A proactive timer removes idle entries. Added/updated entries may refresh an open view; expiry/eviction/removal invalidates it and revokes preview object URLs. A delayed earlier preview promise cannot restore expired imagery. Private final reference positions and identifiers match previews; redacted display strings never serve as identity keys. URLs are created only for the visible Details instance and released on invalidation, close and teardown. Preview failure shows Preview unavailable. Reload loses previews; their lifetime is shorter than Retry's 30-minute window.

Session-only request records and safe diagnostic plan inspections are each bounded to the newest 32 entries; they retain no images or credentials. Persisted successful artifact records remain the durable source. Page teardown clears these private maps, cache timers/subscriptions and view state.

## UI and verification

The native dialog supports nested viewer modality, Escape/Tab, scroll/focus restoration, external native close and immediate reopen. A bounded keyboard-focusable scene region keeps Copy and metadata reachable for long text; Close stays visible. Closing clears hidden text and image resources. Async Copy and preview work is fenced across navigation/reopen.

Node tests cover projection privacy, newline preservation, cache limits/expiry/events/identity, bounded dimension parsers and inline/URL parity, plus diagnostics redaction before caps. Real-entry browser cases cover selected identity, hostile labels/scene, credential rotation and cap boundaries, actual dimensions, provider/delivery distinction, paid-upload failure, captured previews/reload/expiry, diagnostics privacy and no paid side effects. Four responsive widths and keyboard/nested lifecycle cases are exercised; screenshots are test output artifacts, not repository assets.

Final suite results are in STATUS.md and the milestone PR. Independent review found no remaining P1/P2 after fixes. Tests use intercepted providers and host persistence, not live paid generation. Actual host/device behavior, live quality/likeness and remaining packaging/security release gates remain M8.
