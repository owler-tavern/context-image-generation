# Long-chat runtime validation

Validated baseline `560afbfb63e38d28e0d2fc995c732b1ac24dea05` on 2026-12-10. The diagnostic suite passed **2/2** cases in 22.1 seconds. A separate, intentionally failing focus probe reproduced issue LC-01. No production code, installed profile, host fixture, or provider integration was changed.

## Method and environment

`test/browser/v3-long-chat-performance.behavior.spec.js` loads the real `index.js` through the existing isolated host fixture. A test route replaces only the function declaration name and appends a timing wrapper. Production rendering, subscriptions, and the native one-second timer execute normally. No fake clock is used. `performance.now()` measures synchronous `renderGenerationRuns` work, including DOM writes but excluding subsequent layout/paint and observer callback processing.

Each case mounts 500 or 1,000 `.mes` nodes with `.mes_block`, `.mes_text`, and host controls. Fifty messages contain synthetic persisted CIG-owned media with schema-1 generation records. Message 0 starts one held, mocked provider request. There are 51 status rows: 50 persisted Details rows and one generating row. The test observes eight native ticks, emits 20 `character_rendered` events, then appends another extension's button after the active row and emits one more render event. Timing samples and every observed mutation are preserved in JSON. No image URL is fetched for the seeded records; this measures message/status rendering, not image decoding or loading.

Environment: Windows `10.0.26300`, Intel Core i5-9300H at 2.40 GHz, eight logical CPUs, Node `v24.14.0`, Playwright Chromium `159.0.8154.6`, headless, viewport 1280 x 720, one worker. The fixture has extension CSS and minimal host structure, not the installed application's full layout or other extensions. Measurements are single local runs with small sample counts, not production benchmarks. Other validation work may run on this machine concurrently. No latency budget was supplied, so elapsed times are diagnostic and have no pass/fail threshold.

## Measurements

Nearest-rank p95; median is the middle sorted observation (upper middle for even sample counts). Numbers rounded to two decimals; raw JSON retains full precision.

| Messages | Native tick samples | Native median / p95 (ms) | Host event samples | Host-event median / p95 (ms) |
| --- | --- | --- | --- | --- |
| 500 | 8 | 1.80 / 5.20 | 20 | 0.70 / 2.10 |
| 1,000 | 8 | 3.70 / 6.10 | 20 | 0.90 / 1.50 |

Every native tick produced **459 attribute mutation records** (51 `data-state`, 408 `hidden`) and **one child-list record** for elapsed text. Across eight ticks this is 3,672 attribute records and eight child-list records per case. No status row was inserted or removed during native ticks. The focused active Cancel control retained focus, row identity stayed stable, and its top remained 582px throughout those ticks.

The 20 host events produced 9,180 attribute records and two child-list records in each case; one record reflects injecting message 1's missing wand control. Each event caused one timed render in this fixture. The event samples are a rapid burst and should not be compared as equivalent to spaced timer ticks. `renderGenerationRuns` scans every `.mes[mesid]` on each invocation; timing and DOM churn are separate observations. The mutation counts show repeated writes even when persisted row content is unchanged. They do not establish a visible flicker or an unacceptable frame-time budget.

## LC-01: sibling append moves a focused status row and loses focus

**Confirmed functional issue, proposed priority P2.** With a generating row inside `.mes_block`, focus its Cancel button; append a second extension's button after `.cig-run`; emit `character_rendered` for the message. Both chat sizes reproduced:

- Child order changes from `mes_text, extraMesButtons, cig-run, other-extension` to `mes_text, extraMesButtons, other-extension, cig-run`.
- The existing status row moves from top 582px to 603px. Its identity remains the same, and the other extension's button remains connected.
- MutationObserver records one row removal and one row insertion. The coexistence phase has three child-list records total, including the other extension's append, plus 459 attribute records.
- Cancel loses focus and emits one blur event. Focus remains lost in all six sampled animation frames after the render.
- The row stays connected and has nonzero height in all six sampled frames. No blank frame was observed. Synchronous remove/reinsert cannot by itself prove painted flicker, and this probe does not claim such flicker.

The relevant behavior is `lib/ui/run-presentation.js`: `render()` appends the row when `container.lastElementChild !== entry.row`, even when its parent is already correct. That `appendChild` reorders the existing focused subtree. A future fix should preserve keyboard focus and define cooperative placement when other extensions append siblings. Production code was deliberately left unchanged for this validation task.

The normal diagnostic suite records this issue without asserting that broken focus is correct. Set `CIG_ASSERT_ROW_FOCUS=1` to enable the expected functional assertion: the separate reproduction failed with `Expected true; Received false` for focus survival. The source snapshot and failure context are retained under `scratch/v3-validation/performance/focus-repro/`.

## Safety verification and limits

The passing suite asserts 50 persisted Details rows, 51 total run rows while generating, stable native-tick focus/identity/position, preserved competing extension node, exactly one mocked provider request per case, no unexpected network requests or browser errors, and cancellation without a second provider request. It does not validate installed Tauri behavior, paid providers, image decode costs, full host rendering, long-session memory growth, or visual quality in a native host.

Run the diagnostic suite from the repository root:

```powershell
npx playwright test test/browser/v3-long-chat-performance.behavior.spec.js --workers=1 --output=scratch/v3-validation/performance/playwright
```

Run the expected failure independently (one 500-message case):

```powershell
$env:CIG_ASSERT_ROW_FOCUS='1'
$env:CIG_PERFORMANCE_DIR='scratch/v3-validation/performance/focus-repro'
npx playwright test test/browser/v3-long-chat-performance.behavior.spec.js --workers=1 --grep 'long chat 500' --output=scratch/v3-validation/performance/focus-repro/playwright
```

Evidence: `scratch/v3-validation/performance/long-chat-500.json`, `long-chat-1000.json`, and `focus-repro/long-chat-500.json`; Playwright attachments and focus error context are in the corresponding `playwright` directories. Copies are delivered under the validation artifact root's `performance` directory. `git diff --check` passed for the assigned files. The focus issue remains open; no remote issue was published.
