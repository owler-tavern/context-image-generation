# M6 lightweight correction

Adjust is an explicit generation action from a selected trusted viewer artifact. The original remains intact. `createCorrectionEntryAdapter` normalizes the request and delegates to the existing kernel, coordinator, paid-result reservation, provider dispatcher and message/Preview-Gallery delivery; there is no separate iteration pipeline.

## Authority and capture

Host composition builds an opaque token in a private WeakMap for each selected chat/Gallery item. It captures source, durable artifact ID when present, known scene, original message fingerprint/delivery and chat context. Rendered markup supplies no authority; arbitrary Preview DOM sources are view-only. Trusted slash Preview retains its generated record privately even though its displayed data URL differs from the persisted host path.

At submit, current setup is captured and a configured Custom route may require its usual first-use confirmation. Closing while confirmation is pending aborts admission. Route/context changes during that wait refuse dispatch. Current credentials are resolved immediately before dispatch; asynchronous reference preparation cannot change the frozen route. Once admitted, dialogs close and the existing per-run status/Cancel/recovery controls take over.

Duplicate suppression includes source artifact, requested change/consent, destination and captured target. Distinct chat/Gallery delivery intents cannot coalesce. Target changes before attachment recover the new result to Gallery, preserving the original and avoiding unrelated chats/messages.

## Scene and references

The cleaned preserved scene and requested change have separate labels, with explicit precedence for the requested change. Empty/metadata-only changes are rejected; requested changes are capped at 10,240 characters and combined effective scene at 102,400. No nearby current chat text is recaptured. Correction records retain that bounded combined scene; ordinary records keep their existing 12,000-character cap.

The source-image checkbox starts off. It is enabled only when the exact adapter consumes compatible references. Its one-shot source occupies the first slot before enabled avatars under the shared cap; global previous-image references are omitted for correction. Disabling global avatars does not remove a consented source. Missing source files fail before provider dispatch. Same-context correction preserves configured descriptions. Unknown/foreign Gallery context omits ambient avatars/descriptions; trust is not inferred from a bare chat filename or upgraded by the correction result.

Legacy artifacts without a preserved scene require compatible source consent. A known validated original message can offer explicit Generate from current message; otherwise the user must open that message and use its wand. No original prompt is invented. Failed corrections do not claim exact replay or expiry: reopen the original image and Adjust again for another potentially charged request. Persistence failures recover the existing paid artifact without regeneration.

## Verification and limits

Focused Node contracts cover correction prompt bounds, original/context preservation, explicit adapter/kernel delivery and durable origin identity. Browser coverage includes dialog validation/cancel/double-submit, source ordering and no consent leakage, supported/text-only routes, current credentials, missing source, edited/switched targets, trusted slash Preview, legacy fallback, paid-save recovery, pending Custom confirmation cancellation, repeated foreign-origin isolation, distinct delivery intents, keyboard/nested modality and four responsive widths. Final full-suite/CI results are recorded in STATUS.md and the milestone PR.

All providers and host persistence are intercepted fixtures. No paid call, live correction-quality/likeness test, installed-runtime rollout or manifest bump occurred. Actual requested-change adherence remains a separate M8 live quality gate.
