# v3 status

Updated 2026-12-13. Target branch: `v3`. No v3 release, main merge or installed runtime change.

## Keep current preferences when switching models

Model and provider selection now retains the current aspect ratio, image size,
thinking level, search choice and other global preferences. Selection no longer
restores an older per-model snapshot or applies defaults to a newly selected
model. Historical preference snapshots remain intact for compatibility. Existing
capability checks continue to omit unsupported request options without erasing
the saved preference. Verification covers switching to an unseen model, stale
destination snapshots, provider round trips, reload and temporarily unavailable
size options.

Validation: all 686 Node tests and 15 Chromium setup tests passed. The browser
regression checks aspect ratio, 2K/4K size, thinking/search preferences, provider
round trips and reload. Native installed-host acceptance remains unverified.

## Optional references on unverified Images models

Users can enable avatar and previous-image references on assigned OpenAI Images
routes whose reference support is unknown. Preferences show an unverified note;
catalog evidence stays unknown and explicit unsupported evidence remains disabled.
Actual selected references use a same-origin multipart image-edit request. No
references preserves text-only generation. Rejected edits never automatically
retry without images. Missing local avatar files retain the existing visible
omission notice and use the remaining available references.

An extension limit of 16 trial references, 10 MiB per image and 32 MiB combined
does not claim a verified gateway/model limit. Standard Images endpoints are
required for reference requests. Existing source-image correction eligibility
and Gemini transports are unchanged. Details and plan snapshots retain reference
evidence without marking the trial limit as a known model limit.

Validation: 686 Node tests and 219 simulated-host Chromium tests passed, including
new checkbox, text-only, exact multipart bytes, missing-avatar and rejected-edit
cases. Independent code review passed after fixing explicit capability evidence
being overridden by legacy reference counts. Native Tauri acceptance, paid
LinkAPI reference generation and likeness remain unverified. See
`docs/v3/openai-reference-inputs.md` for the request contract and rollback scope.

## Objective

Configure once, then illustrate a message or selected passage with one click. Five built-ins plus Custom API, global character/persona avatars and Gallery; no appearance/story/cinematic tools. All six approved UI concepts remain in release scope.

## M8 user-testing follow-up

The user reports that image generation works in the installed M8 branch. Screenshots exposed two layout bugs: empty Gallery preview sections ignored hidden attributes, and run status cards became extra columns beside messages. Hidden settings descendants now stay hidden. One status line per message lives inside the message content below the image, shows a live elapsed timer during a request, and offers Details for the currently displayed attachment after completion. Host arrow navigation selects that attachment's persisted record; records remain available after the session cache expires. Latest failures retain Retry/recovery controls while Details still describes the displayed saved image. Historical pending operations do not override a later successful request.

Validation: 675 Node tests and the full 185-case browser suite passed, plus the additional failed-request/selected-image regression (four M8 cases passed together). Mobile/desktop placement and repeated generation are covered. Independent review findings were addressed. Native Tauri layout/swipe acceptance of the follow-up remains unverified; no paid requests were made by Codex.

Branch cleanup removed 14 branch tips that exactly matched merged PRs #10–#23. At that stage six remained: `main`, `v2`, `codex/v2.5`, `codex/v3`, `codex/v3-m8`, and `codex/settings-ui-redesign`; the subsequent two-branch decision below supersedes that inventory. The settings redesign branch contains post-merge work and was retained. Development uses the separate Git worktree; the installed profile is unchanged by these edits.

## Connection, scene editing and Gallery follow-up

Connection now gives the model its full width, keeps search on demand, and groups routing, manual IDs, catalog metadata and opt-in logging under Advanced. The Done/back-to-chat button and persistent diagnostics export were removed. Diagnostics stays in Details; errors without Details expose a contextual export action, including failures before run admission.

