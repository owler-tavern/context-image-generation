# Scene and provider input boundaries — M1b

## Scene extraction

Each scene source is capped at 102,400 UTF-16 code units before line-ending normalization, fence removal, entity decoding or tokenization. Oversized messages/supporting context are rejected without truncating stored chat or dispatching a paid request. The user sees: “Scene text is too long to process. Shorten it and try again.” Ordinary shorter messages can generate afterward.

Forward scanners and precomputed boundaries replace overlapping HTML and details-summary regexes. Failed tags recover later metadata boundaries, quoted greater-than symbols remain supported, bracket labels remain text, and PARALLEL removal uses indexes in the original string. Summary labels strip HTML before decoding entities once, including entities split across HTML tokens. Omission-stack lookup uses key positions with amortized removal rather than repeated scans through nesting history. Long narrative summaries are preserved.

This cleaner extracts narrative; it is not an HTML renderer or a prompt-injection security boundary. The cap bounds each source, not the host's total chat size or provider prompt budget.

## Provider and model maps

Registry, adapter, route evidence, transport and native-parser selection require own map entries. Selected custom connections, provider/custom credentials, discovery state and model records also require own containers/entries. Persisted map mutations reject or ignore __proto__, constructor and prototype, and provider metadata normalization drops those keys recursively. Lookup keys are not coerced from hostile objects.

Model IDs remain data. Catalog declarations with the three forbidden keys are rejected; an explicitly declared own toString model ID can work, while inherited toString cannot supply a route. Model record maps can likewise preserve a legitimate own toString provider entry without treating Object.prototype.toString as data.

Historical appearance/chat-canon mutation paths are assigned to M2 removal or read-only ownership reduction. Their remaining unsafe map accesses keep SEC-LOW-2 open overall. This slice does not alter provider authentication protocols, implement M3 automatic discovery, or claim that every persisted map is now safe.

## Verification

Regression fixtures cover malformed tags/quotes, metadata and PARALLEL blocks, Unicode prefixes, bracket annotations, split entities, long narrative summaries, input boundaries, nested mismatched closing tags, inherited maps, forbidden JSON keys and valid routes. Subprocess timeouts bound pathological test execution; local scaling measurements are observations, not universal performance guarantees. Browser cases exercise the real entry module with intercepted providers and a simulated host, including rejection before spending and setup recovery from hostile saved provider IDs. Live host/provider behavior remains unverified.

Final local validation: **1,108 Node tests / 37 Chromium browser cases**, all passed. Independent Sol review: no open P1/P2 in the scoped changes; 40 focused tests passed.

Observed Windows/Node scaling after warmup (other regression processes were active): four malformed cases at 12k / 48k / 96k units, 20 repetitions each, completed in 135.7 / 520.0 / 990.7 ms total. Nested mismatched-close cases at 17,519 / 35,019 / 70,019 units, 10 repetitions each, completed in 168.6 / 304.2 / 852.1 ms total. These measurements are local evidence, not a per-request latency guarantee or a substitute for the input cap and bounded subprocess tests.
