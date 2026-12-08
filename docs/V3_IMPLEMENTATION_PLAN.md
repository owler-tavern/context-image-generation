# Context Image Generation v3 — Implementation Plan

> Status: approved product direction; implementation planned except the separately completed route-evidence hotfix.
> Date: 2026-12-08. Target branch: `codex/v3`. Target release: `3.0.0`.
> Base: `codex/v2.5` at `02ac2e7a1e27b1b68dbc44bb5df60694e70bc283`, preserving its selected-passage/menu fix.
> Product owner decisions: five providers + Custom API, global host-avatar references, Preview + Gallery, removal of adjacent story tools, and all six UI concepts.
> This plan combines the full [engineering/security audit](REVIEW_AND_PLAN.md) with the approved UI work. It supersedes that document's older execution scope and deferred classification only for the six approved concepts.

## 1. Product outcome and scope

**North star: image generation is straightforward for the end user. Configure once, then illustrate a message or selected passage with one click.**

Detailed, infrequently changed configuration belongs in Settings/Preferences. Everyday generation stays in the conversation. Users do not need to understand provider transports, prompt assembly, or reference routing.

### Included in v3

- Five built-ins: Google AI Studio (`makersuite`), OpenRouter, OpenAI/ChatGPT Image, LinkAPI, TokenReply; plus existing compatible Custom API connections.
- Provider catalog refresh, search, manual model IDs, supported options, and saved connection/model preferences.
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
- All remaining audit fixes and all six UI implementations are still planned. No live-host exploit demonstration or paid provider generation has been performed by this planning task.

The full original review is retained alongside this plan, including its evidence limitations. Treat security scenarios as findings to reproduce/verify, not new live exploit confirmations. Do not equate a mock response, passing unit tests, catalog listing, or declared support with provider-generated quality.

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
4. **Replay descriptor:** session-only scene/options/reference descriptors, capped at 32 completed runs and 30 minutes idle with least-recently-used eviction, without credentials or raw provider responses. Active requests are not evicted or cancelled by this cache policy. Resolve current credentials for the same connection; check route revision and target again. If route, target or materialized references changed, require a visible review/re-capture rather than silently substituting them. After reload/descriptor eviction, offer generation from the current message; do not imply exact replay.
5. **Generation record/details:** versioned allowlist containing artifact identity, origin, effective cleaned scene, provider/model labels/IDs, requested/effective dimensions where known, terminal result, and used/omitted reference descriptors. Preserve existing Gallery scene text; do not start retaining full chat/system prompts or base64 payloads.
6. **Reference preview lifetime:** use the bytes actually materialized for that run while available in a private session cache capped at eight completed runs, 8 MiB total and ten minutes idle with least-recently-used eviction. Skip retaining an oversized preview rather than increasing the budget; active request bytes remain owned by their run and are released after its execution lifecycle. After eviction/reload show `Preview unavailable`; never substitute a changed current avatar as proof of what was originally sent. Clear on eviction/teardown.
7. **Saved preferences:** one authoritative global reference policy, with supported image options remembered per connection/model. Schema-version migrations are additive/idempotent and preserve old fields. Named profiles are not necessary for initial delivery.

## 4. Approved UI specification

PNG concepts are visual references, not complete runtime specifications. Implement all states below, including keyboard/touch behavior, unsupported options and host lifecycle changes.

### UX-1 — Reliable saved setup

![Saved setup](v3/assets/01-saved-setup.png)

**Intent:** configure a working provider/model once. Connection, Preferences and Gallery are the three extension tabs. Show selected connection/model, masked saved-key state, Refresh models, saved status, and Done. Endpoint/authentication details remain available in progressive disclosure.

**Behavior:** persist non-secret preferences automatically with debounced host saving and a visible error if saving fails. A credential editor has explicit Apply/Change/Clear semantics; empty input preserves the existing key. Existing connections/custom editor are reused, not duplicated. Refresh never resets a valid selection or local model entry and does not generate a paid image.

**States:** loading catalog, empty catalog, unavailable saved model, offline refresh with retained choices, invalid key, saving/saved/save failed, and retired provider. A removed provider requires explicit replacement selection; never silently reroute generation.