Details offers Edit scene and an explicit Generate new image action. The updated scene replaces the old text through the existing correction pipeline, with bounded inputs, opaque origin validation, current-route/chat checks, duplicate-submit protection and paid-result recovery. Chat edits append a new attachment; Gallery edits add a new item. Original records and images are retained. Cancelling or switching chats during custom-route review prevents dispatch. The editor states that current connection/preferences apply and announces admission progress.

Gallery clearing now uses an extension-owned native confirmation and reports blocked/uncertain/error outcomes inline. Unsaved images still block destructive history mutations; saving or discarding them permits clearing. Referenced files, chat attachments and historical appearance data are preserved. The precise cause of the user's former native no-confirmation symptom was not reproduced; no unsupported host Popup incompatibility is claimed.

Validation: **678 Node tests and 214 browser tests passed**. Independent functional review found no remaining blocker. Impeccable's isolated design and detector assessments found two P2 UX issues (duplicate setup instruction and silent scene admission); both were addressed. Its one broken-image warning is a false positive for the deliberately hidden, unset preview. The first hosted browser job failed before tests because ubuntu-latest resolved to Ubuntu 26.04 and required font packages were unavailable. The browser job is pinned to Ubuntu 24.04; its hosted rerun verifies that environment fix. Native host theme/contrast, screen-reader and user acceptance remain unverified. No paid provider calls or installed-profile edits were made by Codex. The separate development checkout remains on `codex/v3-m8`.

## Current milestone

PR #24 is merged, integrating M8 release preparation and the native-testing follow-ups. The user reports successful image generation and that the follow-up appears to work. The latest application changes passed 678 Node tests, 214 browser tests and all four push/PR jobs; the browser runner is pinned to Ubuntu 24.04. The canonical development/testing branch is now `v3`. Release acceptance, remaining security boundary disposition, asset-history/distribution decisions and final version/main release remain open; branch consolidation is not a release.

| Milestone | Status |
| --- | --- |
| M0 baseline/release path | Branching decided; current LinkAPI settings/route captured read only. Asset footprint and live host/provider acceptance remain release gates |
| M0.5 harness/conversions | Original 29-file entrypoint-source gate closed: zero Node test references to `index.js`; behavior replacements and obsolete suites documented |
| M1 retained safeguards | Response/media/catalog limits, private credentials, safe notifications, paid-result recovery, indeterminate saves, bounded persistence and diagnostics implemented; gateway system authority and DNS/backend evidence remain open |
| M2 scope reduction | Implemented and tested: retired modules/jobs/presets removed, historical data inert, Gallery-only ownership transactions |
| M3 saved setup/references | Implemented and tested in the simulated host: catalogs, model preferences, additive migrations, ordered references and generation record writing |
| M4 run UI/Retry | Implemented: coordinator-subscribed status, per-run Cancel, guarded session replay, explicit recapture and paid-save recovery |
| M5 viewer | Implemented: shared chat/Gallery dialog, collection navigation, zoom/pan, validated download and focus/scroll cleanup; 650 Node / 137 browser cases passed |
| M6 correction | Implemented: 654 Node / 162 browser cases passed |
| M7 Details | Implemented: redacted read-only facts/Copy, actual dimensions, delivery outcomes, captured previews and safe diagnostics; 669 Node / 180 browser cases passed |
| M8 release | Preparation in progress; paid live acceptance, packaging/history disposition and release remain open |

## Completed

- M7 selected-artifact/run Details separates requested/dispatched/actual facts and provider/delivery outcomes. New metadata is redacted before storage caps; Copy/Viewer/diagnostics use safe projections. Actual-reference previews retain bounded private bytes with proactive expiry and no changed-avatar substitution. See [M7 contracts](v3/m7-request-details.md).

- M6 correction uses the common kernel, private source authority, exact delivery/target identity and source-first consent. Legacy fallback never invents a prompt; repeated foreign Gallery corrections cannot inherit ambient avatars/descriptions. See [M6 contracts](v3/m6-correction.md).

