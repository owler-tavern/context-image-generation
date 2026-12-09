# M0.5 source-test conversion inventory

Status: **closed for entrypoint source reads**. The original baseline contained 29 Node test files reading `index.js`; a final search of Node test files found zero references. Executable behavior and retained pure tests replace the converted assertions, while retired feature tests are listed below.

## Behavior conversions and M2 retirement

- `browser/m05-retained.behavior.spec.js` exercises real entrypoint prompt cleaning, provider selection/dispatch, tab keyboard focus and persistence, safe inspector output, inert legacy story/appearance/cinematic settings and chat data, model filtering, previous-image opt-in, and character-description opt-in. Avatar payload and no-automatic-dispatch cases remain in `browser/avatar-payload.behavior.spec.js`, `browser/entrypoints.behavior.spec.js`, and `browser/settings.behavior.spec.js`.
- Production Gallery clear/archive and unconfirmed restoration are covered by the new Gallery browser cases; paid-result recovery remains covered by the existing recovery browser cases. The old Gallery source-evaluation test was removed after that replacement.
- Thirty-two source-only tests requiring retired appearance, story, cast, and cinematic surfaces were removed following the passing inert-legacy browser case. Pure tests exclusively exercising retired modules were removed with those modules. Tests of retained chat pending/save/readback were redirected to `lib/scene-generation/scene-persistence.js`; pure generation-plan, coordinator, response-reader, reference-policy, and Gallery rendering tests remain.
- Existing browser cases use a simulated host and intercepted providers. They do not establish live host/provider compatibility or prove arbitrary delayed events cannot dispatch.

## Entrypoint source-read gate

No Node test file references `index.js`. The final Custom Test-button stale-completion browser regression passed, alongside the Custom catalog revision race. Host compatibility has a real browser test covering advisory output, model selection and cached reads. Custom editor protocol/path switching, LinkAPI legacy-flag migration and dispatch, model search, previous-image and description opt-in also have passing browser cases. The Custom editor fixture supplies a deterministic UUID because its simulated HTTP origin lacks the secure-context API.

Tests reading documentation or static HTML/CSS may remain when checking those artifacts. The gate above concerns reads of the production entrypoint. Run the full Node and browser suites after all concurrent runtime and test changes; focused conversion cases do not substitute for that integration check.

## Retired files and replacement evidence

The following runtime files are absent from the integrated tree. The legacy-data browser case verifies historical flags, settings, and chat fields remain opaque and unchanged; global avatar/previous-image and description tests cover retained reference paths. Gallery clear/archive and paid-result recovery have separate browser cases. Scene persistence and the shared response reader moved to retained modules with their pure tests preserved. This evidence does not claim a new implementation of the deleted features.

- `lib/optional-feature-lifecycle.js`
- `lib/optional-feature-loader.js`
- `lib/providers/native-hosted.js`
- `lib/rp-auto.js`
- `lib/rp/appearance-assets.js`
- `lib/rp/appearance-library.js`
- `lib/rp/appearance-migration.js`
- `lib/rp/appearance-operations.js`
- `lib/rp/appearance-removal.js`
- `lib/rp/appearance-runtime.js`
- `lib/rp/appearance-truth.js`
- `lib/rp/canon-generation-capture.js`
- `lib/rp/canon-reference-resolver.js`
- `lib/rp/cast-policy.js`
- `lib/rp/cast-settings-ui.js`
- `lib/rp/chat-canon.js`
- `lib/rp/cinematic-automation.js`
- `lib/rp/cinematic-runtime.js`
- `lib/rp/cinematic-ui.js`
- `lib/rp/continuity-shelf.js`
- `lib/rp/director-cast.js`
- `lib/rp/director-runtime.js`
- `lib/rp/director-ui.js`
- `lib/rp/identities.js`
- `lib/rp/iteration-domain.js`
- `lib/rp/iteration-ui.js`
- `lib/rp/outfit-lock.js`
- `lib/rp/outfit-persistence.js`
- `lib/rp/persistence-verifier.js`
- `lib/rp/reference-plan.js`
- `lib/rp/reference-readiness.js`
- `lib/rp/scene-generation.js`
- `lib/rp/scene-inspection.js`
- `lib/rp/scene-interpretation.js`
- `lib/rp/story-memory-entry.js`
- `lib/rp/story-memory-runtime.js`
- `lib/rp/story-memory-ui.js`
- `lib/rp/story-memory.js`
- `lib/rp/story-state.js`
- `lib/rp/visible-canon-persistence.js`
- `lib/rp/visible-canon.js`
- `lib/scene-generation/reference-contributors.js`

