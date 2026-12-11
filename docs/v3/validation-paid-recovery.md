# Paid-path and recovery validation

Baseline v3 `560afbfb63e38d28e0d2fc995c732b1ac24dea05`; all requests intercepted by the real-entrypoint mocked browser harness. No paid calls or installed-profile reads/edits.

`npx playwright test test/browser/v3-paid-path-safety.behavior.spec.js test/browser/v3-persistence-recovery.behavior.spec.js` passes 16 cases (11 paid-safety + 5 recovery). The existing Gallery-history suite adds confirmed clear, unconfirmed clear + restore for direct/object-wrapped settings, and legacy ownership preservation.

Verified: wand, Edit scene, Adjust and Retry require explicit generation actions; input/host re-render events do not dispatch. Synchronous double-clicks dispatch once. Reopening the same source with an identical scene while its request is in flight coalesces to one dispatch. Busy Enter plus synthetic form resubmission do not bypass admission. Closing Details, switching chat, or reload during held Custom route confirmation sends zero requests. Reload after explicit dispatch does not automatically replay the request. Failed Edit scene offers no Retry and points back to Details. The displayed redacted placeholder is sent literally in the prompt; the fictional credential is only present in its legitimate transport credential field.

Upload failure retains Download/Save again. A real Chromium beforeunload dialog appears on reload; dismissing preserves the same retained artifact, its download, and a successful Save again without another generation. The dismissed navigation promise has a bounded 2s timeout (browser navigation does not necessarily reject immediately after dismissal).

Host chat saving was held beyond 15s with fake time and then settled. Late success reconciles the captured chat and releases bytes. Late failure with working Gallery recovers the existing uploaded file; if Gallery also fails, retained bytes remain downloadable/retryable and later Save again restores exactly one Gallery entry. Every recovery path preserves a single provider dispatch. Gallery clear rechecks a retained result that arrives after confirmation opened; it performs no destructive settings write and preserves prior history.

Evidence: `v3-validation/paid-and-recovery-final/` in the task artifact directory. Earlier fixture expectation failures distinguished Gallery delivery from chat completion and Gallery recovery from retained-byte failure; they were corrected without production edits. The tests do not promise provider billing cancellation or cross-reload recovery before a result exists. Session-only retained bytes require accepting the warning only after saving/downloading.

CI exposed a test teardown race after the in-memory Gallery changed but before its settings read completed. The tests now await the visible terminal Saved to gallery state, without ignoring route errors. The 11 paid-path cases passed three repetitions with three workers: **33/33 in 22.5s** (`paid-repeat-final.log`). No production change was needed.