- M5 shared viewer: CIG-owned chat collections and Gallery snapshots, bounded validated local reads, safe Blob downloads, keyboard navigation/focus wrapping, zoom/pan and native modal cleanup. Separate Gallery viewing/removal touch targets and live DOM indices fix ambiguous tile actions. See [M5 contracts and evidence](v3/m5-image-viewer.md).

- M4: per-run queued/preparing/generating/saving/terminal status stays with the validated originating message or a chat-scoped fallback. Elapsed time is factual and outside the live announcement region. Per-run Cancel ends at the commit boundary; slow saves show Still saving with Download and retain the artifact/fence.
- Explicit Retry uses the same kernel and delivery controls, captures current credentials for the same route, and compares the frozen effective scene/options plus target, route, instruction and actual reference fingerprints. Changed/expired inputs require a visible current-message review and new paid-request confirmation. Failed storage offers Save again/Download, never paid Retry.
- Replay stores no keys, raw responses, system prompt or image bytes. It allows 32 completed descriptors / 30-minute idle LRU, with a separate 32-active-descriptor bound. Active requests remain pinned. Optional cache failure never blocks an original generation; exact Retry fails closed. Current-message generation remains available after reload/eviction.
- Teardown cancels only cancellable runs, stops timers/subscriptions, and prevents a late reference preparation from starting a paid request. M4 generation records identify Retry origin run IDs. See [M4 contracts and verification](v3/m4-run-and-retry.md).
- Foundation work through [PR #18](https://github.com/owler-tavern/context-image-generation/pull/18). Prior detailed evidence is retained in [pre-M2 status](v3/history/pre-m2-status.md); full audit traceability remains in [the plan](V3_IMPLEMENTATION_PLAN.md).
- Physically removed appearance, story, cinematic, director, iteration and outfit runtime modules/loaders/jobs. Historical settings/chat metadata/files remain opaque and unchanged. Retained scene save/readback helpers were split out; new generation does not infer story state or retire old pending work without a confirmed replacement-state receipt.
- Gallery clear/delete/trim only read historical ownership. Protected records, including inline associations and pending-operation dependencies, move into `legacy_gallery_archive` without appearance writes, migration uploads or deleting files. Unconfirmed saves retain originals for explicit session Restore; lossless/idempotent restoration handles missing IDs, conflicts and existing archives without duplicating moved payloads.
- Active registry is Google AI Studio, OpenRouter, OpenAI, LinkAPI and TokenReply. Retired selections stay inactive. Explicit compatible conversion creates a disabled, credential-free Custom draft; explicit key clearing touches only that retired provider.
- Connection, Preferences and Gallery tabs; saved connection/model choices and per-model image preferences. Global avatar intent wins over preserved split flags. Unsupported options remain saved but are omitted from requests.
- Automatic 24-hour catalog freshness, manual Refresh, coalescing, revision checks and failure backoff. Last-good/manual/selected records survive failures and partial listings. Admission is 1,000 records / 2 MiB growth per connection; reads/pagination share 2 MiB / 5,000 entries / 15 seconds. Custom gateways without catalogs stay manual-only. No paid probes, automatic selection or host-key copying.
- Google/OpenRouter use the host-owned status bridge, with its partial-inventory limitations disclosed. Unknown host IDs get a configured adapter only after explicit selection, without optional capability claims. Complete upstream listing needs compatible host support.
- Reference order: clicked speaker, active character, persona, remaining group members, then optional previous image. Deduplicate/cap before reads; no cast heuristics. Missing optional images produce a notice. Opt-out during a held read strips bytes before dispatch; later opt-in cannot add uncaptured sources.
- Generation record schema 1 writes bounded cleaned scene, artifact/origin, labels/IDs, requested/dispatched options, actual dimensions or null, outcome and reference descriptors. It excludes full chat/system text, keys and image bytes. Replay/Retry is now implemented in M4; Details rendering remains M7.
- Current sanitized installed baseline: LinkAPI `gemini-nano-banana-3-c`, Gemini proxy, avatars on, previous image off, 16:9, saved 2K. An exact mocked real-entry regression preserves its route after refresh/reload, sends both avatars and 16:9, and retains 2K while omitting the unsupported resolution field. No installed keys/files were copied into tests or changed.

## Verification

- M7 full milestone suites: **669 Node tests and 180 Chromium browser cases passed**. Eighteen M7 browser cases cover read-only actions, redaction/storage rotation and field caps, actual dimensions, truthful delivery, captured previews/expiry/reload, identity collisions and modal/copy lifecycle; responsive screenshots were inspected. Independent final scoped review found no remaining P1/P2; exact-head and post-merge CI are tracked in the milestone PR.

- M6 full milestone suite: **654 Node tests and 162 Chromium browser cases passed**. Nine dialog and sixteen real-index correction cases cover explicit intent, source consent/order, legacy/Preview origins, current credentials, changed-target recovery, confirmation cancellation, repeated foreign-origin isolation, distinct delivery and persistence recovery. CI for the exact PR commit gates merge; live correction quality remains unverified.

- M5 full suites: **650 Node tests and 137 Chromium browser cases passed**. The removed old popup mock accounts for one fewer Node case; 20 real-browser viewer cases cover the replacement, including native keyboard wrap, chat focus/scroll, media/URL cleanup and external native close. Independent scoped review found no remaining P1/P2; publication CI is tracked in the milestone PR.

- M4 full local Node suite: **651 passed**, no failures/skips. Obsolete feature suites were removed with their implementations; retained persistence, security, decoding, admission and coordinator behavior remains covered.
- M4 full local Chromium suite: **116 passed**, including real-entry generation, cancellation/stale/save recovery, safe media, legacy inertness, catalog/auth/route races, preference round trips, group references and live opt-out. The final UI/teardown slice passed 9/9; CI runs all 117 cases. M4 adds exact focused-scene replay, duplicate clicks, current/rotated keys, changed target/route/reference review, expiry/reload, cache fallback, queue/active cancellation, safe saving and teardown.
- Source conversion inventory: zero Node test references to `index.js`. Active import traversal found no missing workspace modules; host imports are external. See [inventory](v3/source-test-inventory.md).
- Independent review identified Gallery restoration preservation issues; corrected with a retained transaction and null-ID/conflict/archive regression. Final scoped review found no remaining P1/P2 after wrapped-settings and captured-record deletion fixes; nine Gallery transaction cases and four Gallery browser cases verify those edges. Desktop/phone keyboard and overflow checks passed; screenshots were inspected and checkbox/mobile layout issues corrected.
- Publication: [PR #19](https://github.com/owler-tavern/context-image-generation/pull/19) targets `codex/v3`; merge requires the reviewed head and green Node/browser jobs. No live provider calls, paid quality tests or actual host patch was run.

## Open release gates and limits

- M8 release acceptance remains ahead. The manifest stays at its current version until the planned v3 release.
- LinkAPI gateway support for separate native system instructions remains unverified; retain the working shape. Browser destination checks cannot establish DNS-aware backend egress policy. Actual installed host version, persistence, CORS, output dimensions/likeness, touch and quality acceptance remain unverified.
- Current concept previews are compressed to 1.23 MB; original PNG blobs remain reachable in Git history. No external original-asset upload or history rewrite occurred; full-clone footprint remains unresolved before main merge.
- Unsaved paid-image bytes and unconfirmed Gallery restore history are session-only. Other host clients are outside this extension's write fences. Media payload limits do not cap total browser heap/decoded pixels.
- The old shared Git metadata was no longer present. The preserved task checkout was reattached to isolated metadata cloned from verified base `3388130`; installed runtime and original repository metadata were unchanged by that recovery.

## Decisions

- User decision, 2026-12-10: keep only `main` (stable) and `v3` (development/testing). PR #24 is merged. The old M8/v3/v2.5/v2/settings branches are archived and retired. The complete recovery bundle and branch-tip manifest are retained outside the installed profile. Main remains at its previous stable commit until release acceptance; eventual upgrade is 1.7.1 → 3.0.0.
- Five built-ins plus Custom, global avatars and independent previous image. No replacement story/appearance/cinematic features.
- No automatic paid retries, generation deadline, swipe/tag spending, host-secret copying, destructive legacy purge or analytics.
- Intercepted engineering proof is distinct from live acceptance; catalog presence is distinct from route/capability verification.

## Next action

Continue native acceptance on `v3`: avatar/reference quality, edited-scene generation, Gallery clear and persistence after reload. Close the outstanding release checks in [M8 acceptance](v3/m8-release-acceptance.md), including gateway/security boundary and asset-history/distribution disposition, before version 3.0.0 or a main release PR. TauriTavern installations previously on `codex/v3-m8` must select `v3`.

---

## Historical v2.5 status (preserved)


## October 9 repository and download cleanup
- Objective: remove obsolete public working notes and keep developer-only files out of source ZIP installations.
- Scope: remove six tracked product/planning/review files on `codex/v2.5` and one obsolete research file on `main` (five planning files were already removed there); preserve each branch's runtime, tests, provider documentation, and release behavior.
- Implemented: export-ignore rules for tests, CI, agent instructions, and development configuration; ignore rules for local tools/caches; installation guidance explaining Git metadata and manual ZIP updates.
- Verified: `npm test` passed **980/980** on `codex/v2.5`; the independent main tree passed **35/35** tests. Exact tree diffs confirm every runtime file is unchanged. Main and v2.5 archives contain **16** and **103** files respectively, with required runtime/docs present and tests, CI, agent/config files, obsolete notes, and `.git` absent. Diff checks passed. A disposable Windows file replacement reproduced access denial with ReadOnly and succeeded after clearing that attribute; installed Git objects were untouched.
- Limitation: `.git` is created locally by Git-based installers and is required for their update workflow. Repository cleanup cannot prevent its creation. The owner supplied a mobile-to-PC sync failure replacing `.git/objects/ca/a4afd370b2e9238f4d480f67c3a82d37b042c7`; that exact local file has the Windows ReadOnly attribute. Official v2.2.0 source exposes extension sync categories and its file replacement helper does not handle read-only destination files. Documented the workaround of leaving Extensions out of sync and managing installs independently. No sync setting, Git object attribute, or installed host has been changed; no sync retry has been performed.
- Rollback: revert the branch-specific cleanup commit; removed tracked notes remain recoverable in Git history.
- Publication check: the first atomic push was rejected because this checkout fetches only `codex/v2.5` by default, leaving cached `origin/main` stale. Explicitly refreshed both branches; main already contained the earlier five-file cleanup. Reparented the isolated cleanup tree onto current main after confirming that its only intervening changes were those same five deletions. No force-push or runtime merge was used.
- Next action: leave Extensions unselected in TauriTavern sync, manage extension installations independently on each device, and retry the owner's mobile-to-PC sync. Actual sync acceptance remains unverified.

## October 9 scene-only prompt filtering
- Objective: send narration/dialogue rather than scene plans, tracker text, nested visual dashboards, or hidden thoughts.
- Preset correction: the supplied scene was one example, not a universal schema. Removed the `<prose>`-only assumption; preserve narrative outside/inside any wrapper and exclude positively identified metadata. Extended tag spelling variants, metadata HTML attributes/summary labels, and paired bracket blocks. No model call or host regex execution is introduced.
- Current state: raw clicked-message text also entered the supporting-context prompt and scene/cast inference.
- Target and scope: one dependency-free scene-text extractor and prompt assembler at the shared capture boundary; reuse providers, references, generation instructions, delivery, and original chat/target fingerprints.
- Stages: remove identified metadata across preset structures; clean supporting context and validate selected focus; exercise final provider payloads and run regressions.
- Implemented: shared filtering for wand/slash, cleaned inference and context, metadata-only failure before provider dispatch. No stored messages or settings are rewritten.
- Verification before preset correction: **976 tests passed, 0 failed, 0 skipped** (`npm test`), including 12 new scene-filter tests. Neutral fixtures mirror the supplied wrapper structure; Gemini proxy/native request builders and mocked OpenAI Images dispatch contain only the cleaned scene plus existing instructions. JavaScript syntax and `git diff --check` passed. No provider/network call was sent.
- Preset correction verification: **980 tests passed, 0 failed, 0 skipped** in the final `npm test` after all review fixes. Includes 16 scene-filter tests covering alternative wrappers, unwrapped narrative, HTML metadata containers, summary labels, and paired brackets. Syntax and diff checks passed. These fixtures are simulated formats, not acceptance evidence for every user preset.
- Critique/fixes: independent reviewer identified two P2 text-preservation issues (longer closing code fences and the word `hidden` inside quoted attribute values). Both corrected and regression-tested; re-review approved with no new findings. Initial targeted-test failures also exposed fixture whitespace and missing dispatch-harness route/signal fields; the corrected harness reaches the mocked endpoint. The final full run followed all code changes.
- Preset correction critique: independent reviewer identified occurrence-level bracket pairing and quote-aware summary parsing issues, including bracket-like text inside comments/attributes and nested summary formatting. All reported examples now have passing regression assertions. The shared quote-aware token stream is reused for those paths. Review stopped after three rounds as required by the critic policy.
- Risks: unknown unwrapped tracker formats cannot be identified universally; incomplete omitted blocks discard their remainder. Installed-host and paid-provider behavior remain unverified.
- Next action: use short boundary snippets from the owner's other presets to establish rules for remaining unlabelled/unknown trackers, then verify actual installed-host prompts. This is not universal preset acceptance.

## Objective
Add the exact LinkAPI Nano Banana 2.1 model on `codex/v2.5`, preserving the previous Nano Banana 2 controls and the existing generation/delivery workflow.

Previous release objective:
Ship the consolidated branch review and September 16 user feedback on `codex/v2.5`, preserving both local installations and existing user data.

## Local Gallery follow-up

A reported M8 Gallery screenshot exposed an empty generated-image preview. The settings content-section flex rule overrode the HTML hidden attribute. The local fix explicitly hides all hidden settings descendants, with a regression covering host flex styles and the visible empty Gallery state. Eight targeted settings/M8 browser tests passed. Not yet published or verified in the installed native host.

## Current milestone
October 7 follow-up: LinkAPI `gemini-nano-banana-2.1` native Gemini integration is implemented and mock-verified on `codex/v2.5`; all 964 regression tests pass. Live provider/browser acceptance remains open.

Extension review shipped. Follow-up host correction: SillyTavern patched and offline verified; TauriTavern stable 2.2.0 replacement built and tested, staged pending closure of the running app for smoke testing and installation.

## October 7 implementation plan
- Current state: LinkAPI Gemini presets use the host proxy, whose image-model allowlist does not include the new gateway ID.
- Target: a selectable built-in model sends native `contents` to the exact user-supplied `https://linkapi.ai/v1beta/models/gemini-nano-banana-2.1:generateContent` endpoint, using the existing LinkAPI key and generation coordinator.
- Extend the registry, route-evidence contract, and dispatch adapter boundary; reuse bounded response reading, image decoding, error normalization, model discovery, and UI projection. Preserve all existing routes and saved selections.
- Stages: add the curated native route and adapter; exercise selection/discovery/reload and mocked dispatch success/failures; run the complete regression suite and inspect the final diff.
- The owner confirmed that all previous Nano Banana 2 features are available for this model. Preserve the same four-reference extension limit, image sizes, aspect ratio, thinking, and Google Search controls; translate them into native Gemini fields. This is an owner-supplied compatibility requirement, not live provider verification.
- Live browser CORS and paid provider generation require separate acceptance evidence. Rollback is the narrow extension commit; no host patch, credential migration, or saved-model rewrite is required.

## Completed
- October 7: added the exact Nano Banana 2.1 model and native route using the existing LinkAPI key. Preserved avatar/previous-image bytes and full ordered prompts; added native aspect ratio, 512px–4K resolution, thinking, and Google Search fields. Existing model routes, saved selections, delivery, and catalog safety remain unchanged.
- Follow-up cleanup: removed runtime handlers/rendering for retired Automation controls, manual-retrigger/focus/settings-update helper APIs, unused automatic-generation/swipe defaults, and retired scene-preference interpretation/defaults. Existing bounded saved values remain opaque compatibility data; active optional cinematic cards retain their runtime. Removed obsolete tests alongside deleted APIs and retained migration regression coverage.
- Integrated Add/Edit connection beside the active connection selector, with focus and explicit activation.
- Combined model search, selection, and refresh; removed blank conditional actions and garbled labels.
- Simplified Scene details to Generation instruction; removed empty Automation UI and retired preference handlers. Legacy saved values remain inert.
- Kept reference controls visible with supported/unsupported/unknown explanations and preserved choices across model changes.
- Preserved source-story prompts; added an explicit aspect-ratio instruction while retaining structured request fields.
- Preserved exact provider model IDs. Added current final Gemini choices only for Google AI Studio; host migration metadata produces a nonblocking advisory.
- Recovered stale-target/chat-save-failure images even when optional Gallery is disabled. Recovery awaits settings persistence and errors do not announce success.
- Preserved sanitized HTTP-200 host errors and provider/model attribution; repaired string-message prompt flattening.
- Restored the missing tracked test helper, added `npm test` and GitHub Actions, and set release metadata to 2.5.0.
- Removed four obsolete tracked agent reports/specs; ignored local attachment caches and working notes without deleting them. Retained decision records and compatibility data.

## Verification
- October 7: **964 tests passed, 0 failed, 0 skipped** (`npm test`), including 16 new native-route tests. These exercise UI projection, catalog refresh/reload, settings migration, exact URL/auth/payloads, all image-size/thinking options, avatar/previous-image byte preservation, validated image decoding, HTTP and HTTP-200 errors, credential redaction, redirects, cancellation, and bounded response reading. Fetch is mocked; no paid request was sent.
- October 7 syntax checks and `git diff --check` passed. Source critique found no remaining implementation blocker; direct-browser CORS and real provider capability acceptance remain the principal open risks.
- October 7 initial checks: one new test incorrectly expected fetched copies to retain built-in route evidence; corrected it to exercise the curated selection after reload. The first full run passed 963/964; its sole failure was the expected LinkAPI help-copy fixture, updated for the new route. The complete rerun passed.
- October 7 `npm audit --omit=dev` could not run (`ENOLOCK`): this dependency-free repository has no lockfile. No dependency was added.
- Retired-feature cleanup: **948 tests passed, 0 failed**; syntax and diff checks passed. Nine fewer tests overall reflect removed API tests and added legacy roundtrip coverage. No new browser or provider verification was performed for this cleanup.
- Host follow-up: installed SillyTavern handler and prompt converter passed 55 offline assertions across 12 image cases after reproducing 15 failures before the fix. Exact preview IDs, three aspect ratios, resolution, and both avatar byte strings are preserved. Fetch was stubbed; no provider request was made.
- Extension suite after host-patch tooling: **957 passed, 0 failed**. Host JavaScript syntax check passed.
- TauriTavern stable `v2.2.0` host: exact-model allowlist correction and regression test implemented; standard release executable built successfully. Frontend/type checks, 890 contract tests (3 skipped), Rust crate-boundary checks, split-crate Rust tests (including 646 application tests), 5 host-resource tests, and development workspace compilation passed. The full modality regression is included. Native launch and installation remain pending.
- TauriTavern Clippy ran but failed on three `result_large_err` findings in unchanged `tt-adapter-sync/src/sync/job_executor.rs` at lines 62, 123, and 182. The overall required gate is therefore **PARTIAL**, not green; no unrelated sync changes were made.
- Final integrated `npm test`: **954 passed, 0 failed**, including the previously missing no-spend helper. The committed Git archive was independently extracted into a clean temporary directory and also passed all 954 tests.
- Initial full run: 952 passed, 2 failed. Both were obsolete assertions for intentionally removed behavior: no Gallery recovery on thrown chat-save errors, and the retired visual-preference handler. Corrected expectations and reran the whole suite.
- Independent Sol source review: no remaining P1 implementation finding after correcting host model scoping and consistent recovery visibility.
- Actual SillyTavern 1.18.0 staging host, isolated temporary profile on loopback port 8017: Add opens/focuses editor; Close hides it; custom credential-free connection saves without switching the active provider; model search filters actual options; no visible blank CIG buttons; retired controls absent.
- Browser Gemini model switch: avatar preference remained checked/enabled and 16:9 remained selected. 390px viewport: panel clientWidth/scrollWidth both 381px. Screenshot inspected.
- Browser tests used no user chats/credentials and sent no provider catalog or generation request. An unrelated global Extension Manager startup notice was dismissed.

## Known limitations
- October 7 Nano Banana 2.1: native browser CORS, live key/model acceptance, actual resolution/aspect ratio, generated-image quality, and reference likeness remain **NOT VERIFIED**. Full feature parity is enabled per the owner's explicit requirement; mocked payload/response tests do not establish provider behavior. No authenticated provider call or installed-host UI smoke test was performed for this addition.
- Installed SillyTavern backend was corrected locally to accept the two Gemini 3 preview image IDs and preserve absent optional image settings. Restart SillyTavern to load the change. Host updates may overwrite it; the repeatable patch and offline verifier are documented in `docs/HOST_GEMINI_FIX.md`. Updating the extension alone does not patch the host.
- Real provider-generated dimensions, image quality, and avatar likeness remain **NOT VERIFIED**. No paid generation was performed.
- Native TauriTavern runtime remains **NOT VERIFIED**; browser acceptance was performed in SillyTavern. Both receive the same extension files, not a claim of identical host behavior.
- TauriTavern's running 2.2.0 executable still has the old model gate. The corrected standard executable and verified original backup are prepared. The user was asked to save/close the app before replacement because its single-instance plugin prevents a reliable isolated smoke launch while the original remains active. No app or profile data was replaced.
- Broad entrypoint refactoring and thumbnail/decode performance optimization are deferred: no measured performance problem or safe migration evidence justifies a broad rewrite in this fix release.

## Decisions
Wand and slash remain the only generation actions. No automatic retries, model aliases, generation timeout, or legacy user-data purge was introduced. See the consolidated review for issue disposition.

Removed UI features should not retain executable handlers, helper APIs, or new defaults without an active caller. Retained legacy scene values and retrigger session records are bounded compatibility data only, so an ordinary save does not unnecessarily destroy user data. Optional cinematic observation/staging still has active UI callers and is not removed by the retired-settings cleanup.

## Next action
Reload/update the extension, select **LinkAPI → Nano Banana 2.1**, and perform a live generation with the existing LinkAPI key to confirm browser CORS and provider acceptance of the enabled controls. Keep generated quality/dimension/reference evidence separate from the deterministic suite.

Historical host follow-up:
After the user saves/closes TauriTavern, smoke-test the staged standard executable with its isolated portable marker, then replace only the installed executable after rechecking its original hash. Do not copy the portable marker into the installed directory. Restart SillyTavern to load its host patch. Actual provider dimensions and avatar likeness remain unverified.
