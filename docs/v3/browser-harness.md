# Browser harness (initial slice)

Run `npm ci`, `npx playwright install chromium`, then `npm run test:browser` (on Linux CI, `npx playwright install --with-deps chromium`). The existing `npm test` remains separate.

The Playwright test runs real extension modules and settings HTML in Chromium with jQuery and intercepted host modules. The fake host records settings saves, slash registrations, events, uploads, chat saves, media and notifications. All browser requests are intercepted: only the fixture, jQuery, and extension files are fulfilled; unexpected requests are aborted and fail the test. No credentials or provider calls are used.

The first smoke case checks startup, settings persistence, wand injection, the empty-message guard, and a simulated provider response through image upload, message attachment, chat save, and fake metadata readback. It does not validate actual host persistence, cancellation, or the other M0.5 behavior cases. No existing source-text contract tests have been retired. M0.5 remains incomplete until its full plan and replacement/obsolete inventory are addressed.