**Acceptance:** reload and provider roundtrip preserve compatible choices and global reference flags; the working LinkAPI catalog/Gemini selection is unchanged. Cancel/Done closes settings without generating.

### UX-2 — Predictable scene and references

![Scene and references](v3/assets/02-scene-and-references.png)

**Intent:** the message wand illustrates that message; valid highlighted prose illustrates the selected passage. Preserve the newer selection-across-menu-click fix.

**Setup:** global avatars, character descriptions, previous image, dimensions and generation instruction live in Preferences. Avatar thumbnails are previews, not per-character controls. Preserve existing explicit on/off values; do not enable additional outbound references merely because of an upgrade.

**Policy:** use only host avatars available for the captured request. Deduplicate; regular-scene order is clicked speaker when available, active character, user persona, remaining host group members in stable order, then optional previous image. A one-character/one-persona case uses exactly those two when supported/available and within the model cap. Assign identity labels in provider-compatible input without inferring cast from prose. Scene instructions remain authoritative for clothing, action and setting.

**Limits:** enforce one shared route/model cap and disclose omissions. Unsupported references are explicitly explained; never claim avatars were sent when they were not. Missing optional assets permit generation with a notice. The selected model/transport must actually support the reference request; catalog presence alone cannot establish support.

**Acceptance:** test toggles, changed persona, groups, duplicate avatar paths, absent avatars, model limits/unknown support, previous-image competition, malformed images, prose with no names, selection cancellation and speaker attribution. Disabling avatars strips their bytes at final dispatch.

### UX-3 — Inline progress and recovery

![Progress and recovery](v3/assets/03-progress-and-recovery.png)

**Intent:** remain in the conversation. Show preparation, provider waiting, saving and terminal status at the captured message. Elapsed time is factual; no fabricated percentage or ETA.

**Cancel:** cancel only the selected run while queued/preparing/requesting. Retain global Cancel as a secondary control. Once delivery commit starts, disable Cancel and display `Saving image…` so a successfully generated artifact is not discarded. No automatic generation deadline; discovery retains bounded timeouts. Request cancellation must not promise provider-side billing reversal.

**Failure:** map normalized errors to actionable text. Busy/network failures may offer explicit `Try again`. Authentication opens the relevant connection; unavailable model opens selection; save/attachment failures recover the existing artifact and never regenerate a paid image to fix persistence. Retry after an ambiguous dispatched failure states that it sends a new request.

**Acceptance:** double-click suppression, cancellation at every phase, retry after failure, no automatic retries, stale target/chat switch, detached message DOM, late completion and repeated UI initialization produce at most one intended dispatch and safe delivery/recovery. Closing or navigating away from a status panel does not itself spend credits.

### UX-4 — Image viewing and Gallery

![Viewer](v3/assets/04-image-viewer.png)

**Intent:** open, inspect, browse and download without leaving the conversation. Extend the existing preview into a shared viewer with previous/next within the selected chat/Gallery collection, fit/reset/zoom, download and optional details.

**Behavior:** opening, browsing, downloading and closing never generate. Restore focus and chat scroll position on close; avoid duplicate listeners and residual scroll locks. Keep delete as a distinct confirmed action and state whether it removes a Gallery entry or a file; do not silently break chat attachments or preserved legacy appearance assets.

**Acceptance:** empty/one/many images, missing file, large raster, mixed aspect ratios, long prompt, download failure, keyboard arrows/Escape/Tab, touch pan/pinch, reopening, and viewer inside an existing host popup. Validate image content and bound reads before download/preview materialization. Verify small-screen layout and explicit touch controls without hover.

### UX-5 — Lightweight correction

![Correction](v3/assets/05-quick-correction.png)

**Intent:** an optional `Adjust…` action asks only `What should change?`. Keep saved setup, retain the original image, and use the common kernel. No mandatory preview before normal wand generation.

