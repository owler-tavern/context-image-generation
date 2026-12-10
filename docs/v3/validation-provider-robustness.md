# Provider response robustness (mock validation)

Scope: task 6 of the v3 validation campaign, baseline 560afbf. Added only `test/v3-provider-fuzz-responses.test.mjs` and this report. No production changes, installed-profile changes, paid generation, commits or pushes.

## Implemented and verified

The suite invokes production adapters, bounded byte readers, strict JSON decoding, envelope parsing and `decodeGenerationArtifact`. It does not replace an adapter with a fake success implementation.

| Route | Response contract exercised |
| --- | --- |
| makersuite, OpenRouter | Shared `host-chat-image`: host-normalized `responseContent.parts.inlineData` |
| OpenAI, TokenReply, LinkAPI Images | Direct `openai-images`: raw `data[].b64_json` |
| LinkAPI Gemini proxy | `sillytavern-gemini-proxy`: normalized host envelope |
| LinkAPI Nano Banana 2.1 | Native Gemini: raw `candidates[].content.parts.inlineData` |
| Custom Images | Direct Images with validated custom endpoint projection |
| Custom Gemini | Gemini proxy with normalized host envelope |

Each of the nine routes receives a complete 1x1 PNG positive control; truncated JSON; invalid UTF-8 embedded in JSON; unending success chunks crossing 48 MiB; error chunks crossing 64 KiB; PNG declared HTML/SVG; SVG/HTML bytes declared PNG; benign incorrect raster MIME; and a timed whitespace drip followed by a pending read interrupted by AbortSignal. Five non-host routes additionally receive parsed HTTP 400/500 errors with private marker text.

Assertions require cap failure after exactly 49 one-MiB chunks (or 65 one-KiB error chunks), reader cancellation and lock release, small error descriptors, no payload/credential echo on covered rejection paths, and prompt abort completion. Oversize cases must complete within five seconds; abort settlement within one second. Test fixtures reuse one chunk instead of retaining a complete oversized body. These are byte-consumption and timing bounds; whole-process peak RSS is not asserted.

Run: `node --test test/v3-provider-fuzz-responses.test.mjs` on Node v24.14.0. Result: 59 passing, no skipped tests. This is mock validation of extension-side behavior, not native-host or live-provider acceptance.

## Reproduced issue held outside the passing suite

Host generation errors echo arbitrary response message text. A successful HTTP response `{ "error": { "message": "PRIVATE_PROVIDER_BODY_V3_781e" } }` produces that exact Error.message in `requestSillyTavern`; HTTP 500 does too. The shared host path affects makersuite, OpenRouter, LinkAPI Gemini proxy and Custom Gemini proxy. The failing no-echo probe runs all eight combinations (four routes by two statuses): 0 passing, 8 failing, exit 1.

Scratch reproduction (outside repository): `C:/Users/sarat/.codex/visualizations/2026/12/08/01a256ad-2fcd-7d42-97b3-af0e60b0d105/v3-validation/provider-host-echo.probe.mjs`. Run with `node --test` against that file. It calls the production adapter and uses a mocked Response.json error body. No production fix is included; evaluate host-error text policy in a separate change. The passing privacy assertions must not be read as a universal no-echo guarantee.

## Limits

- Adapters are invoked directly before the decoder. Route eligibility, full coordinator deadlines, UI presentation, browser memory behavior and native-host acceptance are covered elsewhere or remain unverified here.
- The host tests cannot establish correctness of the host's upstream makersuite/OpenRouter parsing; those raw vendor envelopes are outside this extension boundary.
- AbortSignal terminates a slow stream; these tests do not establish an independent reader timeout when no signal is supplied.
- Truncation coverage concerns JSON/UTF-8 response envelopes. Raster validation checks supported magic bytes and optional dimensions; it is not a full raster codec or CRC validation. This suite does not claim complete rejection of truncated image files.
- Wrong active image MIME is rejected; inaccurate supported raster labels are canonicalized from bytes. HTTP JSON Content-Type enforcement is not asserted.


## Additional explicit truncated-raster probe

The separate `node --test test/probes/v3-truncated-raster.probe.mjs` probe ran four rejection assertions. All four fail: signature-only PNG (8 bytes), JPEG (3 bytes), GIF (6 bytes) and WebP (12 bytes) are accepted by the common artifact decoder without actual image content. This is tracked as issue #30. It is distinct from the passing truncated JSON envelope tests and is not represented as acceptable image validation. No production fix is included.
