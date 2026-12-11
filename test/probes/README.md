# Opt-in v3 defect probes

These probes support issues #25–#30. Run from the repository root after npm ci and Playwright Chromium installation. All provider requests are mocked by host-fixture; no installed profile is read or written.

- `node test/probes/v3-run-details-probe.mjs`: prints observed inline/invalid-target Details scenes. The inline failed-row behavior follows the product decision; the stale replacement case is issue #25.
- `node test/probes/v3-run-focus-preferences-probe.mjs`: prints focus movement and previous-image reference comparison (#26/#28).
- `node test/probes/v3-edited-scene-cleaning-probe.mjs`: prints submitted/recorded literal sign text (#29).
- `node test/probes/v3-gallery-and-legacy-probe.mjs`: passing Gallery pre/post-confirm guards and recordless legacy fallback.
- `node --test test/probes/v3-provider-host-echo.probe.mjs`: eight deliberately failing no-body-echo assertions (#27).

The observation scripts print current behavior; their successful process exit is not acceptance of the known defects. The explicit no-echo and documented focus/axe strict acceptance probes fail on the baseline. They are deliberately separate from passing regression coverage; no production code is changed or rule suppressed to hide them. Complete evidence and the strict focus configuration remain in the validation artifact directory; axe strict mode is documented in validation-accessibility.md.

- `node --test test/probes/v3-truncated-raster.probe.mjs`: four deliberately failing invalid-raster rejection assertions (#30).