**One-shot input:** the current image reference is explicit per-correction consent, independent of the global previous-image preference; it must not leak into later requests. Enable the checkbox only for a verified compatible route. If selected, reserve the source-image slot first, then character/persona/group avatars under the remaining cap and disclose omissions. Text-only correction remains possible with a clear explanation; do not imply pixel editing or identity guarantees.

**Prompt:** retain cleaned scene context and append a clearly separated requested-change instruction with precedence for the requested change. No background LLM call. Resolve all settings/reference state at submit, freeze the run, and render one generation plan. Empty correction is rejected; Cancel/closing sends no request.

**Legacy fallback:** when an old artifact has no preserved scene text, allow the available source image plus requested change only on a compatible reference route. Otherwise offer `Generate from current message` with an explanation that exact correction cannot be reconstructed. Never invent an original prompt or capture an unrelated active chat.

**Delivery:** originate from the same captured message/artifact; preserve the original and append a new artifact. Revalidate the original message before attaching; if changed, save to Gallery with an explicit unattached result. Slash/Gallery-origin corrections remain Preview/Gallery-origin. Do not treat this feature as reintroducing Appearance Memory or the retired iteration system.

**Acceptance:** submit/Cancel/double-submit, unsupported references, cap overflow, source-file deletion, edited/swiped message, chat switch, route/credential changes and persistence failures. The generated result must actually follow a requested change in a separately recorded live quality check.

### UX-6 — Details on demand

![Details](v3/assets/06-image-details.png)

**Intent:** an optional read-only drawer shows effective scene text, connection/model, known image options, references actually used, omissions, and Copy scene text. Advanced troubleshooting/Export diagnostics is secondary.

**Privacy:** redact exact active secrets and credential-shaped/query strings before rendering/logging; text-safe DOM only. No keys, headers, raw JSON, external URLs, or image payloads in diagnostics. User-visible local scene text remains separate from the strict diagnostics allowlist. Do not export the full details record automatically.

**Acceptance:** distinguish requested/effective/unknown dimensions, actual/missing reference previews, legacy records, partial failures, reload/eviction and hostile labels/prompts. Viewing/copying/exporting cannot dispatch generation.

## 5. Ordered implementation milestones

Each milestone is a separately reviewable commit series with tests and updated status. Ownership: implementation owner changes code; an independent critic reviews consequential changes using correctness, preservation, security and UX criteria. Freeze shared interfaces before independent UI work.

| Milestone | Deliverable and affected seams | Dependency / exit gate |
| --- | --- | --- |
| **M0 Baseline** | Preserve remote base; import full audit; record working LinkAPI host/model/route without secrets; keep six approved images linked. Reproduce baseline failures and provenance. | Base captured. Exact live LinkAPI route remains a pre-runtime-change evidence task, not an invented fact. |
| **M1 Reliability/security foundation** | Completed route-evidence hotfix plus remaining retained/reachable-path fixes in Section 6. Use bounded HTTP helper; fix snapshots/redaction/toasts/paths/parser/retries. Harden retired paths while they remain executable. | Hotfix suite/CI green; remaining rows require their own regression evidence. No “fixed by planned removal” claims. |
| **M2 Scope reduction/migration** | Five providers; extract LinkAPI's shared response reader before deleting native adapters. Remove unwanted tools and lifecycles, per-character UI and cast filtering. Make Gallery independent of extras. | M1. Legacy flags cannot reactivate tools; archived data roundtrips unchanged; retained flows still work. |
| **M3 Saved setup + references** | UX-1/2, schema migration, exact route support, shared cap/omission policy, global avatar semantics; provider-neutral copy. | M2. Refresh/reload/provider-switch and reference/payload cases pass, including selection menu regression. |
| **M4 Run UI + explicit retry** | UX-3, run subscription/controller and replay adapter; update request normalization/entry adapters per ADR-003. Preserve coordinator commit boundary. | M1 + M3. No auto dispatch; cancellation/duplicate/stale-target/save-recovery matrix passes. |
| **M5 Viewer** | UX-4, shared accessible chat/Gallery viewer and safe download. | M2 + M4 lifecycle contracts. Pointer/keyboard/touch and focus/scroll cleanup pass. |
| **M6 Correction** | UX-5, one-shot correction reference consent, prompt changes, preserved originals and captured delivery targets. | M3–M5 + ADR-003 adapter tests. One common kernel path, no resurrected iteration module. |
| **M7 Request details** | UX-6, allowlisted artifact metadata and bounded transient preview/replay cache, diagnostics separation. | M3–M6 final-plan records. Hostile input, legacy/expired data, and privacy tests pass. |
| **M8 Release acceptance** | Integrated host tests/quality checks; README/developer/provider docs, release notes and version `3.0.0`; archive/install verification. Keep planning PNGs out of release ZIPs with export-ignore/package rules. | All gates below. Do not bump the manifest or call the release complete in this planning commit. |

