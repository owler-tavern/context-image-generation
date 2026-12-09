# M4 run UI and explicit Retry

Implemented on the v3 development branch. This is intercepted engineering evidence, not live-provider or release acceptance.

## Runtime contract

- Wand, slash and explicit Retry normalize into the same kernel, coordinator, paid-result admission and delivery path. No event observer, settings edit, image view or generated tag can dispatch Retry.
- `generationCoordinator.subscribe(listener,{includeTelemetry:true})` provides state transitions and coalesced telemetry invalidations. Public projections omit raw errors, prompts, image bytes and credentials; run UI selects only the required safe fields, not full coordinator plans/idempotency keys.
- Run rows attach to the validated originating message. Replaced/detached messages use a chat-scoped fallback; changed chats do not inherit old rows. Queued/preparing/provider-waiting requests have a per-run Cancel. Commit-start disables Cancel and shows Saving. The existing 15-second save wait releases its slot as save-indeterminate, retaining bytes and the actual chat fence until settlement.
- Save failures offer Save again and Download for that artifact. Retry is unavailable while a paid artifact is recoverable. Download never discards the recovery copy. Busy/network/5xx failures can offer paid Retry; auth/model failures navigate to the relevant connection/model setup. Capacity failures explain save/discard/wait without escalating to paid Retry.
- Elapsed time is factual, freezes on terminal completion, and updates outside the polite live status. Rendering preserves button identity/focus and disposes timers/subscriptions on teardown. Teardown also prevents late preparation from starting a paid request; it does not cancel committed persistence.

## Exact replay boundary

The session-only store holds cleaned effective scene/options and descriptors with SHA-256 fingerprints of actual materialized reference bytes, label/source/MIME, route configuration and instruction inputs. The host target fingerprint remains the existing target validator contract. No raw image, provider response, credential store or system prompt is retained in replay data. SHA-256 uses Web Crypto where available and a constant-scratch-space standard fallback for HTTP hosts, tested against Node crypto and NIST vectors.

Completed descriptors: at most 32, expiring at 30 minutes idle with least-recently-used eviction. A separate 32-active-descriptor cap bounds active metadata; it never evicts/cancels active requests. Original generation continues without Retry if descriptor capture/admission fails. The paid-artifact entry/byte store is separate and still admits before spending.

Retry resolves the same connection/model route, materializes current source descriptors for comparison, preserves the original effective scene/options, rechecks the captured target/configuration, and resolves the current credential immediately before dispatch. Reference, route, settings/instruction or target mismatch causes no paid request. The UI instead requires a visible current-message review. It checks the reviewed target/settings again after confirmation. User Retry after an ambiguous provider failure explicitly states that it is a new potentially charged request.

Rendering uses peek without extending idle expiry. User Retry touches its descriptor. Reload/eviction cannot promise exact replay; current-message generation remains available. Run IDs and descriptors come from the private session registry, never authorization inferred from image markup. Correction/source-image one-shot consent is still M6, not implemented by M4.

## Verification and limits

Full Node run: 651 passed. Full browser run: 116 passed before the final elapsed/teardown fix, followed by 9/9 relevant cases. Final CI runs 117 browser cases. Independent review completed three rounds with no remaining P1/P2 after fixes.

Browser cases cover exact full request equality for focused scenes, fresh credentials including rotation during held avatar preparation, target/route/model/reference changes, expiry/reload, duplicate Retry clicks, optional-cache failure, queued/active cancellation, all four layout widths, auth setup, stale-target Gallery recovery, indeterminate saves and teardown. Existing upload/Gallery failure and late-save tests remain in the full suite. No live key/provider, paid generation, host patch, main merge or release is part of these tests.

M5 viewer, M6 correction, M7 Details and M8 host/provider quality acceptance remain ahead. Existing native instruction-authority, DNS/backend and planning-asset release gates are unchanged.
