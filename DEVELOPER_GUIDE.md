# Developer Guide: Context Image Generation v3

This guide describes the v3 development branch, not a shipped v3 release. [STATUS.md](docs/STATUS.md), the [implementation plan](docs/V3_IMPLEMENTATION_PLAN.md), and the preserved [engineering/security audit](docs/REVIEW_AND_PLAN.md) track acceptance and remaining work.

## Ownership and architecture

The fork is `owler-tavern/context-image-generation`; the original upstream is `elouannd/context-image-generation`. Preserve the working LinkAPI flow without changing the host's active Chat Completion profile.

`index.js` composes host services and UI. `production-entrypoints.js` registers the wand/slash adapters and exposes an explicit Retry adapter. Both use `scene-generation/kernel.js` for captured settings/targets, reference collection, one coordinator, dispatch and delivery. There is no automatic/swipe/director/iteration generation. Retry reuses that kernel; M6 correction must also reuse it and pending-result admission.

The active registry contains Google AI Studio, OpenRouter, OpenAI, LinkAPI and TokenReply. Custom connections are separate validated data. A new catalog ID does not infer its protocol from its name. Explicit selection can configure the known Google/OpenRouter host adapter; generic gateway IDs need a documented saved method. Route configuration is not proof of image output or optional features.

## Provider boundary

| Route | Credential ownership | Request boundary |
| --- | --- | --- |
| Google/OpenRouter | Host-owned Chat Completion secret | Fixed host catalog status and image-generation endpoints |
| LinkAPI Gemini proxy | Extension key captured privately | Host request-scoped proxy; active Chat Completion profile remains unchanged |
| LinkAPI curated native Gemini | Extension key | Exact curated native model/endpoint, bounded JSON response |
| OpenAI/LinkAPI Images/TokenReply | Extension key | Validated Images transport; optional fields require supported metadata |
| Custom Images/Gemini | Selected connection key only | Validated connection/method revision and explicit first-request confirmation |

The normal adapter route adds `size` only when the selected model metadata declares `supportsSize: true` or equivalent positively evidenced normalized capabilities. The legacy LinkAPI Images recovery route intentionally maps and sends `size` unconditionally; it is an explicit compatibility path, never an automatic second paid request. Native size/thinking/search controls use only route-supported options. The host adapter's aspect-ratio field is a known request-shape contract, not proof the provider will obey it. Save requested preferences separately from dispatched options and actual dimensions.

Google/OpenRouter catalogs use the inspected host status bridge; host-owned credentials never enter extension settings. The current stock bridge is incomplete for Google pagination and OpenRouter image-output filtering. Display partial inventory, retain manual/selected IDs, and do not invent a host pass-through parameter. See [automatic model discovery](docs/v3/automatic-model-discovery.md).

## Captures, references and records

Capture the active key privately before projecting settings; key stores, proxy secrets and retired appearance/story values cannot enter general plans or diagnostics. The private WeakMap context is released on actual dispatch settlement. Do not retain raw responses or full plans as UI inspection state.

The global avatar setting takes precedence over preserved split flags. Host reference order is clicked speaker, active character, persona, remaining group members, then optional previous image. Deduplicate and cap before fetching. No prose/cast heuristic or saved-look override participates. Missing optional files do not fail the paid request; cancellation still propagates. A live reference opt-out before dispatch removes its descriptors and bytes, while a later opt-in cannot add uncaptured sources.

`model-preferences.js` preserves image preferences per connection/model without enabling unsupported fields. `generation-record.js` writes schema 1 allowlisted artifact details: bounded cleaned scene, labels/IDs, requested/dispatched options, known dimensions or null, outcome and reference descriptors. It excludes system instruction, full chat/context, keys and image bytes. M4 implements replay storage/Retry and Retry origin IDs; M7 renders records through a read-only redacted projection.

## Persistence and legacy ownership

Paid output admission reserves entry and conservative byte capacity before dispatch. `pending-artifacts.js` has four entries / 96 MiB including UTF-16 base64 accounting; a worst-case 32 MiB image reserves about 85.4 MiB. Visible unsaved outputs are never evicted to fund new paid requests. After 15 seconds an unresolved save releases the generation slot as save-indeterminate while retaining bytes and the actual chat fence until settlement. Save again reuses the output, never regeneration.

