# Independent correctness review

Reviewed `ec7a6cc..560afbfb63e38d28e0d2fc995c732b1ac24dea05` in the v3 development checkout. All browser probes used the repository's intercepted host fixture, a disposable local browser context and fake image responses. The mock host blocked unexpected network requests. Native Tauri and live provider behavior were outside these checks.

## P2 findings

1. **Run Details opens an unrelated attachment after message replacement.** Start a wand request and replace the target message at its same numeric index with a message that has a CIG attachment before releasing the provider response. The stale result goes to Gallery as intended. Open Details from its detached Saved to gallery row. It displays the replacement message's scene and reports Saved chat attachment. Edit scene is then available against the replacement. Validate the target and retain the run's Gallery record when the original target is gone. The current-message failure case intentionally keeps Details for its displayed attachment, as recorded in M8. [Run Details](https://github.com/owler-tavern/context-image-generation/blob/560afbfb63e38d28e0d2fc995c732b1ac24dea05/index.js#L2770-L2782)
2. **Periodic run refresh drops focus from Cancel in a shared panel.** Complete a slash request, hold the provider response for a second slash request and focus the second's Cancel. The next status refresh moves focus to the document body. Each render appends the already-placed rows in sequence, even though their final order is unchanged. Preserve keyboard focus and the existing row placement across unchanged refreshes. [Row insertion](https://github.com/owler-tavern/context-image-generation/blob/560afbfb63e38d28e0d2fc995c732b1ac24dea05/lib/ui/run-presentation.js#L122-L133)
3. **Edit scene silently ignores an enabled previous-image preference.** In the same chat, use a supported Gemini route, enable Use the previous image and retain a previous Gallery image. The baseline wand payload includes the image reference. Edit scene sends zero reference image parts with the preference still enabled despite promising the selected preferences. Apply the eligible preference or explain its exclusion before submission. Explicit consent for the original source and the context eligibility boundaries still apply. [Capture](https://github.com/owler-tavern/context-image-generation/blob/560afbfb63e38d28e0d2fc995c732b1ac24dea05/index.js#L1646-L1656)
4. **Edit scene removes literal scene text during a second parsing pass.** Submit `A wooden sign painted &lt;EXIT&gt; beside a door.` in Edit scene. The first extraction decodes the literal sign text to `<EXIT>`. The second treats it as markup and removes it. The mock provider and saved record both received `A wooden sign painted beside a door.` Normalize once and use that value for dispatch and the durable record. [Submit](https://github.com/owler-tavern/context-image-generation/blob/560afbfb63e38d28e0d2fc995c732b1ac24dea05/index.js#L2804-L2812), [Capture](https://github.com/owler-tavern/context-image-generation/blob/560afbfb63e38d28e0d2fc995c732b1ac24dea05/index.js#L1646-L1653)

## Passing paths

- Clear invoked with retained bytes was blocked before confirmation. A result retained while confirmation was open also blocked the operation after explicit confirmation. Both blocked paths had zero settings writes and preserved the Gallery. Discarding the retained artifact then confirmed a normal clear through the UI. The persistence fence guard was inspected at `index.js:2689`.
- Two legacy chat attachments with neither a record nor ID rendered one Details row for the selected attachment. Details showed that the scene was unavailable and provided no Edit scene action. The probe saw zero provider dispatches.
- No P1 finding was established. GitHub connector duplicate searches of the repository with both linked accounts returned no issue matches at the time of review. Issue filing is coordinated by the parent task.

## Reproduction scripts

- `run-details-probe.mjs`
- `run-focus-preferences-probe.mjs`
- `edited-scene-cleaning-probe.mjs`
- `gallery-and-legacy-probe.mjs`


## Filed issues

- #25 stale run Details: https://github.com/owler-tavern/context-image-generation/issues/25
- #26 status row focus/reparenting: https://github.com/owler-tavern/context-image-generation/issues/26
- #28 omitted previous-image preference: https://github.com/owler-tavern/context-image-generation/issues/28
- #29 repeated scene normalization: https://github.com/owler-tavern/context-image-generation/issues/29

Shared adapter no-body-echo issue #27 came from the separate provider robustness task, not this review. Portable observation probes are under test/probes; no production fixes are included in the validation PR.
