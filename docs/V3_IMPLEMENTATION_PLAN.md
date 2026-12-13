# Context Image Generation v3 — Implementation Plan

> Status: M6 correction and M7 request Details are built; engineering verification is recorded in STATUS.md. M8 release/live host/provider acceptance remains ahead.
> Date: 2026-12-08. Target branch: `v3`. Target release: `3.0.0`.
> Base: `codex/v2.5` at `02ac2e7a1e27b1b68dbc44bb5df60694e70bc283`, preserving its selected-passage/menu fix. `main` is still `1.7.1` (the premature v2.5 merge was reverted); see [Branching and release path](#branching-and-release-path).
> Product owner decisions: five providers + Custom API, global host-avatar references, Preview + Gallery, removal of adjacent story tools, and all six UI concepts.
> This plan combines the full [engineering/security audit](REVIEW_AND_PLAN.md) with the approved UI work. It supersedes that document's older execution scope and deferred classification only for the six approved concepts.

## 1. Product outcome and scope

**North star: image generation is straightforward for the end user. Configure once, then illustrate a message or selected passage with one click.**

Detailed, infrequently changed configuration belongs in Settings/Preferences. Everyday generation stays in the conversation. Users do not need to understand provider transports, prompt assembly, or reference routing.

### Included in v3

- Five built-ins: Google AI Studio (`makersuite`), OpenRouter, OpenAI/ChatGPT Image, LinkAPI, TokenReply; plus existing compatible Custom API connections.
- Provider catalog refresh, search, manual model IDs, supported options, and saved connection/model preferences. Automatic population of new catalog entries is part of M3; see [automatic model discovery](v3/automatic-model-discovery.md).
- Wand and slash generation, inline status/Cancel, explicit Retry, image viewing/downloading, optional correction, and details on demand.
- A global **Use avatar references** toggle: the active character avatar and active user-persona avatar; deterministic host group avatars in group chats. No per-character configuration.
- An independent **Use previous image** preference. Correction may separately opt into its source image for that request.
- Preview + Gallery without the extras master switch.
- Security, reliability, architecture, compatibility, and regression work in Section 6, including every original audit ID.

### Removed, with historical data preserved

Appearance Memory, saved looks/bindings, Cinematic Suggestions and automation/staging, Story Memory, dead Improve tools, per-character source selectors/pinning/readiness/cast corrections, heuristic scene-cast avatar filtering, extra experimental provider presets, and unavailable future-server stubs.

Retirement includes loaders, handlers, observers, recovery/migration jobs, retry schedulers, cleanup jobs, and prompt/reference effects. Old settings, chat metadata, and files remain inert rollback data.

### Outside this release

Automatic generation from model-written tags, automatic paid generation retries, replacement story/appearance libraries, video, extra built-in providers, mandatory prompt review or an extra prompt-writing LLM, custom regex editors, framing modes, style-preset libraries, usage/cost accounting, and bulk Gallery export. The approved correction dialog is included; unrelated historical backlog items remain deferred.

Host navigation and sample character artwork in the mockups are illustrative. Implement the extension surfaces within the existing host/theme, without rebuilding TauriTavern/SillyTavern or promising identical shell styling.

## 2. Baseline and evidence

- GitHub branch creation triggered the unchanged baseline's [Tests run](https://github.com/owler-tavern/context-image-generation/actions/runs/48129647742): **942 passed, 39 failed / 981**. Logs show route-evidence rejection; this is not proof that the user's working LinkAPI route fails.
- The user reports: refresh LinkAPI connection/catalog → choose an available Gemini model → enable avatar references → generate successfully. Record exact model, connection type, host version and route without collecting secrets before changing that path.
- The local reviewed installation was one selected-passage fix behind the remote base. Comparison matched 211 runtime/test files; `index.js` differed. The isolated v3 worktree uses the remote base, preserving that newer fix.
- The route-evidence hotfix is completed separately: only sanitized probe observations age out after 90 days; shipped static contracts and configured declarations do not. Configured declarations remain configured, schema/revision/confirmation checks remain, and future probes are rejected.
- Hotfix verification: **989 passed, 0 failed**, including eight new lifetime regressions. Independent source review found no blockers. GitHub CI evidence is recorded in `docs/STATUS.md` once completed.
- Runtime implementation has started with partial browser-harness and bounded-response/raster-validation slices; consult STATUS.md for exact evidence. All six UI implementations and remaining audit work remain planned. No live-host exploit demonstration or paid provider generation has been performed by the agent.

The full original review is retained alongside this plan, including its evidence limitations. Treat security scenarios as findings to reproduce/verify, not new live exploit confirmations. Do not equate a mock response, passing unit tests, catalog listing, or declared support with provider-generated quality.

### Branching and release path

- **Updated decision from Sarath, 2026-12-10:** keep exactly two persistent remote branches: `main` for stable releases and `v3` for development/testing. PR #24 integrates the former M8 candidate; `codex/v3`, `codex/v3-m8`, `codex/v2.5`, `v2`, and the obsolete settings redesign branch are retired after their exact tips and complete histories are archived in a verified recovery bundle.
- Build and test on `v3`; promote it to `main` through a release PR only after M8 release acceptance. Do not create persistent milestone branches. `main` still upgrades directly from `1.7.1` to `3.0.0`; consolidation does not release v3 or merge it to `main`.
- v2.5 is no longer a maintained branch. Its pinned historical commit and loader fixtures remain the migration/rollback baseline; any future backport would require a separate explicit decision.
- Settings migration must accept settings written by `1.7.1` as well as `2.5.0`, since users installing from `main` skip v2.5. Add `1.7.1` and `2.5.0` settings fixtures to the migration tests.
- **Response limit decision, 2026-12-09:** Custom API generation success JSON is capped at 48 MiB and error bodies at 64 KiB through the shared bounded reader. Strict UTF-8 and complete JSON decoding fail without echoing the body. The existing 32 MiB decoded-image cap remains; 48 MiB accommodates its base64 representation plus JSON overhead. This bounds the response, not peak process memory.

## 3. Target architecture and ownership

Reuse the shared Scene Generation kernel, provider contracts/dispatch, coordinator, reference pipeline, host target protection, artifact decoder, delivery adapters, telemetry, and Gallery recovery.

| Component | Treatment | Responsibility / boundary |
| --- | --- | --- |
| `lib/scene-generation/kernel.js` | Reuse/extend narrowly | One transaction for normalization, snapshot, reference collection, planning, coordination, dispatch and delivery. |
| `production-entrypoints.js`, `contracts.js`, `delivery.js` | Extend | Explicit Retry/correction adapters use the same kernel and captured-target safeguards. See [ADR-003](decisions/ADR-003-v3-generation-and-reference-scope.md). |
| Provider registry, discovery, model store and UI projection | Adapt | Five presets + Custom API; evidence/option support per exact route; retain fetched catalogs and manual IDs. |
| `generation-coordinator.js`, controls and telemetry | Extend | Per-run UI subscription, run-specific cancel, duplicate suppression and safe commit boundary. No parallel second scheduler. |
| Reference contributors/policy/plan and host identities | Adapt | Host avatars, optional prior image and explicit correction image only; no saved-appearance contributor or cast heuristics. |
| `index.js` | Reduce through scoped extraction | Host imports/composition, lifecycle registration, UI wiring. Extract only controllers needed by this release. |
| New small UI controllers under `lib/ui/` where useful | New | Run status, viewer, correction dialog, and image-details presentation; no provider/network logic in views. |
| Gallery storage/rendering and dialog controller | Extend | Shared viewer from chat/Gallery, safe local assets, recover unattached images, accessible focus restoration. |
| Legacy appearance/story/cinematic modules | Remove after consumer checks | Preserve opaque data and asset ownership without executing recovery or generation effects. |

Do not replace jQuery/host integration with a new frontend framework, introduce a second store for the same settings, or copy sillyimages' code by default. Community sources inform behavior; any code reuse requires checking the actual license first.

### Contracts to define before UI wiring

1. **Generation request:** extend the existing discriminated contract with explicit `retry` and `correction` invocations. Carry origin artifact/run ID, captured chat/message identity and fingerprint, cleaned effective scene, selected provider/model/options, and optional correction input. Derive no authorization from rendered image markup.
2. **Private execution context:** active credential and temporary image bytes stay outside plans, details, Gallery records, logs and diagnostics. Capture the selected credential from original settings before stripping key maps from general snapshots.
3. **Run presentation:** `runId`, originating target, state, stage, start time, cancellable/commit status, normalized error and artifact identity. State changes subscribe to the existing coordinator/telemetry; dispose subscriptions/timers on teardown.
4. **Replay descriptor (built in M3–M4, not M7):** session-only scene/options/reference descriptors, capped at 32 completed runs and 30 minutes idle with least-recently-used eviction, without credentials or raw provider responses. Active requests are not evicted or cancelled by this cache policy. Resolve current credentials for the same connection; check route revision and target again. If route, target or materialized references changed, require a visible review/re-capture rather than silently substituting them. After reload/descriptor eviction, offer generation from the current message; do not imply exact replay.
5. **Generation record/details (schema and writing built in M3–M4; M7 only renders it):** versioned allowlist containing artifact identity, origin, effective cleaned scene, provider/model labels/IDs, requested/effective dimensions where known, terminal result, and used/omitted reference descriptors. Preserve existing Gallery scene text; do not start retaining full chat/system prompts or base64 payloads.
6. **Reference preview lifetime:** use the bytes actually materialized for that run while available in a private session cache capped at eight completed runs, 8 MiB total and ten minutes idle with least-recently-used eviction. This window is deliberately shorter than the replay window in item 4, so Retry can work while details show `Preview unavailable`; the details drawer must say that previews expire sooner than Retry rather than implying the run is gone. Skip retaining an oversized preview rather than increasing the budget; active request bytes remain owned by their run and are released after its execution lifecycle. After eviction/reload show `Preview unavailable`; never substitute a changed current avatar as proof of what was originally sent. Clear on eviction/teardown.
7. **Saved preferences:** one authoritative global reference policy, with supported image options remembered per connection/model. Schema-version migrations are additive/idempotent and preserve old fields. Existing exceptions must be listed and justified: `settings-migration-change.js` already deletes `generation_deadline_ms` (v2.5 drops the deadline), so either keep that field inert or document that a downgrade loses it. Named profiles are not necessary for initial delivery.
8. **Pending artifact store and admission (M1):** before any paid provider dispatch (wand, slash, Retry or correction), atomically reserve both one result entry and a conservative maximum retained-payload byte allowance for that request. Reservations and already retained results share the same bounded private session budget (implemented recovery default: four entries / 96 MiB); account for the actual retained representation, including encoded-string overhead where applicable. Derive the reservation from the route's enforced output/decoder limit, never an optimistic average. If no safe bound fits or capacity is unavailable, queue/refuse the request before spending and ask the user to save, download or explicitly dismiss an existing result; never evict a visible unsaved result. Once the provider returns image bytes, convert the reservation to retained ownership until the image is saved as a file *and* recorded (attached or Gallery-recovered). Today `rp-attachment.js` calls `saveImage()` before any recovery path exists and Gallery recovery needs the saved file path, so an upload failure otherwise drops a paid image. Expose explicit **Save again** and **Download** actions. Release reservations exactly once after confirmed persistence/recording, explicit user discard, or a settled cancellation/failure with no recoverable artifact; retain capacity ownership throughout indeterminate saves even when their coordinator slots are released. A successful Download may offer an explicit discard action; downloading alone must not silently discard the recovery copy. Clear session entries on teardown with an honest loss warning; reload still loses unsaved bytes. This store is separate from the reference-preview cache in item 6. Test a full budget before dispatch, competing simultaneous reservations, concurrent results that would exceed the cap without reservations, and releasing/reusing capacity without another paid request.
   Implementation note: the 32 MiB decoder limit reserves about 85.4 MiB for worst-case UTF-16 base64 plus metadata. Therefore the 96 MiB default admits one maximum-bound dispatch at a time, and refuses another until capacity becomes available; two coordinator slots do not promise two simultaneous maximum-bound requests. Download does not release capacity. Failed or indeterminate images are never automatically evicted.
9. **Indeterminate save state (M1):** delivery commit (file upload, attach, chat save, Gallery record) has its own 15-second bounded wait, separate from the prohibited provider-generation deadline. When a host write exceeds it, the run moves to `save-indeterminate`, releases its coordinator slot (the coordinator allows two active runs, so two stuck saves would otherwise block all generation until reload), keeps the result in the pending artifact store, and reconciles later: if the late write completes, record it once; if it fails, offer Save again. A late completion must never attach twice or attach to a changed target.

## 4. Approved UI specification

PNG concepts are visual references, not complete runtime specifications. Implement all states below, including keyboard/touch behavior, unsupported options and host lifecycle changes.

### UX-1 — Reliable saved setup

![Saved setup](v3/assets/01-saved-setup.jpg)

**Intent:** configure a working provider/model once. Connection, Preferences and Gallery are the three extension tabs. Show selected connection/model, masked saved-key state, Refresh models, saved status, and Done. Endpoint/authentication details remain available in progressive disclosure.

**Behavior:** persist non-secret preferences automatically with debounced host saving and a visible error if saving fails. A credential editor has explicit Apply/Change/Clear semantics; empty input preserves the existing key. Existing connections/custom editor are reused, not duplicated. Refresh never resets a valid selection or local model entry and does not generate a paid image.

**States:** loading catalog, empty catalog, unavailable saved model, offline refresh with retained choices, invalid key, saving/saved/save failed, and retired provider. A removed provider requires explicit replacement selection; never silently reroute generation.

**Acceptance:** reload and provider roundtrip preserve compatible choices and global reference flags; the working LinkAPI catalog/Gemini selection is unchanged. Cancel/Done closes settings without generating.

### UX-2 — Predictable scene and references

![Scene and references](v3/assets/02-scene-and-references.jpg)

**Intent:** the message wand illustrates that message; valid highlighted prose illustrates the selected passage. Preserve the newer selection-across-menu-click fix.

**Setup:** global avatars, character descriptions, previous image, dimensions and generation instruction live in Preferences. Avatar thumbnails are previews, not per-character controls. Preserve existing explicit on/off values; do not enable additional outbound references merely because of an upgrade.

**Policy:** use only host avatars available for the captured request. Deduplicate; regular-scene order is clicked speaker when available, active character, user persona, remaining host group members in stable order, then optional previous image. A one-character/one-persona case uses exactly those two when supported/available and within the model cap. Assign identity labels in provider-compatible input without inferring cast from prose. Scene instructions remain authoritative for clothing, action and setting.

**Limits:** enforce one shared route/model cap and disclose omissions. Unsupported references are explicitly explained; never claim avatars were sent when they were not. Missing optional assets permit generation with a notice. The selected model/transport must actually support the reference request; catalog presence alone cannot establish support.

**Acceptance:** test toggles, changed persona, groups, duplicate avatar paths, absent avatars, model limits/unknown support, previous-image competition, malformed images, prose with no names, selection cancellation and speaker attribution. Disabling avatars strips their bytes at final dispatch.

### UX-3 — Inline progress and recovery

![Progress and recovery](v3/assets/03-progress-and-recovery.jpg)

**Intent:** remain in the conversation. Show preparation, provider waiting, saving and terminal status at the captured message. Elapsed time is factual; no fabricated percentage or ETA.

**Cancel:** cancel only the selected run while queued/preparing/requesting. Retain global Cancel as a secondary control. Once delivery commit starts, disable Cancel and display `Saving image…` so a successfully generated artifact is not discarded. If saving exceeds the bounded save wait (contract 9), show `Still saving…` with Download and keep the result; do not leave the run occupying a generation slot. No automatic generation deadline; discovery retains bounded timeouts. Request cancellation must not promise provider-side billing reversal.

**Failure:** map normalized errors to actionable text. Busy/network failures may offer explicit `Try again`. Authentication opens the relevant connection; unavailable model opens selection; save/attachment failures recover the existing artifact from the pending artifact store (contract 8) with explicit Save again / Download, and never regenerate a paid image to fix persistence. Retry after an ambiguous dispatched failure states that it sends a new request.

**Acceptance:** double-click suppression, cancellation at every phase, retry after failure, no automatic retries, stale target/chat switch, detached message DOM, late completion and repeated UI initialization produce at most one intended dispatch and safe delivery/recovery. Also: upload throws before a file path exists, Gallery-recovery write fails, two simultaneously stalled saves, and a stalled save that completes after the user chose Save again. Closing or navigating away from a status panel does not itself spend credits.

### UX-4 — Image viewing and Gallery

![Viewer](v3/assets/04-image-viewer.jpg)

**Intent:** open, inspect, browse and download without leaving the conversation. Extend the existing preview into a shared viewer with previous/next within the selected chat/Gallery collection, fit/reset/zoom, download and optional details.

**Behavior:** opening, browsing, downloading and closing never generate. Restore focus and chat scroll position on close; avoid duplicate listeners and residual scroll locks. Keep delete as a distinct confirmed action and state whether it removes a Gallery entry or a file; do not silently break chat attachments or preserved legacy appearance assets.

**Acceptance:** empty/one/many images, missing file, large raster, mixed aspect ratios, long prompt, download failure, keyboard arrows/Escape/Tab, touch pan/pinch, reopening, and viewer inside an existing host popup. For Gallery clear/delete, test Gallery-backed legacy looks and pending appearance operations: only Gallery-owned state changes, referenced files are preserved, and no appearance-library write, migration upload, promotion or recovery call occurs. Validate image content and bound reads before download/preview materialization. Verify small-screen layout and explicit touch controls without hover.

### UX-5 — Lightweight correction

![Correction](v3/assets/05-quick-correction.jpg)

**Intent:** an optional `Adjust…` action asks only `What should change?`. Keep saved setup, retain the original image, and use the common kernel. No mandatory preview before normal wand generation.

**One-shot input:** the current image reference is explicit per-correction consent, independent of the global previous-image preference; it must not leak into later requests. Enable the checkbox only for a verified compatible route. If selected, reserve the source-image slot first, then character/persona/group avatars under the remaining cap and disclose omissions. Text-only correction remains possible with a clear explanation; do not imply pixel editing or identity guarantees.

**Prompt:** retain cleaned scene context and append a clearly separated requested-change instruction with precedence for the requested change. No background LLM call. Resolve all settings/reference state at submit, freeze the run, and render one generation plan. Empty correction is rejected; Cancel/closing sends no request.

**Legacy fallback:** when an old artifact has no preserved scene text, allow the available source image plus requested change only on a compatible reference route. Otherwise offer `Generate from current message` with an explanation that exact correction cannot be reconstructed. Never invent an original prompt or capture an unrelated active chat.

**Delivery:** originate from the same captured message/artifact; preserve the original and append a new artifact. Revalidate the original message before attaching; if changed, save to Gallery with an explicit unattached result. Slash/Gallery-origin corrections remain Preview/Gallery-origin. Do not treat this feature as reintroducing Appearance Memory or the retired iteration system.

**Acceptance:** submit/Cancel/double-submit, unsupported references, cap overflow, source-file deletion, edited/swiped message, chat switch, route/credential changes and persistence failures. The generated result must actually follow a requested change in a separately recorded live quality check.

### UX-6 — Details on demand

![Details](v3/assets/06-image-details.jpg)

**Intent:** an optional read-only drawer shows effective scene text, connection/model, known image options, references actually used, omissions, and Copy scene text. Advanced troubleshooting/Export diagnostics is secondary.

**Privacy:** redact exact active secrets and credential-shaped/query strings before rendering/logging; text-safe DOM only. No keys, headers, raw JSON, external URLs, or image payloads in diagnostics. User-visible local scene text remains separate from the strict diagnostics allowlist. Do not export the full details record automatically.

**Acceptance:** distinguish requested/effective/unknown dimensions, actual/missing reference previews, legacy records, partial failures, reload/eviction and hostile labels/prompts. Viewing/copying/exporting cannot dispatch generation.

## 5. Ordered implementation milestones

Each milestone is a separately reviewable pull request into `codex/v3` with tests and updated status. Sizes are rough relative estimates (S/M/L/XL) to help planning, not commitments. Elsewhere in this plan, "M1" means M1a and M1b together. Ownership: implementation owner changes code; an independent critic reviews consequential changes using correctness, preservation, security and UX criteria. Freeze shared interfaces before independent UI work.

| Milestone | Deliverable and affected seams | Dependency / exit gate |
| --- | --- | --- |
| **M0 Baseline** (S) | Preserve remote base; import full audit; keep six approved images linked. Reproduce baseline failures and provenance. Branching is decided above. Follow the [asset relocation plan](v3/asset-relocation-plan.md) to move the ~9.8 MB of mockup PNGs out of `docs/v3/assets` (external host or compressed copies): SillyTavern installs extensions with `git clone`, which ignores `export-ignore`, so every install would download them and they stay in history once merged. Record the working LinkAPI route using the checklist below. | Base captured; branching decided. The sanitized current LinkAPI settings/route capture and mocked regression are recorded below. Live dimensions/likeness/host-version acceptance remains an M8 release gate; no paid probe is inferred from implementation authorization. |
| **M0.5 Test harness** (L) | Add a headless browser harness: a stub host page (jQuery, fake SillyTavern context/events/settings save, fake upload/chat-save endpoints) that loads the real `index.js`, driven by Playwright as a dev dependency, plus a CI job. Rewrite the source-text contract tests (about 29 files read `index.js` with regexes, e.g. `scene-generation-entrypoints.contract.test.mjs`) whose assertions still matter as behavior tests through the harness or through extracted modules, before M2 moves code. | Harness runs in CI against the current wand flow with a simulated provider; each retired regex test is either replaced by an equivalent behavior test or recorded as obsolete with the reason. |
| **M1a Network/response hardening** (M) | Completed route-evidence hotfix; bounded HTTP helper, response/catalog read limits, redirect/destination checks, MIME from magic bytes (SEC-MED-1/4/6, SEC-LOW-1, ENG-HIGH-2 for retained LinkAPI reader). | Hotfix suite/CI green; each row has its own regression evidence. |
| **M1b DOM/paths/secrets/persistence** (M) | Text-safe toasts, path validation, snapshot/credential capture, redaction, parser cap, prototype-safe maps, debug opt-in (SEC-HIGH-1/2, SEC-MED-2/3, SEC-LOW-2/3/4, SEC-INFO-1) on retained code. Pending artifact store and indeterminate save state (contracts 8–9); bounded retained persistence retries (SEC-MED-5). | Full-budget and concurrent-reservation cases block/queue before paid dispatch; upload-throws, Gallery-recovery-fails and stalled-save cases recover without regeneration. Releasing a coordinator slot never releases an unsaved artifact's storage reservation. |
|  | **Scope rule for M1a/M1b:** harden only code that survives v3. Paths retired in M2 (Story Memory/appearance reads and renderers, appearance migration/recovery, retired retry schedulers, Z.AI/ArliAI native adapters) are closed in M2 as **fixed by removal**, with a regression proving the path is unreachable and inert even with every legacy flag set. Exception: if a `2.5.x` security release is cut, harden those paths there. | Every Section 6 row is assigned to exactly one of M1a, M1b or M2. |
| **M2 Scope reduction/migration** (L) | Five providers; extract LinkAPI's shared response reader before deleting native adapters. Remove unwanted tools and lifecycles, per-character UI and cast filtering, following the [module inventory](#m2-module-inventory). Make Gallery independent of extras. Offer to convert each retired OpenAI-compatible preset (Pollinations, NanoGPT, Together, Routeway, Navy) into a Custom API connection carrying its base URL and model; never convert silently. Show that keys for retired providers are still stored and offer **Clear retired keys** (explicit, per provider). | M0.5 + M1. Legacy flags cannot reactivate tools; archived data roundtrips unchanged; retained flows still work; retired-path audit rows closed by removal with inert-path tests. Gallery clear with legacy Gallery-backed looks and pending appearance operations preserves referenced files and historical library data; spies assert zero appearance writes, migration uploads, promotions or recovery jobs. |
| **M3 Saved setup + references** (L) | UX-1/2, cached automatic catalog discovery/refresh without auto-selection or generation, schema migration (from `1.7.1` and `2.5.0`), exact route support, shared cap/omission policy, global avatar semantics; provider-neutral copy. Define and start writing the versioned generation record (contract 5). | M2. Refresh/reload/provider-switch and reference/payload cases pass, including selection menu regression. |
| **M4 Run UI + explicit retry** (L) | UX-3, run subscription/controller, replay descriptor store (contract 4) and replay adapter; update request normalization/entry adapters per ADR-003. Preserve coordinator commit boundary; surface the pending-artifact/indeterminate-save states from M1b. | M1 + M3. No auto dispatch; cancellation/duplicate/stale-target/save-recovery matrix passes. |
| **M5 Viewer** (M) | UX-4, shared accessible chat/Gallery viewer and safe download. | M2 + M4 lifecycle contracts. Pointer/keyboard/touch and focus/scroll cleanup pass. |
| **M6 Correction** (M) | UX-5, one-shot correction reference consent, prompt changes, preserved originals and captured delivery targets. | M3–M5 + ADR-003 adapter tests. One common kernel path, no resurrected iteration module. |
| **M7 Request details** (M) | UX-6: render the generation record and replay/preview state built in M3–M4; reference preview cache (contract 6); diagnostics separation. | M3–M6 final-plan records. Hostile input, legacy/expired data, and privacy tests pass. |
| **M8 Release acceptance** (M) | Integrated host tests/quality checks; README/developer/provider docs, release notes and version `3.0.0`; archive and `git clone` install verification (install size checked). Merge `codex/v3` to `main`. | All gates below. Do not bump the manifest or call the release complete in this planning commit. |

### M0 LinkAPI route capture checklist

Done by the user (or with them) on the installed host, without copying secrets:

1. Host app and version (TauriTavern/SillyTavern), extension commit.
2. Connection type (built-in LinkAPI preset vs Custom API), base URL host only, transport/route ID shown in settings or provider diagnostics (`lib/providers/diagnostics.js` output).
3. Exact model ID selected after Refresh, and whether it came from the fetched catalog or a manual ID.
4. Avatar settings on, number of references sent, and the reference receipt/notice text.
5. Requested size/aspect and the actual returned image dimensions.
6. Redacted diagnostics export attached to `docs/STATUS.md`; confirm it contains no key, header or image payload before committing.

### M2 module inventory

Starting classification from the current import graph; confirm each with a consumer check before deleting.

| Module(s) | Treatment |
| --- | --- |
| `rp/director-*`, `rp/iteration-*`, `rp/outfit-lock.js`, `rp/outfit-persistence.js`, `rp/story-memory-entry.js` | Already unimported by production; delete with their tests (keep any security assertion that still applies to retained code). |
| `rp/story-memory*.js`, `rp/cinematic-*.js`, `rp/cast-settings-ui.js`, `rp/reference-readiness.js` | Delete; remove optional-feature loader entries and `index.js` wiring. |
| `rp/appearance-runtime.js`, `appearance-removal.js`, `appearance-operations.js`, `appearance-truth.js`, `canon-reference-resolver.js`, `canon-generation-capture.js` (saved-appearance parts), `visible-canon*.js` | Delete runtime effects; keep only read-only access needed to preserve legacy data/asset ownership. |
| `rp/persistence-verifier.js` | **Split:** keep Gallery artifact/clear verification (`verifyPersistedGalleryArtifact`, `verifyPersistedGalleryClear`) and generic chat-save verification in a retained module; delete library/canon/visible-canon verification. |
| `rp/appearance-migration.js` | **Replace the transaction, not relocate it:** `runClearGalleryPreservingLooks` currently writes appearance operations/revisions and invokes `migrateDependency`; moving it would retain retired behavior. Extract a read-only legacy dependency lookup and implement a Gallery-only clear transaction in a retained Gallery module. Clear Gallery history/records while preserving any underlying file referenced by legacy looks or pending appearance operations; leave the historical library byte-for-byte unchanged. Never invoke appearance migration, promotion, upload, recovery or library-save paths. Delete the old transaction/jobs after replacing its callers. |
| `rp/appearance-library.js`, `rp/appearance-assets.js`, `rp/chat-canon.js`, `rp/identities.js` | Reduce to read-only legacy dependency/asset-ownership lookup and host identity helpers required by retained callers. Preserve historical settings/metadata/files without appearance writes; no executable appearance migration/recovery logic survives. |
| `rp/cast-policy.js`, `rp/continuity-shelf.js`, `rp/reference-plan.js` | Removed after replacing their callers with the explicit global host-avatar policy. No cast-ranking or continuity-shelf imports remain in the active graph. |
| `rp/scene-generation.js`, `scene-interpretation.js`, `scene-inspection.js`, `story-state.js` | **Retain/split:** `persistAcceptedSceneState` and scene artifact metadata stay; drop story-state inference that only fed retired tools. |
| `rp/references.js`, `reference-message-parts.js`, `reference-policy.js`, `reference-receipt.js`, `image-navigation.js` | Retain (adapt in M3/M5). |

## 6. Full engineering and security traceability

Every row starts **open/planned** except the independently verified route hotfix. Reproduce findings against the exact branch before changing code. For each closure, record changed files, behavioral regression, result, and whether the path was fixed or removed. Disputed/exploit-unverified findings retain that qualification.

| Audit ID | Required disposition and milestone | Verification evidence required |
| --- | --- | --- |
| **ENG-CRIT-1** | Hotfix completed separately; M1 retains source-specific evidence lifetime and exact-route checks. | 989/989 local; eight lifetime tests including year 2099, exact 90-day boundary, future probes and no manual self-attestation; CI link in status. |
| **ENG-HIGH-1** | M2/M3 remove saved-appearance preference gating and heuristic avatar filtering; global host-avatar behavior. | Character + persona payloads, no-name prose, groups/caps, avatars off, missing optional asset and no retired preferences. |
| **ENG-HIGH-2** | M1a bound/harden the retained LinkAPI native reader; M2 retire Z.AI/ArliAI and native-hosted callers after shared-reader extraction (fixed by removal). | Consumer/import check, no dead routes, LinkAPI native response/read-limit regressions. Do not build new native size controls for retired providers. |
| **ENG-MED-1** | M3 prefer `message.name` for non-user group speakers, retain user persona identity. | Selected speaker and prompt attribution across group message targets. |
| **ENG-MED-2** | M2 remove dead controls/modules after consumer checks; M3 fix copy/docs. Extract only touched UI responsibilities. | No dynamic/static handlers for retired controls; retained migration checks; module loading and docs parity. |
| **SEC-HIGH-1** | M1 centralize text-safe toasts with one escaping mechanism; all new UI uses text-safe DOM. Credential/notification slice implements per-call Toastr escaping, verified with a pinned 2.1.4 test dependency without changing global host options. | Installed toastr behavior plus literal symbols/hostile provider errors, labels, notices and titles. Avoid double escaping. |
| **SEC-HIGH-2** | M1b validate host image paths for retained readers before any reads/writes/header use. M2 removes appearance migration/recovery without running it (fixed by removal; no M1 hardening of migration targets unless a 2.5.x release is cut). | Schemes/authority/control chars/encoded traversal/redirect cases; spy proves no I/O before validation; startup with malicious legacy operation does no retired work after M2. |
| **SEC-HIGH-3** | M1b secure Gallery reads/renderers. Story Memory/appearance reads and renderers are closed by removal in M2; retain raster byte/MIME/path validation. | No arbitrary same-origin endpoint/external media reads; bounded inline/file decode; no retired media rendering after migration. |
| **SEC-MED-1** | M1 harden returned-image URL destinations and each redirect; credentialed fetches reject redirects, downloads omit credentials/referrer. | URL userinfo, IPv4/IPv6/normalized private/link-local hosts, redirect and host-header cases. Document browser DNS-rebinding limits; server-side protection is needed where browser validation cannot enforce resolution. Preserve explicit local gateway configuration separately. |
| **SEC-MED-2** | M1 capture only active credential privately before snapshot stripping; placeholder editing, exact/query-key redaction and storage disclosure. Implemented in the credential/notification slice, including private captured proxy settings, pre-truncation redaction, blank-preserves/explicit-clear editing and browser authentication fixtures. | Built-in + Custom API authentication survives; blank keeps/explicit clear works; keys absent from plans/details/diagnostics/logs and other connection secrets absent from snapshots. |
| **SEC-MED-3** | M1 replace overlapping HTML tokenization with bounded linear scanning and a deliberate input cap. Implemented cap: 102,400 UTF-16 code units per cleaned source; reject before processing rather than silently truncate, with no paid request. | Hostile unclosed tags/whitespace, real prose/metadata, selected passage; bounded-process scaling measurements, no arbitrary universal 50ms claim. |
| **SEC-MED-4** | M1 bounded error/catalog/image response reads, stored-catalog cap and discovery timeouts only; cancel propagates through reference fetch/read/dispatch. | Oversize/truncated/streaming responses, stuck/cancelled discovery, slow generation stays running until explicit Cancel; no automatic generation deadline added or retained in ancillary generation download helpers. |
| **SEC-MED-5** | M1b bound retained persistence retries with backoff, durable pending records, the pending artifact store and indeterminate save state (contracts 8–9). M2 deletes retired retry schedulers (fixed by removal). | Implemented retained retry default: five automatic attempts with 1.5/3/6/12/24-second delays, 128-key bookkeeping, explicit manual restart after chat cancellation/exhaustion, captured baseline and namespace-aware compare-and-set records; ambiguous legacy records remain inert. Maximum attempts, chat teardown/cancellation, exhaustion notice once, no artifact loss (including upload failure before a file path exists), stalled saves release their slot, late completion recorded once, no duplicated paid generation on save retry. |
| **SEC-MED-6** | M1 aggregate local-insecure warning over every method origin (implemented for catalog and all configured generation methods); review host reverse-proxy boundary without treating all local configurations as attacks. | HTTPS catalog + HTTP loopback generation warns; explicit local custom routes work; unsolicited URLs cannot expand trusted destinations. Host-side gaps remain documented. |
| **SEC-LOW-1** | M1 canonical supported raster MIME from verified magic bytes; all new viewers/readers reuse decoder. | Detect supported PNG/JPEG/WebP/GIF/AVIF from bytes. Missing/generic labels or a disagreeing supported raster label use the detected type; active/unsupported declarations and actual nonraster/unknown bytes remain rejected. Include JPEG labelled PNG, unlabelled WebP, SVG labelled PNG and unchanged PNG regressions. |
| **SEC-LOW-2** | M1 safe own-property map access and forbidden-key handling for registry, models and retained metadata. Retained provider/model/connection/discovery accessors are guarded in the input-boundary slice; historical chat-canon/appearance paths remain open until M2 removal/read-only reduction. | `__proto__`/`constructor`/`prototype`/`toString` fixtures cannot select a route, pollute maps or crash settings. |
| **SEC-LOW-3** | M1 separate supported native system instruction from untrusted RP text and delimit roles. | Request fixtures preserve scene meaning and references; no duplicate system text; verify gateway support before changing its shape. This reduces a boundary weakness, not a guarantee against prompt injection. |
| **SEC-LOW-4** | M1 document that local host scripts execute trusted source; unique temporary backup directories. Implemented verifier acknowledgment flag before host reads/execution, and direct mkdtemp backup directories with fixture rollback coverage. | Untrusted-host refusal/documented trust boundary, unique backup roots, clean rollback fixture; do not claim `node:vm` is a security sandbox. |
| **SEC-INFO-1** | M1 debug opt-in; sanitize auxiliary console catches, including new UI paths. Implemented fixed-event/category/status logging with default-off settings and real-entry browser coverage. | Debug absent by default; active secrets/payloads omitted in failure logging. |
| **SEC-INFO-2** | M1–M8 preserve existing controls and legacy asset ownership while removing obsolete implementations. | No runtime dependency expansion without need, allowlisted diagnostics, no auto/swipe generation, bounded decode, safe target/asset handling. Removed appearance deleters do not become unprotected Gallery deletion. |

## 7. Migration and rollback

- Export/backup current extension settings and retain a recoverable pre-v3 code revision before runtime rollout; do not include backups or secrets in Git.
- Keep `provider_keys`, `custom_connection_keys`, legacy models/catalogs, `rp_library`, story/cinematic settings and opaque chat/outfit state. Do not interpret or mutate retired data during ordinary saves.
- Preserve explicit avatar/previous-image preferences and discovery selections. Global flags do not become per-profile hidden overrides.
- Migrate new preference/record schemas additively and idempotently; unknown older records render safe fallback details, not crashes or inferred request evidence.
- No startup “cleanup” deletes legacy appearance files. A Gallery file that a historical asset depends on requires preserving the underlying file; clearing history is not permission to destroy that dependency.
- Before correcting/retrying, capture and validate the original target. On mismatch, show an explicit Gallery recovery outcome; never attach to another message/chat by index.
- Keep milestone commits reversible. Before downgrade, save v3-generated images independently where older Gallery retention behavior could prune records. Describe which v3-only preferences/details become ignored; never promise schema compatibility without roundtrip tests. Add a CI test that migrates `2.5.0` settings to v3, then loads the result with the `2.5.0` settings loader (from the v2.5 tag/commit) and checks that working provider, model, key and avatar/previous-image choices survive.
- The planning branch leaves the installed extension, host binaries, existing chats, other branches, and release versions unchanged.

## 8. Verification and release gates

### Automated engineering gates

Full deterministic suite passes after each coherent milestone, preserving genuine security/compatibility cases when obsolete feature tests are removed. Add behavior tests for all six UX contracts and Section 6 findings; do not make green counts by deleting still-relevant assertions or updating dates. When code moves, replace source-text regex assertions with behavior tests instead of updating the regexes to the new file layout.

Run host-browser tests (M0.5 harness) with simulated provider responses for loading, error, Cancel, Retry, correction, viewer, saved preferences, legacy flags, target changes and diagnostics. Verify desktop and narrow/touch layouts, keyboard focus, announcements and no console errors. Real touchscreen gestures remain a separate manual check if not faithfully simulated.

GitHub Actions remains enabled for code changes. Verify the actual branch head's successful run. Documentation-only follow-up commits may skip redundant CI only after proving they do not alter runtime/tests/workflow; never skip a runtime fix to hide failure.

### Live integration and quality gates

Capture the existing LinkAPI Gemini + character/persona-avatar request before changes; after changes verify the same refresh/select/generate flow, actual reference receipt and visually recognizable result. Inspect actual returned aspect ratio/size separately from request metadata. Test one correction for scene-change adherence with original preserved.

Use existing authorized credentials privately. Paid provider calls belong to an explicitly authorized smoke-test session; do not consume credits merely to publish this plan. Mark other providers' live behavior unverified unless exercised. Mocked green tests do not establish successful paid generation or likeness.

### Product acceptance

- Returning user reloads and generates from a message/selection without reopening setup or accepting an extra prompt-review modal.
- 1:1 avatar requests include character and user-persona avatars when both enabled/supported/available and within the cap.
- Running, failed, saved-to-Gallery and cancelled outcomes are clear; Cancel is nearby and Retry is always explicit.
- Viewer actions never generate; correction preserves the original; details are optional and truthful.
- Removed tools remain inert even with every old flag enabled; settings, metadata and asset preservation are demonstrated.
- Record usable images per attempt, scene accuracy, likeness, recovery and repeated setup friction in manual UAT. No new remote analytics/telemetry collection is approved.
- README, developer guide, provider catalog and release notes describe actual v3 behavior; new ADR is reflected in entrypoint tests; version bumps and packaging occur only for the implemented release.

## 9. Research and design provenance

Community research is qualitative and does not establish prevalence. Sources informed the approved behavior, not provider guarantees:

- [SillyTavern workflow friction](https://www.reddit.com/r/SillyTavernAI/comments/1o8hase/image_generation/) and [actual RP image uses](https://www.reddit.com/r/SillyTavernAI/comments/1wo74yl/for_people_who_use_image_generation_during_rp/).
- [NovelAI reference feedback](https://www.reddit.com/r/NovelAi/comments/1qvoq5d/not_a_fan_of_the_new_precise_character_reference/) and [usage versus satisfaction discussion](https://www.reddit.com/r/NovelAi/comments/1r6bz8n/official_response_regarding_the_feedback_to_the/).
- [sillyimages reviewed snapshot](https://github.com/0xl0cal/sillyimages/tree/2c5ef77ecd4f59d817c54479ed9e3cfa12283cf4): inline progress/Stop, manual retry default, viewer, setup profiles and request inspection. Its generated-tag workflow/reference lorebooks/timeouts are not copied into this scope.
- Six approved mockups were generated with the built-in image tool. They are conceptual UI references using fictional sample characters, not screenshots of shipped functionality. Their parent host shell and artwork are not implementation assets.

No product-scope question remains for the six approved concepts. Engineering must resolve exact model/route capability and installed-host behavior through owning source and evidence, and record any limitation that prevents meeting these gates.

## December 9 M2–M3 execution record

- The active provider registry is exactly Google AI Studio, OpenRouter, OpenAI, LinkAPI and TokenReply. Compatible retired presets can create a disabled, credential-free Custom draft only through an explicit action; their original settings remain inactive. Explicit key clearing targets only the chosen retired provider.
- Retired story/appearance/cinematic/director/outfit/iteration runtime modules, loaders and jobs are physically removed after import-closure checks. Historical values are preserved, excluded from generation snapshots, and never normalized into executable jobs. Retained accepted-scene save/readback helpers are split into `lib/scene-generation/scene-persistence.js`; new generations do not infer story state. They cannot retire historical pending work without a confirmed replacement state receipt.
- Gallery clear/delete/trim use read-only legacy ownership and record-only transactions. Referenced evictions move to `legacy_gallery_archive`, including inline payload associations, without migrating/uploading/deleting files or updating `rp_library`. Unknown save outcomes retain original records privately for explicit Restore previous Gallery history; never roll back over later changes automatically. Original unsaved restoration data is session-only.
- Saved setup uses Connection, Preferences and Gallery tabs, five built-ins plus Custom editing, explicit active connection/model choices and supported options. Current generation preferences persist across model/provider changes; selection does not restore historical per-model snapshots or defaults. Avatar preference is global and explicit `use_avatars` takes precedence over preserved historical split flags. Picker filtering and refresh cannot replace the selected model.
- Reference order is clicked speaker, active character, persona, remaining host group members, then the optional previous image. The final admitted set is capped before byte reads; malformed/missing optional files are omitted with a notice. Live opt-out before dispatch strips captured references and their bytes; later opt-in cannot add uncaptured sources. Unknown capability stays conservative.
- Generation record schema 1 starts writing on successful artifact paths and paid-image recovery. It allows artifact/origin, bounded cleaned scene, provider/model labels, saved requested options, actually dispatched options, known decoded dimensions or null, terminal artifact outcome, and used/omitted descriptors. It excludes full chat/system text, image bytes and keys. Replay descriptors and Retry are still M4; M7 renders these records later.
- Automatic catalog caching is implemented with explicit host completeness limits in [automatic model discovery](v3/automatic-model-discovery.md). New IDs do not imply future protocol support or paid capability verification.
- **Current sanitized installed baseline, read only on 2026-12-09:** LinkAPI `gemini-nano-banana-3-c`, `sillyTavernGeminiProxy`, avatar references on, previous image off, 16:9, saved 2K preference. The selected record is manual/configured Gemini-compatible with unknown optional capabilities. A mocked real-entry regression preserves this route after catalog refresh/reload, sends both avatars and 16:9, and retains 2K without sending an unsupported size option. The earlier `gemini-nano-banana-2.1-c` capture is historical, not the current model. No installed file/key was changed or included in a fixture; credentials are fictional.
- The native system-authority boundary remains unverified for the LinkAPI gateway; see [network boundaries](v3/network-boundaries.md). DNS-aware backend enforcement, live host version, actual dimensions/likeness, quality acceptance and planning-image clone footprint remain release gates. They do not justify changing a working request shape or running an unrequested paid test.

## December 9 M4 execution record

M4 implements UX-3 and contracts 1/3/4/5 through the existing kernel. Coordinator subscriptions expose safe state/stage metadata after terminal facts are complete; opt-in telemetry invalidations carry no prompt/body. Run presentation, elapsed-time announcements, Cancel and recovery are covered in real-entry browser tests at 320/768/1024/1440 pixels. The replay descriptor store and comparison enforce the planned bounded session lifetime, changed-input review and current credentials without persisting images or secrets. Original generation remains usable when replay cannot be cached.

The full retained Node suite passed 651 cases. A full 116-case browser run and final 9-case UI/teardown rerun passed; the final CI browser suite has 117 cases. Independent review found no remaining P1/P2 after fixes. [M4 contracts/evidence](v3/m4-run-and-retry.md) records the detailed boundaries. M5 viewing, M6 correction, M7 Details and M8 live acceptance/release remain ahead; no installed runtime or paid provider was changed/tested.

## December 9 M5 execution record

M5 implements UX-4 with a shared native-dialog viewer, chat/Gallery collection snapshots, zoom/pan, validated Blob downloads, stale-read fencing and lifecycle/focus/scroll cleanup. Gallery removal remains a distinct confirmed history-only transaction. [M5 contracts and evidence](v3/m5-image-viewer.md) describe media budgets, native popup ordering limits and browser behavior coverage. Correction, Details and live release acceptance remain M6–M8.

## December 9 M6 execution record

M6 implements UX-5 through the common kernel, private selected-artifact authority and unchanged preservation/recovery transactions. [M6 contracts and evidence](v3/m6-correction.md) record one-shot source consent, safe legacy fallback, origin-aware delivery/dedup and isolation of unrelated chat context. Engineering verification is recorded in STATUS.md; live correction quality remains an M8 gate.

## December 9 M7 execution record

M7 implements UX-6: optional redacted Details/Copy, actual header dimensions where supported, explicit provider/delivery outcomes, bounded captured-reference previews with proactive expiry, and separate sanitized diagnostics. [M7 contracts and evidence](v3/m7-request-details.md) describes privacy before truncation/after credential rotation, reference identity/lifetime, legacy fallbacks and browser tests. M8 live acceptance, asset packaging and release remain open.