Accepted historical scene save/readback helpers are isolated in `scene-persistence.js`; retained retries have five bounded automatic attempts/backoff and namespace/target checks. New generation no longer infers story state or clears pending work without a confirmed replacement-state receipt. Preserve ambiguous legacy records rather than replaying them into another chat.

All appearance/story/cinematic/director/outfit/iteration modules and their loaders/jobs are removed. Historical settings/chat data/files remain opaque. Settings migration accepts additive 1.7.1- and 2.5.0-shaped fixtures without selecting a new provider. Retired presets can produce a disabled credential-free Custom draft only explicitly; keys are never copied automatically.

`gallery/legacy-ownership.js` only reads old looks/assets/pending references. Gallery clear/delete/trim never run appearance migrations, uploads, library revisions or file deletion. Protected evictions move to `legacy_gallery_archive`, including inline associations. `gallery/transactions.js` verifies Gallery-only candidate fields through bounded host readback; uncertain originals stay private for explicit session Restore. Restoration preserves newer records, archives conflicting originals and avoids duplicating newly moved payloads. Own mutations serialize; unrelated host clients remain outside this fence.

## Security bounds and verification

Provider JSON: 48 MiB success / 64 KiB error; raster artifacts: 32 MiB. Catalog: 2 MiB / 5,000 incoming entries / 15-second discovery deadline. Stored automatic catalog growth: 1,000 entries / 2 MiB per connection. Generation has no automatic timeout or paid retry. Actual raster bytes determine PNG/JPEG/GIF/WebP/AVIF MIME; active/unknown content is rejected.

Host image readers validate narrow same-origin paths before I/O, refuse redirects and use bounded reads. Gallery thumbnail object URLs have lazy ownership, 64 MiB retained payload accounting, 12 slots, two concurrent reads and cleanup. The shared M5 viewer owns one validated raster Blob at a time (up to 32 MiB encoded image bytes), independently aborts stale reads, revokes URLs on navigation/close/dispose, and downloads that same Blob without another fetch. These limits do not bound total browser heap or decoded pixels. Literal destination checks cannot prove DNS-aware backend egress policy. The unverified LinkAPI native system-instruction boundary remains documented in [network boundaries](docs/v3/network-boundaries.md); do not change its request shape based only on Google's upstream schema.

Notifications use per-call text escaping. Debug is opt-in and logs fixed events/categories/numeric status only. Host verification tools execute trusted source only with explicit acknowledgment; `node:vm` is not a security sandbox. No provider credentials, private settings, raw prompts or image payloads belong in Git/test artifacts.

Run `npm test` and `npm run test:browser`. Tests import retained modules or use actual `index.js` in an intercepted fake host; Node tests no longer inspect the entrypoint source. [Source-test inventory](docs/v3/source-test-inventory.md) records replacements and obsolete feature suites. Browser proof is simulated host engineering evidence, not live host persistence/provider quality. Release acceptance still covers actual host version, dimensions/likeness, touch behavior and remaining M8 release work. Keep the current manifest until the planned v3 release.

Catalog discovery only lists model IDs; it does not verify the selected route or image generation. Live generation verification is separate.

M4 replay/run presentation contracts, bounds and acceptance evidence are in [m4-run-and-retry.md](docs/v3/m4-run-and-retry.md).

M5 shared viewer contracts and acceptance evidence are in [m5-image-viewer.md](docs/v3/m5-image-viewer.md).

M6 correction uses the same kernel and delivery adapters. Private viewer origin tokens, captured context/delivery identity, pre-admission cancellation, source-first consent and rollback behavior are specified in [m6-correction.md](docs/v3/m6-correction.md). Correction records retain the combined effective scene up to 102,400 characters; ordinary generation keeps its prior 12,000-character retention cap.

M7 Details uses `request-details.js` for allowlist projection and native dialog lifecycle. New records and compact Gallery/chat labels redact then-active credentials before field caps; display re-redacts current known keys and credential-shaped values. Diagnostics retains its separate structural allowlist, applies value/discovery-key redaction before limits, and uses bounded generation-time masked plan inspections. [M7 details and preview contracts](docs/v3/m7-request-details.md) records cache ownership, expiry, dimension extraction, validation and release limits.