## 6. Full engineering and security traceability

Every row starts **open/planned** except the independently verified route hotfix. Reproduce findings against the exact branch before changing code. For each closure, record changed files, behavioral regression, result, and whether the path was fixed or removed. Disputed/exploit-unverified findings retain that qualification.

| Audit ID | Required disposition and milestone | Verification evidence required |
| --- | --- | --- |
| **ENG-CRIT-1** | Hotfix completed separately; M1 retains source-specific evidence lifetime and exact-route checks. | 989/989 local; eight lifetime tests including year 2099, exact 90-day boundary, future probes and no manual self-attestation; CI link in status. |
| **ENG-HIGH-1** | M2/M3 remove saved-appearance preference gating and heuristic avatar filtering; global host-avatar behavior. | Character + persona payloads, no-name prose, groups/caps, avatars off, missing optional asset and no retired preferences. |
| **ENG-HIGH-2** | M1 bound/harden native responses while retained; M2 retire Z.AI/ArliAI and native-hosted callers after shared-reader extraction. | Consumer/import check, no dead routes, LinkAPI native response/read-limit regressions. Do not build new native size controls for retired providers. |
| **ENG-MED-1** | M3 prefer `message.name` for non-user group speakers, retain user persona identity. | Selected speaker and prompt attribution across group message targets. |
| **ENG-MED-2** | M2 remove dead controls/modules after consumer checks; M3 fix copy/docs. Extract only touched UI responsibilities. | No dynamic/static handlers for retired controls; retained migration checks; module loading and docs parity. |
| **SEC-HIGH-1** | M1 centralize text-safe toasts with one escaping mechanism; all new UI uses text-safe DOM. | Installed toastr behavior plus literal symbols/hostile provider errors, labels, notices and titles. Avoid double escaping. |
| **SEC-HIGH-2** | M1 validate host image paths and pending migration targets before any reads/writes/header use. M2 remove appearance migration/recovery without running it. | Schemes/authority/control chars/encoded traversal/redirect cases; spy proves no I/O before validation; startup with malicious legacy operation does no retired work after M2. |
| **SEC-HIGH-3** | M1 secure Gallery and still-reachable Story Memory/appearance reads/renderers. M2 remove retired paths; retain raster byte/MIME/path validation. | No arbitrary same-origin endpoint/external media reads; bounded inline/file decode; no retired media rendering after migration. |
| **SEC-MED-1** | M1 harden returned-image URL destinations and each redirect; credentialed fetches reject redirects, downloads omit credentials/referrer. | URL userinfo, IPv4/IPv6/normalized private/link-local hosts, redirect and host-header cases. Document browser DNS-rebinding limits; server-side protection is needed where browser validation cannot enforce resolution. Preserve explicit local gateway configuration separately. |
| **SEC-MED-2** | M1 capture only active credential privately before snapshot stripping; placeholder editing, exact/query-key redaction and storage disclosure. | Built-in + Custom API authentication survives; blank keeps/explicit clear works; keys absent from plans/details/diagnostics/logs and other connection secrets absent from snapshots. |
| **SEC-MED-3** | M1 replace overlapping HTML tokenization with bounded linear scanning and a deliberate input cap. | Hostile unclosed tags/whitespace, real prose/metadata, selected passage; bounded-process scaling measurements, no arbitrary universal 50ms claim. |
| **SEC-MED-4** | M1 bounded error/catalog/image response reads, stored-catalog cap and discovery timeouts only; cancel propagates through reference fetch/read/dispatch. | Oversize/truncated/streaming responses, stuck/cancelled discovery, slow generation stays running until explicit Cancel; no automatic generation deadline added or retained in ancillary generation download helpers. |
| **SEC-MED-5** | M1 bound retained persistence retries with backoff and durable pending records. M2 delete retired retry schedulers. | Maximum attempts, chat teardown/cancellation, exhaustion notice once, no artifact loss, no duplicated paid generation on save retry. |
| **SEC-MED-6** | M1 aggregate local-insecure warning over every method origin; review host reverse-proxy boundary without treating all local configurations as attacks. | HTTPS catalog + HTTP loopback generation warns; explicit local custom routes work; unsolicited URLs cannot expand trusted destinations. Host-side gaps remain documented. |
| **SEC-LOW-1** | M1 canonical supported raster MIME from verified magic bytes; all new viewers/readers reuse decoder. | Reject active/nonraster content and MIME mismatch; preserve supported PNG/JPEG/WebP/GIF/AVIF behavior. |
| **SEC-LOW-2** | M1 safe own-property map access and forbidden-key handling for registry, models and retained metadata. | `__proto__`/`constructor`/`prototype`/`toString` fixtures cannot select a route, pollute maps or crash settings. |
| **SEC-LOW-3** | M1 separate supported native system instruction from untrusted RP text and delimit roles. | Request fixtures preserve scene meaning and references; no duplicate system text; verify gateway support before changing its shape. This reduces a boundary weakness, not a guarantee against prompt injection. |
| **SEC-LOW-4** | M1 document that local host scripts execute trusted source; unique temporary backup directories. | Untrusted-host refusal/documented trust boundary, unique backup roots, clean rollback fixture; do not claim `node:vm` is a security sandbox. |
| **SEC-INFO-1** | M1 debug opt-in; sanitize auxiliary console catches, including new UI paths. | Debug absent by default; active secrets/payloads omitted in failure logging. |
| **SEC-INFO-2** | M1–M8 preserve existing controls and legacy asset ownership while removing obsolete implementations. | No runtime dependency expansion without need, allowlisted diagnostics, no auto/swipe generation, bounded decode, safe target/asset handling. Removed appearance deleters do not become unprotected Gallery deletion. |