The following test files were removed as retired-only or as source-only guards replaced by those behavior cases (Gallery recovery specifically maps to the Gallery browser cases):

- `test/gallery-recovery.test.mjs`
- `test/optional-feature-lifecycle.test.mjs`
- `test/optional-feature-loader.test.mjs`
- `test/outfit-retirement.test.mjs`
- `test/p4-story-memory-runtime.test.mjs`
- `test/provider-wave1-hardening.test.mjs`
- `test/provider-wave1.test.mjs`
- `test/provider-wave2-native.test.mjs`
- `test/rp-appearance-assets.test.mjs`
- `test/rp-appearance-library.test.mjs`
- `test/rp-appearance-migration.test.mjs`
- `test/rp-appearance-operations.test.mjs`
- `test/rp-appearance-removal.test.mjs`
- `test/rp-appearance-runtime.test.mjs`
- `test/rp-appearance-truth.test.mjs`
- `test/rp-auto.test.mjs`
- `test/rp-canon-generation-capture.test.mjs`
- `test/rp-canon-reference-resolver.test.mjs`
- `test/rp-cast-settings-ui.test.mjs`
- `test/rp-chat-canon.test.mjs`
- `test/rp-cinematic-automation.test.mjs`
- `test/rp-cinematic-integration.contract.test.mjs`
- `test/rp-cinematic-runtime.test.mjs`
- `test/rp-cinematic-ui.test.mjs`
- `test/rp-continuity-shelf.test.mjs`
- `test/rp-director-cast-integration.contract.test.mjs`
- `test/rp-director-cast-runtime.test.mjs`
- `test/rp-director-cast-ui.contract.test.mjs`
- `test/rp-director-cast.test.mjs`
- `test/rp-director-integration.contract.test.mjs`
- `test/rp-director-runtime.test.mjs`
- `test/rp-director-ui.test.mjs`
- `test/rp-identities.test.mjs`
- `test/rp-iteration-domain.test.mjs`
- `test/rp-iteration-p3.test.mjs`
- `test/rp-iteration-runtime-wiring.test.mjs`
- `test/rp-iteration-ui.test.mjs`
- `test/rp-outfit-lock.test.mjs`
- `test/rp-outfit-persistence.test.mjs`
- `test/rp-persistence-verifier.test.mjs`
- `test/rp-reference-plan.test.mjs`
- `test/rp-reference-readiness.test.mjs`
- `test/rp-scene-inspection.test.mjs`
- `test/rp-scene-interpretation.test.mjs`
- `test/rp-story-memory-entry.test.mjs`
- `test/rp-story-memory-ui.test.mjs`
- `test/rp-story-memory.test.mjs`
- `test/rp-story-state.test.mjs`
- `test/rp-visible-canon-persistence.test.mjs`
- `test/rp-visible-canon.test.mjs`
- `test/runtime-plan-wiring.test.mjs`
- `test/scene-generation-entrypoints.contract.test.mjs`
- `test/scene-generation-reference-contributors.test.mjs`

`lib/rp/identities.js` and its heuristic-only test were also removed after identity capture was retained in the production entrypoint. Character, persona, and group ordering are covered through browser payload tests; active reference materialization remains in `lib/rp/references.js` and its module tests.

`test/rp-cast-settings-runtime.test.mjs` was removed after its exclusively retired cast-surface tests were replaced by the M2 inert-legacy regression; it contained no tests afterward.
