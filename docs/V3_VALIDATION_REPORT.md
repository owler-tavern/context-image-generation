# v3 validation results — 2026-12-10

Baseline: `560afbfb63e38d28e0d2fc995c732b1ac24dea05`; independent review range `ec7a6cc..560afbf`. Test branch `test/v3-validation` targets a PR into `v3`; it is temporary and should be deleted after merge. Main and the installed profile are unchanged. No paid provider calls were made. GitHub Issues was enabled solely to file the requested findings.

The full local regression/diagnostic suites passed **747 Node tests and 238 browser cases**. This is not a claim that all acceptance checks passed: six production findings, deliberately failing probes, missing authentic export input and axe manual-review results are recorded below. No production fix is included.

| Task | Result | Evidence |
| --- | --- | --- |
| 1 Paid-path safety | VERIFIED in mocked browser | 11 cases, also repeated 33/33 with three workers: explicit actions, double click, busy Enter/form submit, same-image in-flight coalescing, rerender, close/chat switch/reload, failure guidance and literal redaction placeholders |
| 2 Fresh correctness review | COMPLETED; four P2 findings | Independent isolated model/session reviewed exact range; issues #25/#26/#28/#29; no fix in this PR |
| 3 Long-chat performance | MEASURED; focus/coexistence defect | 500/1000 messages, 50 stored-image records; median 1.80 / 3.70 ms; p95 5.20 / 6.10 ms; 459 attribute mutations/tick; external sibling reparenting loses focus (#26) |
| 4 Persistence/recovery | VERIFIED in mocked browser | 5 new cases plus existing clear/restore coverage; actual beforeunload dialog; 15 s uncertainty followed by late success, Gallery recovery, or retained bytes when Gallery also fails |
| 5 Upgrade/rollback | PARTIAL: real exports pending | Actual v3 loader + pinned actual 2.5.0 and main 1.7.1 loaders; 16 cases including idempotence pass with synthetic shapes. Real scrubbed exports were requested but not supplied |
| 6 Provider robustness | EXERCISED; two confirmed gaps |59 passing cases across 9 adapter routes; 8 no-body-echo assertions fail (#27); 4 truncated-raster rejection assertions fail (#30). Slow-drip tests establish caller-abort/byte bounds, not an autonomous reader deadline |
| 7 Release dry run | VERIFIED in scratch clone | Installer-shaped depth-one v3 clone: .git 1,830,399 bytes, no historical PNG objects. Separate full-clone local tag, ours merge and copy-main FF preserve identical v3 tree; ZIP: 129 files, 1,525,511 bytes; 78 JS + 6 CSS runtime closure and exact blob equality |
| 8 Accessibility/layout | SCANNED; manual acceptance remains open |48 axe scans, light/dark at 320 / 390 / 1280 px; 0 violations and 28 incomplete results. Diagnostic/layout/keyboard scenarios pass; strict acceptance probe fails until incomplete results are resolved |

## Filed findings (no production fixes here)

- [#25 Stale run Details opens an unrelated replacement image](https://github.com/owler-tavern/context-image-generation/issues/25).
- [#26 Status refresh reparents rows and drops keyboard focus](https://github.com/owler-tavern/context-image-generation/issues/26).
- [#27 Host adapter errors echo provider-controlled body text](https://github.com/owler-tavern/context-image-generation/issues/27). This is an adapter propagation gap, not proof of a credential leak in the current UI.
- [#28 Edit scene silently omits enabled previous-image preference](https://github.com/owler-tavern/context-image-generation/issues/28).
- [#29 Edit scene normalizes twice and removes literal sign text](https://github.com/owler-tavern/context-image-generation/issues/29).
- [#30 Common decoder accepts signature-only truncated raster files](https://github.com/owler-tavern/context-image-generation/issues/30).

## Reproduction

Run `npm ci`, `npx playwright install chromium`, `npm test`, and `npm run test:browser`. Tests block unexpected network traffic; only explicit intercepted generation actions reach mocked provider handlers. The performance suite uses route-only timing instrumentation, not a production export or application edit. Axe is a dev dependency and test/ is already excluded from runtime archives.

`test/probes/README.md` lists portable opt-in observation and intentionally failing assertion probes. They are separated from passing regression coverage; no test was silently skipped and no production behavior or rule was changed to hide a defect. Strict focus: `CIG_ASSERT_ROW_FOCUS=1` with the long-chat case. Strict axe: `CIG_ASSERT_AXE_CLEAN=1` with the accessibility case. Windows PowerShell commands and exact results are in the per-task reports.

Original campaign evidence is retained locally outside the repository. Reproductions write to the ignored `scratch/v3-validation/` directory by default; local evidence is not published with this report. Browser themes and host behavior are simulated. Native-host CSS, physical-device and screen-reader acceptance were not performed. Performance numbers are local diagnostics with small samples and no claimed production budget. The installer-shaped depth-one clone avoids historical PNG objects; a separate full-clone comparison retains them (.git 12,169,667 bytes). Neither clone executed the native installer. No history rewrite was attempted. The release ZIP is pinned clean baseline `560afbf`, not the uncommitted tests or a released v3 version; its manifest remains 2.5.0.

Next required input: paths to genuinely exported, secret-scrubbed 1.7.1 and 2.5.0 settings, with source-version provenance. Repeat the migration/rollback checks on those before closing task 5. No fixes should be folded into the independent review; address filed findings in separate PRs into v3.