## 7. Migration and rollback

- Export/backup current extension settings and retain a recoverable pre-v3 code revision before runtime rollout; do not include backups or secrets in Git.
- Keep `provider_keys`, `custom_connection_keys`, legacy models/catalogs, `rp_library`, story/cinematic settings and opaque chat/outfit state. Do not interpret or mutate retired data during ordinary saves.
- Preserve explicit avatar/previous-image preferences and discovery selections. Global flags do not become per-profile hidden overrides.
- Migrate new preference/record schemas additively and idempotently; unknown older records render safe fallback details, not crashes or inferred request evidence.
- No startup “cleanup” deletes legacy appearance files. A Gallery file that a historical asset depends on requires preserving the underlying file; clearing history is not permission to destroy that dependency.
- Before correcting/retrying, capture and validate the original target. On mismatch, show an explicit Gallery recovery outcome; never attach to another message/chat by index.
- Keep milestone commits reversible. Before downgrade, save v3-generated images independently where older Gallery retention behavior could prune records. Describe which v3-only preferences/details become ignored; never promise schema compatibility without roundtrip tests.
- The planning branch leaves the installed extension, host binaries, existing chats, other branches, and release versions unchanged.

## 8. Verification and release gates

### Automated engineering gates

Full deterministic suite passes after each coherent milestone, preserving genuine security/compatibility cases when obsolete feature tests are removed. Add behavior tests for all six UX contracts and Section 6 findings; do not make green counts by deleting still-relevant assertions or updating dates.

Run host-browser tests with simulated provider responses for loading, error, Cancel, Retry, correction, viewer, saved preferences, legacy flags, target changes and diagnostics. Verify desktop and narrow/touch layouts, keyboard focus, announcements and no console errors. Real touchscreen gestures remain a separate manual check if not faithfully simulated.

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
