# Automatic population of new models (M3 requirement)

Status: planned, not implemented. Added from Sarath's December 9 question about automatically populating new Google, OpenAI, OpenRouter, LinkAPI and Custom API models. The current registry still uses static catalogs for Google AI Studio and OpenRouter; the existence of a Refresh action does not close this gap.

## User outcome

New provider catalog entries appear without installing an extension update, entering model IDs or pressing Refresh. The user's chosen model remains selected. Discovery never triggers generation, sends a test prompt, switches models or silently enables avatar/reference options. A new protocol or output format may still require an extension update; catalog discovery cannot promise universal future compatibility.

## Provider boundaries

- Google: use its paginated model-list API. `supportedGenerationMethods` such as generateContent describe API methods, not proof of image output. Preserve unknown image capability as unknown until supported authoritative metadata or documented route evidence is available.
- OpenRouter: request image-output models explicitly (`/api/v1/models?output_modalities=image`) and use `architecture.output_modalities`; image input/vision alone is not image generation. Respect pagination, provider access filters and limits.
- OpenAI: use `/v1/models` for account-visible IDs. Its basic model objects do not provide complete image-generation capabilities, so listing alone must not certify a generation route or reference support.
- LinkAPI: automatically refresh its configured model catalog under the same stale-cache policy as the other built-ins. New Gemini/OpenAI-compatible IDs must appear without manual entry, but listing does not verify image capability, reference support or an exact generation route. Preserve its working selected model and last successful catalog on refresh failure.
- Custom API: automatically refresh each active connection's configured catalog endpoint using its chosen protocol/authentication. Support its documented model-list format and bounded pagination. If the gateway has no supported catalog endpoint, retain manual model IDs and clearly treat that connection as manual-only rather than probing generation endpoints. Key the cache by connection ID and route/auth revision so catalogs and credentials cannot cross connections.
- TokenReply follows the same configured-catalog policy. Do not assume any gateway exposes all upstream models or capabilities. A new catalog ID must not inherit another model's verified probe.

Use a host catalog adapter when the host owns credentials (currently Google/OpenRouter), preserving that ownership. Do not scrape host secrets or copy them into extension settings just to list models. A missing host listing capability requires a compatible bridge; it is not permission to invent an endpoint.

## Refresh policy to implement

Render the last successful cached catalog immediately. Refresh the active configured connection on first use/connection save and, when stale, app startup, connection activation or opening its model picker. Proposed default freshness is 24 hours, plus the existing manual Refresh action; do not poll continuously while inactive. Coalesce concurrent refreshes, respect backoff/rate limits, and cancel stale completions after connection/revision changes. While the app is closed, no in-app refresh can run.

Apply the existing response/deadline limits across a bounded paginated operation, and finish stored-catalog entry/byte admission before enabling automatic merges. Preserve manual entries, active selection, saved credentials and the last good catalog on failures. Removed IDs should be marked unavailable when reliable rather than silently deleting settings or switching models.

Automatically list newly discovered entries separately from verification state. Only authoritative image-output metadata plus a supported route contract can establish usable image generation. Unknown capability remains unverified, with Settings/manual entry as the recovery path; model names and generic methods are not sufficient proof. First user-requested successful generation can record sanitized evidence. No paid capability probes run automatically.

## Acceptance tests

A mock catalog adds a model between two refreshes: the stale-cache trigger appends it and survives reload without a code change, while the selected model stays unchanged. Repeat the new-model/reload/selection test for LinkAPI and Custom API. Cover a manual-only Custom API, custom connection isolation, authentication/revision changes, pagination, image-input-only models, unknown protocols/capability, host credential ownership, offline/stale cache, entry/byte limits, connection revision races and catalogue removal. Assert zero generation requests during every discovery path. Do not claim all future models work simply because their IDs appear.

## Documentation checked on 2026-12-09

- [Google model resource and methods](https://aistudio.google.com/api-reference/models)
- [OpenAI model-list schema](https://developers.openai.com/api/reference/resources/models/methods/list)
- [OpenRouter models and output modality filter](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties)
