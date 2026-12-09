# M0.5 source-test conversion inventory

Baseline: merged PR #11 (`3b1cfac`), 29 Node test files read `index.js`. Reading source is not always a regex test: `gallery-recovery.test.mjs` extracts and executes the production Gallery function with injected dependencies. Keep that behavior test until the production function has a retained module or equivalent browser coverage.

This inventory is a migration gate, not permission to remove coverage. No M2 feature is yet classified obsolete. Retired story/appearance/cinematic paths need an inert-path regression with legacy flags/data before their source guards are removed. Security and persistence bridges require actual production behavior coverage, not merely similar pure helpers.

## Converted in this slice

- `scene-generation-entrypoints.contract.test.mjs`: replace the registration/aliases and automatic-control assertions with `browser/entrypoints.behavior.spec.js` (real registered slash command, rendered-message callbacks, exactly one provider request) and `browser/settings.behavior.spec.js` (no automatic controls or dispatch with legacy flags/events). Keep the structural secondary-dispatcher retirement guard until M2.
- `settings-readiness.contract.test.mjs`: replace readiness-rendering and tab-ARIA wiring assertions with `browser/settings.behavior.spec.js` (missing key, polite status, no online claim, accessible incomplete label, focus/cancel and active-tab preservation). Keep layout, host-compatibility and cache guards until their behavior cases exist.
- `avatar-toggle.contract.test.mjs`: fully replaced and removed. `browser/avatar-payload.behavior.spec.js` verifies canonical character/persona payloads, global-off no reads/images, unsupported-reference model gating without erasing the saved preference, and inert legacy swipe/render/chat events. `browser/settings.behavior.spec.js` verifies default and both legacy migrations, one global checkbox and reload.

The initial slice replaced four Node source tests. The media/persistence slice replaces the remaining avatar contract test, completing the first whole source-consuming file: 28 of the original 29 files still have remaining source seams. Green counts are not a completion criterion.

## Remaining owning seams

| Node file under `test/` | Remaining behavior / disposition before removing source assertions |
| --- | --- |

| `custom-gemini-connections.test.mjs` | Real Custom API editor protocol/route controls. Keep existing pure validation/discovery behavior. |
| `gallery-recovery.test.mjs` | Production function evaluation, **not an unused source read**. Preserve recovery/save failure behavior while extracting Gallery in M2. |
| `linkapi-compatibility.test.mjs` | Preserve route and flag-migration tests; replace runtime legacy-control absence with browser assertion before deleting that guard. |
| `model-discovery.test.mjs` | Refresh/search/cancel DOM wiring; module discovery tests remain. |
| `outfit-retirement.test.mjs` | M2 inert startup with legacy outfit data before retiring guards. |
| `p4-story-memory-runtime.test.mjs` | Split M2-retired memory/staging lifecycle from retained previous-image/navigation behavior. |
| `phase-e-acceptance.test.mjs` | Production inspection state contains only redacted projection, never raw plans. Security gate remains. |
| `provider-catalog.test.mjs` | Real catalog refresh, saved selection and persistence. |
| `provider-contracts-phase-a.test.mjs` | Real startup settings migration/store bridge; keep pure migrations and model-record tests. |
| `provider-preflight-hardening.test.mjs` | Real method selection and legacy-consent inertness; preserve preflight policy tests. |
| `provider-registry.test.mjs` | Production snapshot to provider-neutral route resolution. |
| `provider-ui-projection.test.mjs` | Rendered registry-generated controls and distinct LinkAPI recovery action. |
| `refresh-models-ui.test.mjs` | Production refresh binding, revision/token invalidation and stale completion; controller tests remain. |
| `rp-cast-settings-runtime.test.mjs` | M2 retired cast surface inert under legacy state; preserve relevant identity/capture behavior. |
| `rp-cinematic-integration.contract.test.mjs` | M2 no cinematic loader/automation/context effect under legacy flags. |
| `rp-director-cast-integration.contract.test.mjs` | M2 no director-cast contribution or UI; retain global host references. |
| `rp-director-integration.contract.test.mjs` | Real ordinary-chat wand authority plus M2 inert appearance/director/story lifecycle. |
| `rp-iteration-runtime-wiring.test.mjs` | M2 no iteration dispatcher or UI; keep archived recipe roundtrip behavior. |
| `rp-reference-policy.test.mjs` | Production bridge projects reference descriptors and materialized assets together. Privacy gate remains. |
| `rp-visible-canon.test.mjs` | M2 retired per-character/canon UI inert; retain host identity behavior. |
| `runtime-plan-wiring.test.mjs` | Split retained capture/dispatch/reference/persistence bridges from M2 retired appearance/story/outfit state. |
| `scene-generation-authority.test.mjs` | Browser now covers rendered-message injection/no dispatch and registered slash/wand; retain remaining authority guards until all relevant production actions are exercised. |
| `scene-generation-entrypoints.contract.test.mjs` | Secondary-dispatcher structural retirement guard remains; registration/automatic-control checks converted above. |
| `scene-prompt.test.mjs` | Production cleaned prose/focus/context and outgoing prompt privacy; selected-passage browser case is partial coverage. |
| `settings-content-contract.test.mjs` | Split retained Gallery lazy rendering, reference capability and viewer accessibility from M2 retired appearance/extras UI. |
| `settings-load-performance.test.mjs` | Retained Gallery/load/recovery behavior; retire optional story/cinematic loader guards only after M2 inert tests. |
| `settings-readiness.contract.test.mjs` | Remaining layout and advisory host compatibility cache/abort; two source tests converted above. |
| `settings-ui-contract.test.mjs` | Real tab keyboard handling, refresh, Custom API lifecycle/revision, redacted diagnostics and responsive behavior; M2 replaces legacy Gallery-clear transaction separately. |

## Evidence and limits

Run `npm test` and `npm run test:browser`. Tests use real production imports with fake host storage/providers; they cannot prove live host persistence, billing, network-provider compatibility or arbitrary delayed retries. The failure case observes one second with no second request. Cancellation and stale-target cases release the delayed response and assert no attachment to the new target. M0.5 remains open for the remaining bridges listed above.


## Additional behavior bridges in the media/persistence slice

Two individual assertions inside retained source-consuming tests now have browser equivalents: startup removal of retired post-image surfaces (`browser/entrypoints.behavior.spec.js`) and Gallery image lazy/async attributes plus validated blob rendering (`browser/host-media-security.spec.js`). The old startup-log text anchor and unsafe direct-src assertion are removed. Other assertions in those files remain; this does not classify either whole file obsolete or complete the 29-file conversion gate.
