# ADR-003: v3 explicit generation actions and host-avatar scope

## Status

Accepted target for v3. All four explicit actions are implemented through M6. This decision records the user's approval of all six UI concepts. It supersedes ADR-002's restriction to exactly wand/slash actions and its allowance for saved appearance/cinematic/Story Memory contributions for v3. ADR-002 remains the historical v2.5 contract; its shared-kernel, explicit user intent, scene authority and safe delivery principles remain.

## Date

2026-12-08.

## Context

The user wants straightforward image generation, with infrequent setup in Settings/Preferences, and approved saved setup, predictable scene/references, inline status/recovery, image viewing, lightweight correction, and details on demand. Retry and correction need an explicit architecture boundary so they do not bypass the kernel or revive retired iteration/appearance systems.

## Decision

1. Permit four explicit action adapters: wand, slash, Retry of a failed generation, and correction of an existing artifact. Every action reaches the same normalization, capture, planning, coordination, provider dispatch, error handling and delivery controls.
2. Retry/correction are user actions only. No generated tags, automatic/swipe generation, automatic paid retries, image-view/settings actions or lifecycle observers may spend credits.
3. Settings remains configuration-only. Correction dialog submit is a generation action associated with an existing artifact; closing, editing fields, or toggling a reference is not.
4. Global avatar references use captured host character/group and active user-persona avatars when enabled/supported/available. Remove per-character preference/pinning/cast heuristics and saved-appearance contributions. Optional previous-image references remain independent.
5. A correction may explicitly opt into its source image for that one request even when global previous-image references are off. Enforce route capability and a shared reference cap; never carry the one-shot consent into later requests.
6. The original artifact is preserved. Revalidate the captured target/fingerprint before attachment; on mismatch recover to Gallery rather than using the currently visible chat/message.
7. Capture replay scene/options and reference descriptors in a bounded private session context without persisted credentials or raw provider responses. Changed settings/route/references require visible review; missing old replay context cannot masquerade as exact replay.
8. Cancellation uses the coordinator's existing safe boundary. Once artifact delivery commit starts, preserve/save the result and disable request cancellation. No automatic generation deadline is introduced.
9. Appearance Memory, Cinematic Suggestions, Story Memory and their runtime effects are retired. Preserve legacy files/metadata as inert rollback data. ADR-001's distinction between disposable Gallery history and durable historical assets continues to govern deletion safety.
10. Details are optional, truthful and read-only; safe local scene text is separate from redacted allowlist-only diagnostics.

## Alternatives considered

- Keep only wand/slash: would omit the approved inline recovery/correction interactions.
- Separate generation pipeline for image buttons: duplicates readiness, spending and attachment logic and creates inconsistent safety.
- Reuse old iteration or appearance machinery: reintroduces retired state and lifecycle coupling.
- Require prompt review before every wand: adds a routine interaction the user did not request.
- Generate automatically from AI-authored image tags: changes when generation spends credits and is outside the approved scope.

## Consequences and verification

Extend request normalization, production adapters and architectural tests deliberately; do not weaken entrypoint assertions globally. Assert that only the four explicit actions can dispatch, all share coordinator/readiness/target controls, and Settings/viewer/details never generate. Test per-run Cancel, duplicate clicks, changed chat/target, failed persistence without regeneration, reference limits/off flags, and one-shot correction consent. Full UI and release criteria are in [the v3 plan](../V3_IMPLEMENTATION_PLAN.md).

M4 implements the Retry adapter and session replay controls; the fourth adapter, correction, remains a future M6 target.

M6 implements correction via the common kernel and existing message/Gallery delivery. Origin authority is an opaque private token from the selected artifact, never rendered markup. Source consent is one-shot, source-first, and independent of previous-image preferences. Unknown or foreign Gallery context does not inherit the active chat’s avatars/descriptions, including on subsequent corrections. Exact Retry is not advertised for a correction; another correction requires reopening Adjust.
