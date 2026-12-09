# Retained media and persistence safeguards — M1a/M1b

## Host media boundary

Gallery, previous-image references and character/persona avatar reads share a bounded raster reader. It validates known same-origin host paths before I/O: user image files, character/user avatar files and the exact thumbnail-avatar route. Schemes, external authorities, traversal, control characters and arbitrary host endpoints cannot become image reads. Redirects are refused. Supported raster signatures determine canonical MIME; active/unknown content is rejected. Inline historical Gallery data is validated before use. Failed reads do not fall back to an unvalidated URL.

Each read is bounded to 32 MiB and honors caller cancellation. Previous-image cancellation now reaches the actual read, and its outgoing MIME reflects the validated data rather than a historical label. There is no provider-generation deadline.

Gallery thumbnails and the existing viewer render private blob URLs only after validation. Visibility-driven loading retains at most 12 resources and 64 MiB of decoded payload accounting, with conservative 32 MiB admission reservations and two concurrent reads. Leaving visibility, removing a tile, closing a viewer and page teardown abort/revoke ownership. Late responses cannot repaint a removed image. Viewer priority can temporarily displace a thumbnail; closing it restores the still-visible thumbnail. These limits bound this cache and its reads, not total browser heap, DOM size, or raster pixel-decompression cost.

## Retained scene persistence

Automatic retries are serialized and limited to five attempts with delays of 1.5, 3, 6, 12 and 24 seconds. Unsettled writes are not retried in parallel. Exhaustion notifies once and preserves pending data. Chat changes cancel prior work; returning to that chat requires the explicit Retry pending chat saves action. Reload/manual actions can start a new budget; this is not an unlimited unattended loop. Up to 128 keys retain cancellation/exhaustion bookkeeping. Automatic admission never evicts it; an explicit manual retry can reclaim an inactive history entry.

Records are scoped to captured character-avatar/chat filename or group/chat identity. Valid legacy filename-keyed records can migrate to scoped keys without changing their scene data; ambiguous records without captured identity remain inert and preserved, including on manual retry. Auto-retry capture also refuses records above 64 KiB. Queue/removal compare the complete expected record, so an older attempt cannot overwrite or delete its replacement. A trusted captured baseline permits retry after a failed write rolls state back; unknown newer active state is not replaced.

Full wand delivery and retained scene writes share a captured-chat fence through actual settlement. Other chats have independent fences. A confirmed image receipt can retire superseded scene work only if the same readback confirms the applied replacement state. Pending cleanup is optional background settings work and does not hold paid image bytes or delay a confirmed image's completion.

These guarantees order participating extension writes; they do not control unrelated host/extensions or another client's persistence. Appearance and visible-canon retry systems are assigned to M2 removal and remain outside this retained controller.

## Response and catalog limits

Retained host generation responses use the shared 48 MiB success JSON / 64 KiB error reader with strict UTF-8 and JSON parsing. Useful host errors retain attribution through exact-credential scrubbing before truncation. Malformed bodies are never echoed. Compatibility inspection reads at most 4 MiB of the host frontend script, refusing redirects and returning an unavailable/unknown result on invalid data.

Model merges/adds refuse growth above 1,000 saved records per provider/connection, before mutation. No automatic eviction or selected-model replacement occurs on refusal; old oversized collections remain readable and can shrink. The UI reports capacity and does not publish discovery success/evidence for a refused merge. This is a storage boundary, not M3 automatic discovery.

## Diagnostics, local routes and developer tools

Diagnostic logging is off by default. Enabling it permits only fixed event identifiers, allowlisted categories and integer HTTP statuses. Raw error objects, bodies, request IDs, paths, prompts, images and credentials are omitted. Browser-generated resource errors and host-owned output are not controlled by this extension logger.

The existing local HTTP warning now covers every configured generation origin as well as the catalog origin. Intentional HTTP loopback configurations still work. No DNS pinning or host-side proxy enforcement is claimed.

The offline host-source verifier requires --trust-host-source before reading/executing host files and explains that node:vm is not a sandbox. Patching creates a unique backup directly in the system temporary directory. Fixture-only tests verify refusal, explicit acknowledgment, unique backups and exact restoration. No installed host was executed or patched. See host-tool-trust.md and HOST_GEMINI_FIX.md for operator instructions.

## Verification and remaining gates

Independent Sol reviews found no remaining P1/P2 in the scoped media/retry changes and ancillary tail. Browser tests exercise the real entry module with intercepted providers and simulated host persistence. They cover active/unsafe media, redirects, reference MIME, cancellation, retry exhaustion/manual reset, newer-state preservation, confirmed replacement retirement, debug controls, capacity refusal, local warnings and avatar payloads.

The avatar source-contract file is fully replaced by behavior tests. Two additional startup/Gallery assertions are replaced; 28 original source-consuming files still have remaining seams. M0.5 is not complete. M0 assets/live baseline, host DNS/proxy acceptance, the native system-instruction boundary, M2 retirement and M3–M8 product work remain open. Live host/provider quality and installed-host behavior remain unverified. No v3 release or installed extension change.

Final validation: **1,164 Node tests and 62 Chromium browser cases passed**. New Troubleshooting controls fit at 320/768/1024/1440 pixels and keyboard focus moves from diagnostic logging to manual retry. Independent scoped reviews passed, including 28 media/retry checks, 31 ancillary trust/local-route/compatibility checks and final encoded-filename boundary checks. A final strict delimiter guard is verified by focused reader tests and CI. No new dependency was added in this slice.
