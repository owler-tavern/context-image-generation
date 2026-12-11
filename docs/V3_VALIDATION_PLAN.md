# v3 validation campaign

Baseline: `560afbfb63e38d28e0d2fc995c732b1ac24dea05`. Temporary test branch: `test/v3-validation`; all changes require a PR into `v3`. No paid provider requests, no installed-profile edits, no push to `main`, and no production fixes in the adversarial-review PR.

| Task | Evidence / status |
| --- | --- |
| 1 Paid-path safety | Additional real-entrypoint browser cases in progress; count intercepted requests and test admission cancellation/reload |
| 2 Independent correctness review | Fresh isolated reviewer; findings filed as issues, separate from fixes |
| 3 Long-chat performance | 500/1000 messages and 50 image records; timings and DOM mutation probe in progress |
| 4 Persistence/recovery | Upload failure, actual beforeunload dialog, 15s indeterminate and late settlement, Gallery restore |
| 5 Upgrade/rollback | Authentic historical loaders; scrubbed real exports requested from owner; do not label synthetic inputs as real exports |
| 6 Provider robustness | Nine adapter routes covering five built-ins and Custom; malformed/oversize/media/UTF8/stream cases; raw-error echo gap filed separately |
| 7 Release dry run | Scratch clone only: candidate tags, ours-merge/fast-forward tree equality, full clone size, archive contents |
| 8 Accessibility/layout | axe-core scans and light/dark mobile fixture captures; native-host limits recorded |

Passing regression coverage belongs in the normal suites. Defect-reproducing probes remain separately runnable and linked to issues; do not silently skip failures or change production to make this test-only PR green. Evidence, environment, exact commands, uncovered cases and real-export provenance will be recorded before the PR is opened.


Execution results and open acceptance gaps are recorded in [V3_VALIDATION_REPORT.md](V3_VALIDATION_REPORT.md). The completed local suites are 747 Node and 238 browser cases; diagnostic success is distinct from acceptance of known defects or incomplete axe results.
