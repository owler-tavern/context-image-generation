# Optional references on unverified Images models

## Plan

The existing Images adapter accepts text only and disables reference controls
when catalog capability evidence is unknown. Extend the adapter and selection
policy rather than changing catalog evidence or assigning a different model.

1. Allow reference attempts on assigned OpenAI Images routes. Keep unknown
   capability evidence unknown, show an unverified note, and retain explicit
   unsupported declarations. Use a bounded local trial limit of 16 images;
   this is not a verified gateway/model limit.
2. With selected, materialized images, POST multipart `image[]` to the same
   origin's sibling `/images/edits`. Without images, preserve the existing
   generations JSON request. Reject nonstandard paths that cannot be mapped
   safely, missing/invalid image bytes and rejected provider requests; never
   retry automatically without references.
3. Verify UI selection, immutable plan retention, multipart bytes/order,
   text-only compatibility, endpoint/auth privacy, cancellation and rejection
   using Node and simulated-host Chromium tests. Check the final diff and push
   only this scoped change to `v3`.

## API contract

OpenAI documents multipart image edits with multiple `image[]` inputs:
https://developers.openai.com/api/docs/guides/image-generation
https://developers.openai.com/api/reference/resources/images/methods/edit

This implements that request format as an optional attempt. LinkAPI acceptance,
native Tauri behavior and generated likeness remain unverified. No paid API
request is required for these checks. Existing source-image correction eligibility
and Gemini transports remain unchanged. Reverting the scoped commit restores
the previous text-only Images behavior without changing saved preferences.

## Verification outcome

Implemented in the scoped `v3` change. All 686 Node tests and 219 simulated-host
Chromium tests passed. The added tests cover unknown evidence remaining unknown,
stale counts not overriding explicit unsupported evidence, ordered avatar and
previous-image bytes, same-origin edit requests, standard text-only requests,
missing input/cancellation failures, and provider rejection without a fallback.
An unverified-checkbox screenshot was inspected in the simulated host. This does
not establish native host rendering, provider acceptance or output quality.

Independent review found and prompted fixes for mixed-method exact endpoint
selection, explicit unsupported evidence precedence, and separating the client
trial limit from a verified model limit. No remaining code blockers were found.
