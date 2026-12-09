# v3 status

## Objective
Straightforward scene image generation: configure once, generate in chat; preserve the full engineering/security audit and deliver all six approved UI concepts.

## Current milestone
Retained M1a/M1b media, response, logging and persistence safeguards after merged [PR #17](https://github.com/owler-tavern/context-image-generation/pull/17). Gallery/avatar/previous-image reads are validated and bounded; previews have private lazy blob ownership; scene retries are bounded and namespace-aware; saved catalogs refuse growth beyond their cap; debug output is opt-in. Verification passed: 1,164 Node tests and 62 Chromium browser cases; independent scoped reviews found no remaining P1/P2. Publication is tracked in the v3 pull requests. M0.5 now has its first fully converted source-consuming file. M2 and the six approved UI concepts remain ahead; no release or installed-extension change.

## Completed
- Merged PR #17 after rechecking its exact head and all four green CI checks.
- Retained Gallery/avatar/previous-image reads validate known same-origin host paths before I/O, refuse redirects and active content, stream at most 32 MiB and canonicalize supported raster MIME from bytes. Gallery/viewer images use validated object URLs with lazy loading, 64 MiB payload accounting, 12 retained slots, at most two reads and explicit abort/revoke cleanup. These bounds do not claim a cap on total browser heap or decoded pixels.
- Retained scene persistence retries allow at most five automatic attempts with 1.5/3/6/12/24-second backoff. Chat switches cancel old work; an explicit Troubleshooting action restarts eligible work. Bookkeeping is capped at 128 keys; only explicit manual retry may reclaim inactive history at capacity. Pending records are never discarded on exhaustion.
- Scene pending records use captured character/group identity, compare complete expected records before replacement/removal, and preserve newer state. Trusted baseline state permits valid retry after rollback; ambiguous historical records stay preserved/inert. New image delivery retires older pending scene work only when the same artifact receipt confirms its replacement scene state. Same-chat writes serialize through actual settlement without blocking other chats.
- Retained host generation responses now use 48 MiB success / 64 KiB error reads, strict UTF-8/JSON and pre-truncation credential redaction. Host compatibility source reads are bounded to 4 MiB. No automatic generation deadline or paid retry was introduced.
- Saved model mutations refuse growth above 1,000 per provider/connection without evicting records or changing the selected model. Oversized existing collections remain readable and can shrink. Refused refreshes do not publish success/evidence.
- Extension diagnostic logs are off by default. Opt-in logs contain fixed event names, allowlisted categories and numeric HTTP status only; raw errors, prompts, image bytes, paths and credential fields are omitted. Browser/host-owned console output is outside this logger.
- Local HTTP warnings aggregate catalog and all configured generation method origins. Intentional loopback routes remain supported. Host verification tooling requires explicit trusted-source acknowledgment; backups use unique directories directly under the system temporary directory, tested with fixture rollback. No actual host was patched/executed.
- Fully replaced the avatar source contract with real-entry character/persona payload, global-off, unsupported-reference and legacy-event browser coverage. One of the original 29 source-consuming files is complete; 28 still have remaining seams. Two further startup/Gallery source assertions have browser replacements. The M0.5 gate remains open.
- Merged PR #16 after rechecking its exact head and all four green CI checks. Its browser teardown race was fixed by waiting for terminal generation state; all eight new cases passed three repetitions.
- Capture the selected provider/custom credential from original settings into a WeakMap keyed by the captured settings object. General snapshots omit provider_keys, linkapi_key and custom_connection_keys before cloning, fail closed on uncloneable settings, and have no enumerable active credential/proxy URL. Private state is released when provider dispatch actually settles.
- Provider errors scrub active credentials/proxy URLs before truncation, including raw, JSON-escaped and percent-encoded forms and common query credentials. Fresh errors omit upstream cause/response/stack; only HTTP status integers and recognized provider codes survive. Repeated normalization retains host error attribution.
- All extension notification calls use one per-call text-escaping wrapper. Verified against pinned development-only Toastr 2.1.4: hostile message/title text stays literal, while host notifications and global options remain unchanged. Installed-host Toastr version remains unverified.
- Saved built-in key inputs remain blank with placeholders; blank Save preserves the key and explicit Remove saved API key clears both LinkAPI stores across reload. Added settings-backup disclosure and keyboard/touch-friendly clear control. Custom Images and Gemini, plus LinkAPI, retain selected-key authentication in intercepted real-entry browser flows.
- Merged PR #15 after rechecking its exact head, independent review, and all four green Node/browser CI checks. Paid-image recovery contracts 8–9 are on codex/v3; the session-only and admission limits remain documented in docs/v3/paid-image-recovery.md.
- Replaced overlapping HTML/summary parsing with forward scanning, precomputed boundaries, and amortized omission-stack removal. Inputs over the per-source cap fail before cleanup or paid dispatch with a fixed actionable error; stored chat text is unchanged.
- Provider/adapter/catalog/transport/native-parser reads require own entries. Provider metadata drops dangerous keys; model-record, selected-connection, credential and discovery-state accessors guard own containers/entries. Forbidden persisted map keys are not written; inherited settings cannot become a custom route.
- Added private pending-image ownership before paid dispatch, canonical MIME/file checkpoints, stable artifact IDs, exact captured-chat/Gallery readback receipts, and save retries without provider calls. Download retains recovery ownership.
- Delivery waits 15 seconds before becoming save-indeterminate and releasing its generation slot. The unresolved write retains its chat fence and bytes until actual settlement; stale/late work cannot attach after a chat lifecycle change.
- Recovery controls are independent of optional Gallery settings, keyboard accessible and checked at 320/768/1024/1440 pixels. Unsaved bytes are session-only, with reload/leave warnings and teardown cleanup.
- Store admission is four entries / 96 MiB including conservative UTF-16 base64 and metadata accounting. A maximum 32 MiB decoded result needs about 85.4 MiB reserved, so only one worst-case request fits at once; after a small result shrinks, another may fit. Capacity exhaustion refuses before spending and never evicts a visible image.
- Own Gallery mutations and confirmation writes are serialized through actual settlement. Destructive Gallery actions are blocked while recovery images are retained. This does not serialize unrelated host/extensions or other browser clients.
- Implemented byte-first raster detection for missing/generic/mislabelled supported types, while retaining rejection of active/unsupported labels and unknown bytes. Carried canonical MIME through retained Gemini/OpenAI adapters, host upload extension and Gallery metadata.
- Direct Custom OpenAI-compatible generation now uses 48 MiB success JSON / 64 KiB error reads with strict UTF-8/JSON and fixed safe errors; no generation timeout or paid retry was added.
- Merged PR #13 after rechecking its exact head, independent review and four green checks.
- Recorded Sarath's December 9 decision: keep v3 separate, eventually deprecate v2.5, and merge v3 to main at M8 as a direct 1.7.1-to-3.0.0 upgrade. M3 requires both 1.7.1 and 2.5.0 migration fixtures. Earlier security releases, if needed, come from codex/v2.5 as 2.5.x; do not harden M2-retired paths in v3.
- Added an asset relocation plan with exact sizes and SHA-256 for all six PNGs. External asset publication, current-tree removal and measured clone/history cleanup remain unexecuted gates.
- Merged PR #12 after rechecking its exact head, independent review and four green checks.
- Added returned-image URL validation before I/O and at each visible redirect: HTTPS, no userinfo/ambiguous input, normalized private/local literal/name blocks. Browser requests omit cookies and referrer. Hidden or already-followed redirects fail closed.
- Removed the ancillary image downloader's automatic deadline. Reused bounded owned response storage and shared canonical raster validation; cancellation handles stalled reads and discards late responses. Artifact-specific byte caps and active cancellation cannot be enlarged/overridden by download options.
- Bounded catalog responses (2 MiB), built-in error responses (64 KiB), incoming catalog count (5,000), and discovery time (15 seconds, including async parsers). Credentialed discovery rejects redirects. Invalid or partial results preserve saved models; Custom API model IDs share the existing persistence validation boundary.
- Added browser assertions proving same-origin cookies and private-page referrer are omitted and an opaque redirect does not request its private destination. Updated the no-spend fixture to a real streamed Response without weakening its assertions.
- Merged PR #11 after rechecking its exact head and all four green checks.
- Expanded Chromium coverage from one to 15 behavior cases: registered wand/slash and aliases; rendered-message injection; settings save/reload and canonical legacy-avatar migration; cancellation; provider failure; stale message/chat Gallery recovery; selected passage across a menu; setup readiness/ARIA/focus; inert old auto-generation preferences.
- Fixed the observed Cancel-as-network-error bug. Coordinator-owned cancellation carries an explicit typed result through normalization, shows an informational notice and does not create a Setup issue. Unrequested pre-commit aborts and post-commit save failures remain failures. Added a non-cooperating provider regression proving late results cannot deliver after cancellation and waiting for the coordinator's operation slot to drain.
- Replaced four source-text tests only after browser equivalents passed. Kept remaining security/retirement guards; inventoried all 29 original source-consuming files, including the Gallery test that evaluates production code rather than merely matching text.
- Initial M0.5 slice: Playwright Chromium loads the real extension/settings in an isolated stub host, changes a saved preference, checks the empty-message guard and completes one simulated wand request through upload, attachment, chat save and metadata readback. Unexpected requests fail the test. Added a separate browser CI job and locked development dependencies; no runtime dependencies.
- Initial M1a slice: extracted the shared bounded/cancellable response reader so retained LinkAPI no longer imports the retiring native adapters. The reader owns bounded storage; native LinkAPI JSON/error reads are bounded and malformed JSON is rejected without body disclosure. Native request shape is preserved.
- Artifact decoder now permits only supported raster signatures/MIMEs (PNG, JPEG, GIF, WebP, AVIF), canonicalizes `image/jpg` to `image/jpeg`, and rejects active/unknown declared types even when bytes resemble a raster file.
- Synced the implementation checkout to merged PR #10 (`3f75660`), including pre-dispatch recovery capacity and Gallery-only clear contracts. Paid-image admission/recovery is now implemented below; the Gallery-only legacy clear replacement remains M2 work.
- Reproduced the starting suite: **989 passed, 0 failed** on December 8, 2026.
- Captured an allowlisted installed-settings baseline without credentials: LinkAPI, model `gemini-nano-banana-2.1-c`, transport `sillyTavernGeminiProxy`, `use_avatars: true`, `use_previous_image: false`. This records configuration, not a new live-generation verification; host version remains to be captured.
- Created `codex/v3` from `codex/v2.5` at `02ac2e7a1e27b1b68dbc44bb5df60694e70bc283`, preserving the selected-passage/menu-click fix.
- Fixed inherited evidence expiry in [a24f157](https://github.com/owler-tavern/context-image-generation/commit/a24f157f0b57e17ea7c64d057ee71055953a6281). Static built-in/official-docs contracts and configured declarations no longer expire; sanitized probes retain a 90-day TTL and reject future timestamps. Existing shape/revision/confirmation protections remain.
- Added eight lifetime regressions; updated the stale observation fixture to sanitized-probe evidence.
- Prepared the complete v3 implementation plan, all 20 audit-ID dispositions, the accepted target ADR and six approved PNG concepts. The six UI features remain planned.

## Verification
- Artifact review follow-up: **1,056 Node tests passed**, **21 Chromium cases passed** locally. Independent final Sol review: no remaining P1/P2; 69 focused tests passed and four MIME-delivery browser cases passed independently.
- Cases include JPEG labelled PNG, WebP without MIME, generic MIME, unsupported/active bytes, both MIME aliases and conflicting declarations, correct chat/Gallery file extensions, response overflow, malformed UTF-8/JSON, error-body privacy and empty-result classification.
- Six PNG asset sizes/SHA-256 were independently checked. The asset move remains a plan, not an upload/removal or a clone-size reduction. Browser delivery tests inspect upload arguments/metadata/paths; live host/provider and pixel rendering remain unverified.
- Download/discovery slice: **1,040 Node tests passed**, **17 Chromium browser tests passed** locally. Independent Sol review: no remaining blocking P1/P2 after correcting credentialed discovery redirects and custom-ID preservation; its 75 focused tests and both new browser checks passed.
- The first full run exposed one JSON-only test fixture without a bounded response stream. Replaced it with `Response.json` and kept the no-spend assertions; the complete suite then passed.
- Browser-coverage slice: **1,016 Node tests passed**, **15 Chromium browser tests passed** locally. The count reflects five added cancellation tests and four source tests replaced by browser coverage; no obsolete-feature tests were dropped.
- Independent Sol review: no remaining P1/P2. Its 32 focused Node tests and 15 Chromium cases passed, including cancellation after commit, unrequested download aborts, persisted settings/Gallery, late response suppression and preservation of Setup error/status behavior. Live host/provider integration remains unverified.
- Initial foundation full Node suite: **1,015 passed, 0 failed** (26 additional regressions over the 989-test starting baseline).
- `npm run test:browser`: **1 passed** in Chromium on Windows; real entry/settings modules, simulated provider/host storage. Linux Chromium and Node jobs also passed in both [PR CI](https://github.com/owler-tavern/context-image-generation/actions/runs/48229759963) and [branch CI](https://github.com/owler-tavern/context-image-generation/actions/runs/48229746587) for implementation commit `a1d19d7`.
- `npm audit --audit-level=high`: **0 vulnerabilities** in the locked development dependencies.
- Independent Sol review found stream-buffer retention and provider-error privacy/category issues; implementation was revised with small/aliased/empty-chunk, escaped-key and 200/403 policy-through-dispatch regressions. Browser preference assertion compares saves against the post-startup baseline. Final independent review found no remaining P1/P2 in this slice; 42 focused tests and the browser flow passed independently. Private error classification is capped at 4 KiB before normalization.
- Baseline [CI](https://github.com/owler-tavern/context-image-generation/actions/runs/48129647742): 942 pass / 39 fail / 981 total.
- Hotfix focused tests: 18/18 pass. Full local suite: **989 passed, 0 failed**.
- Hotfix [GitHub CI](https://github.com/owler-tavern/context-image-generation/actions/runs/48131637457) succeeded for `a24f157f0b57e17ea7c64d057ee71055953a6281`.
- Independent hotfix source review: no blockers; correctness, security invariants, boundary cases and regressions passed review.
- Independent plan/ADR review: all five ENG and fifteen SEC findings and all six UX concepts covered; no blockers. Clarified replay/preview cache limits and legacy correction fallback before publication.
- Planning package links, asset paths, audit-ID coverage and docs-only diff are checked before publication. No runtime or workflow change is part of the subsequent planning commit.

## Failures / open issues
- M0.5 remains partial: five individual source tests and two further assertions now have behavior replacements; avatar-toggle.contract.test.mjs is the first fully converted file. The remaining 28 original files still contain open seams. The browser fixture proves simulated host behavior, not real host persistence or provider quality. No M2-retired path is silently dropped.
- M1a retained response/catalog bounds and multi-method local HTTP warnings are implemented. DNS-aware host/network enforcement and remaining host-boundary acceptance are still open; browser destination checks cannot prove DNS resolution or host-side proxy policy. The unused legacy OpenAI helper and M2-retired readers are assigned to removal rather than duplicate hardening.
- M0 release order is decided. The planning-image clone footprint remains open under the asset relocation plan; no asset upload/removal, main merge/tag or history rewrite has occurred.
- The original failed workflow is historical; its inherited failures are fixed on v3. Git CLI push was rejected because its credentials belong to a different account; publication used the connected GitHub account with repository write permission.
- Audit rows remain open until independently fixed or removed with regression evidence. The verified paid-image recovery and scene-parser slices do not close all of M1b. SEC-LOW-2 remains partial until M2 makes historical appearance/chat-canon paths inert and secures any retained read-only ownership lookup. No claim of full security closure.
- Installed LinkAPI model/transport/avatar preferences are captured above. Host version, live generation, provider dimensions/likeness and correction quality remain unverified by the agent. The user's working LinkAPI flow remains the regression baseline.
- Installed extension/host binaries and original local audit file are unchanged. Release manifest still says 2.5.0; v3.0.0 is the target, not a shipped release.

## Decisions
- Additional M3 requirement: automatically discover/cache new model catalog entries without auto-selection, automatic generation or paid probes. Google/OpenRouter static catalogs still need replacement; the 24-hour freshness interval is a proposed default in the discovery policy.
- Sarath, 2026-12-09: main upgrades directly from 1.7.1 to 3.0.0 at M8; v2.5 remains separate until eventual deprecation.
- Sarath, 2026-12-09: detect allowlisted raster MIME from bytes for missing/generic/mislabelled supported raster types; reject active/unsupported content.
- Sarath, 2026-12-09: Custom API generation response limits are 48 MiB success JSON / 64 KiB error, with strict decoding and no raw-body error disclosure.
- Detailed setup belongs in Settings/Preferences; normal scene generation remains one click.
- Keep five providers + Custom API, global character/persona avatars, optional previous image and Preview + Gallery; remove adjacent story/appearance/cinematic tools while preserving inert data.
- All six UI concepts are in v3 scope, including explicit Retry/correction through the shared kernel per ADR-003.
- No automatic generation deadline, automatic paid retries, tag-driven spending, destructive legacy purge or new remote analytics.

## Next action
Land the reviewed media/persistence safeguards, then finish the native instruction boundary and host-policy acceptance, remaining M0.5 production bridges, and M0 release/asset gates before M2 scope reduction. Retired appearance/visible-canon schedulers and unsafe historical map paths close through M2 removal/read-only reduction, not through this slice. M3 automatic model discovery includes Google, OpenAI, OpenRouter, LinkAPI and Custom API. All six approved UI concepts remain in scope; this recovery slice supplies their required persistence foundation.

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
