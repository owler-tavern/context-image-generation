# v3 migration and rollback validation

Status: **PARTIAL acceptance; synthetic settings-shape coverage verified**. No scrubbed real 1.7.1 or 2.5 export was supplied or found in the repository's fixture inventory. These results must not be described as real-export validation. Installed profiles and credentials were not read or modified. No generation or provider calls were made.

## Reproduce and evidence

Run `node --test test/v3-upgrade-rollback.test.mjs test/v25-rollback.test.mjs` from the repository root. Result on 2026-12-10: **16 passed, 0 failed** (10 new tests and 6 existing historical tests). Runtime is a standalone Node process, not an installed TauriTavern host.

Validation baseline: `560afbfb63e38d28e0d2fc995c732b1ac24dea05` on `test/v3-validation`. The new test reads the working-tree `index.js`, extracts the actual `defaultSettings` and private `loadSettings`, and executes them with the real current migration modules. Each load clones input and output. Host save calls are counted, with zero on the second load. UI rendering, model-selector controller integration, pending-scene recovery, gallery rendering, readiness and automatic model refresh are explicit no-op stubs. This exercises actual settings-loader migration behavior, not full host startup or model-selector behavior.

Historical rollback targets:

- 2.5.0: existing authentic fixture pinned to `a24f157f0b57e17ea7c64d057ee71055953a6281`. Its original harness stubs `updateModelDropdown`; model fallback behavior is therefore outside its coverage.
- Current main 1.7.1: new authentic loader fixture pinned to `23d82eca5b175c19efc013ab1ccae6153701a50e`, index blob `08368877636bd2b7a6e67f0ff0ac148c7720db6a`. The historical header says 1.3.3, but the pinned manifest identifies 1.7.1. Verbatim loader/defaults/key/model-access declarations are extracted from that index. Actual `updateModelDropdown` is retained because it mutates the selected model. Pure dependencies are pinned unchanged: registry `56b9621399114a9308e287be61d03b411261787a`, UI projection `1b2cfe83bdc72ecfee6fa6f405b7cd1872cdd17a`, model manager `9a9aac87ffb5619fe051b989f70c150573f8c6f3`. Dependency Git blob hashes and fixture SHA-256 are verified by the test without requiring Git history.

## Verified behavior

The 1.7.1-shaped and 2.5-shaped synthetic inputs preserve compatible provider/model selections, global avatars, explicit previous-image opt-in, gallery entries, opaque future data and synthetic key maps during v3 migration. Second v3 loads have identical complete output and zero migration saves. Upgrade, historical rollback, repeated rollback and re-upgrade remain state-idempotent for these cases. Per-model preference data survives both historical loaders as opaque data; historical loaders do not interpret those v3 preferences.

The actual v3 loader disables previous-image reuse when no prior explicit opt-in marker exists, writes marker 1 and does not repeat the migration. Explicit global avatar `false` takes precedence during v3 loading even with an old split flag `true`. A deliberate global preference write using the real `writeGlobalAvatarPreference` reconciles legacy flags, so that choice survives both historical loaders.

Main 1.7.1 preserves a new local model ID when it has a compatible `provider_models` mirror. Without that mirror, a LinkAPI selection `synthetic-new-image-model` resets to `gemini-2.5-flash-image` through the actual historical fallback. This passing characterization test records lost behavior; it is not a compatibility success. Unknown modern custom-provider ID/model strings remain in storage, but `projectProviderUi` returns `undefined`: main cannot offer or use those custom connections. No claim is made that modern provider choices are universally usable after downgrade.

## Acceptance gap and next validation

Real-export provenance remains missing. The fixtures contain only explicitly synthetic shapes and dummy credential strings. Supply scrubbed real 1.7.1 and 2.5 settings exports (no secrets), identify their source versions, and repeat upgrade, serialization, second load and both historical rollbacks before closing real-profile migration acceptance. Real host/UI startup, host persistence, full model-selector integration and provider generation remain unverified by this suite. Preserve a pre-upgrade settings backup when evaluating downgrade behavior; opaque modern data surviving storage does not imply historical runtime support.

Only tests, pinned fixtures and this validation document were added. Production behavior was not changed, and no commits or pushes were made.

### Supported writer versus missing-mirror characterization

The exact missing-mirror probe starts with `{ provider: 'linkapi', model: 'synthetic-new-image-model', use_avatars: true, use_previous_image: true, previous_image_opt_in_version: 1, aspect_ratio: '3:4', image_size: '2K', provider_keys: { linkapi: 'SYNTHETIC-NOT-A-CREDENTIAL' }, linkapi_key: 'SYNTHETIC-NOT-A-CREDENTIAL', gallery: [{ id: 'synthetic-gallery-entry', url: '/synthetic/example.png' }], opaque_future: { nested: ['preserve', { value: 7 }] } }`. It has no `provider_models` record. Actual main fallback recognizes neither a built-in nor local model, then selects its flash-variant default `gemini-2.5-flash-image`. Compatible-model preservation is the desired rollback condition; this input fails that condition and the test explicitly characterizes the fallback instead.

Inspection found that the supported v3 manual-model producer `setProviderModelRecords` writes both `model_records` and `provider_models`; `index.js` manual model save and host catalog configuration use that function. An additional test calls the real writer plus `rememberImageModel`, verifies the legacy mirror exists, and confirms main preserves its selected model. A missing mirror is therefore a compatibility boundary demonstrated by deliberately incomplete synthetic state, **not a confirmed defect from a supported v3 manual-model save**. Custom provider UI absence is an expected historical capability limit. The final combined result after this additional writer check is **16 passed, 0 failed (10 new, 6 existing)**.

### Cross-platform fixture provenance correction

Linux CI exposed a test-harness checksum defect: the initial loader SHA-256 covered Windows CRLF checkout bytes while Git stored LF. The provenance test now canonicalizes only CRLF pairs to LF, retaining original upstream Git blob assertions for dependencies and the canonical LF loader SHA-256. Both LF and CRLF representations are explicitly checked against the pinned values. This changes test provenance handling only; the historical source and runtime behavior remain unchanged. Targeted rollback tests pass (16/16). Independent `git show` checks confirmed the three dependency files match their pinned upstream blobs and all extracted loader declarations match the pinned index source after line-ending normalization.
