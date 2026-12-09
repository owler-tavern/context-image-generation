# v3 network boundaries (M1a, partial)

## Generated-image URLs

`safe-image-download.js` treats a provider-returned image URL as untrusted. It validates HTTPS and rejects userinfo, controls/backslashes, overlong URLs, known local hostnames and normalized nonpublic IPv4/IPv6 literals before fetching. WHATWG URL normalization happens before address checks, including integer/hex IPv4 and IPv4 embedded in IPv6. A visible redirect destination is validated before another request. Hidden (`opaqueredirect`) or already-followed redirects fail closed; the browser cannot expose their destination for inspection. A provider must return a direct reachable image URL when the browser hides a redirect.

Image downloads always use `credentials: omit`, `referrerPolicy: no-referrer`, manual redirects and no-store caching. They do not inherit a caller-supplied header/Host override. There is no automatic download deadline: explicit cancellation interrupts both pending fetches and stream reads. Responses arriving after cancellation are discarded. Failure/redirect bodies are cancelled without awaiting a possibly stuck cancellation promise.

The shared response reader bounds owned storage and counts actual bytes rather than trusting Content-Length. The downloader detects PNG/JPEG/GIF/WebP/AVIF from file signatures. Missing/generic MIME or a disagreeing supported raster label yields the detected canonical type; active/unsupported declarations and unrecognized bytes are rejected. JPEG always becomes `image/jpeg`. These are format signatures, not a full raster decoder or proof of image quality. The artifact decoder reuses that result and clamps any download-specific byte allowance to its own limit before I/O; the active signal and fetch implementation cannot be overridden through download options. The generic downloader defaults to 10 MiB; generation artifacts use their existing 32 MiB limit. Base64 serialization has additional bounded representation overhead.

This destination policy is separate from **explicitly configured local gateway generation**. It does not prohibit a user-selected local Custom API endpoint.

**Remaining limitation:** browser JavaScript cannot resolve/pin DNS addresses. A public-looking name may resolve or rebind to a private address; literal/name checks cannot enforce server-side egress policy. The host/backend must provide DNS-aware filtering for that guarantee. This slice does not claim complete SSRF protection.

## Custom API generation (direct OpenAI-compatible transport)

Success JSON is read through the shared bounded reader at 48 MiB; error bodies at 64 KiB. UTF-8 decoding is strict and complete JSON is required. Invalid/oversized responses produce fixed errors without echoing body text. Private classification reads at most 4 KiB of a decoded provider message and emits only fixed category copy. These are response caps, not a claim that peak process memory is 48 MiB; JSON/base64 decoding has bounded additional allocations.

OpenAI-compatible base64 has no invented PNG label. Explicit MIME declarations survive the adapter boundary and byte detection determines supported raster type. Both supported field spellings (`mimeType` and `mime_type`) use one resolver; active or conflicting declarations cannot be discarded by choosing a different alias. Retained Gemini-native inline parts also reach the shared detector when their label is missing or generic. Detected MIME travels with the artifact into chat/Gallery upload extension and stored Gallery metadata, so JPEG/WebP do not become PNG filenames. The decoded image limit remains 32 MiB. Host response readers outside this direct transport still require their separate audit work.

## Catalog discovery

Built-in and Custom API catalog requests reject redirects and omit browser cookies/referrer while retaining their explicit configured API authentication. Observed redirected/opaque/3xx responses are rejected before parsing. Transient network failures and retryable HTTP statuses retain at most two retries; every attempt rejects redirects. A browser may report both a blocked redirect and a network failure as TypeError, so retries can revisit the same configured catalog URL but cannot follow its redirect.

Discovery has its own 15-second deadline, including stalled fetch/read and supported asynchronous parser promises. Explicit caller cancellation propagates. Synchronous trusted parser code cannot be preempted by a JavaScript timer; network JSON parsing is limited by the response cap.

- Catalog body: 2 MiB maximum, fatal UTF-8 decode and complete JSON parsing.
- Error body: 64 KiB maximum for built-ins; Custom API errors discard their body.
- Incoming catalog: at most 5,000 entries; built-in model IDs at most 512 characters.
- Custom API model IDs reuse the persistence boundary (240 characters and no embedded controls), so accepted IDs survive normalization by storage. If none survive, the saved catalog is preserved.
- Malformed, oversized or timed-out discovery cannot replace a known catalog with partial/truncated data. Credential/body details are not put into warnings.

Automatic catalog growth now admits at most 1,000 records / 2 MiB serialized data per connection before mutation. Oversized historical catalogs remain readable/shrinkable; failed admission preserves selection and last-good data. Incoming and accumulated bounds are distinct.

## Verification and remaining audit scope

Node regressions cover normalized private addresses, redirect-before-I/O, raster mismatches, body overflow/cancellation, late responses, effective byte caps, discovery fetch/parser deadline, safe errors and invalid-ID preservation through discovery/merge/persistence. Chromium checks use the actual downloader with a same-origin HTTPS cookie and a private-page URL; the image request carries neither Cookie nor Referer. A real opaque manual redirect produces no destination request. All network requests are intercepted fixtures; no live provider or paid generation is used. JPEG/WebP wand and slash cases also verify host upload extensions, Gallery MIME metadata and attachment paths; signature fixtures do not verify pixel rendering.

This is partial evidence for SEC-MED-1/4 and SEC-LOW-1, not closure of all M1a findings. Retained readers and catalog bounds are implemented; local HTTP warnings aggregate catalog and all generation-method origins. M2 physically removes retired Story Memory/appearance/native-provider readers and their jobs with inert historical-data regressions. Host-side DNS/egress controls, gateway instruction separation and live acceptance remain open. These qualifications are not a claim that every audit row is closed.

## Instruction separation (SEC-LOW-3)

**Open:** the shared message builder places the configured generation instruction in the same user message as roleplay text and reference parts. The curated LinkAPI native adapter currently forwards those parts in `contents`; the existing host proxy also receives that user message. Neither route currently establishes a separate system authority boundary. Search output, character cards and chat text must still be treated as untrusted, and the final scene constraint does not guarantee resistance to prompt injection.

Google's [GenerateContent schema](https://ai.google.dev/api/generate-content) documents a separate text-only `systemInstruction`. [LinkAPI's native examples](https://docs.linkapi.ai/) demonstrate its Gemini `generateContent` route and native `contents`, but do not establish that its gateway and this particular model accept or forward that field. The Google schema alone is not evidence of gateway support. The native request shape therefore remains unchanged pending gateway-specific evidence and an authorized live integration check. When verified, send the configured instruction once in that field, keep roleplay content distinct, and preserve reference bytes and the existing host-proxy contract. A fixture is not evidence of upstream acceptance.

For SEC-MED-1, browser-side literal and hostname validation and redirect checks are implemented and fixture-tested, but DNS resolution and pinning remain beyond the browser's control. DNS-aware host/backend egress enforcement is an external dependency; this milestone cannot claim complete SSRF protection from browser checks alone.
