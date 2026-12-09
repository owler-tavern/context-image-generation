# Automatic population of new models (M3 requirement)

Status: implemented in M3, with host catalog completeness limits below. Discovery lists IDs; it does not certify that every new model can generate images or support the saved options.

## User outcome

New provider catalog entries appear without installing an extension update, entering model IDs or pressing Refresh. The user's chosen model remains selected. Discovery never triggers generation, sends a test prompt, switches models or silently enables avatar/reference options. A new protocol or output format may still require an extension update; catalog discovery cannot promise universal future compatibility.

## Provider boundaries

- Google: the extension uses the existing host-owned status bridge. The inspected SillyTavern 1.18.0 / TauriTavern v2.2.0 implementations expose only their upstream first page; complete upstream pagination requires a host bridge change. Custom Gemini endpoints support bounded pagination. The intended full provider API is its paginated model-list API. `supportedGenerationMethods` such as generateContent describe API methods, not proof of image output. Preserve unknown image capability as unknown until supported authoritative metadata or documented route evidence is available.
- OpenRouter: the host-owned status bridge currently fetches its generic catalog; the extension filters out explicit non-image output metadata when available and labels the inventory partial. The stock bridge does not forward an image-output query, so it cannot guarantee completeness. A complete compatible bridge would request image-output models explicitly (`/api/v1/models?output_modalities=image`) and use `architecture.output_modalities`; image input/vision alone is not image generation. Respect pagination, provider access filters and limits.
- OpenAI: use `/v1/models` for account-visible IDs. Its basic model objects do not provide complete image-generation capabilities, so listing alone must not certify a generation route or reference support.
- LinkAPI: automatically refresh its configured model catalog under the same stale-cache policy as the other built-ins. New Gemini/OpenAI-compatible IDs must appear without manual entry, but listing does not verify image capability, reference support or an exact generation route. Preserve its working selected model and last successful catalog on refresh failure.
- Custom API: automatically refresh each active connection's configured catalog endpoint using its chosen protocol/authentication. Support its documented model-list format and bounded pagination. If the gateway has no supported catalog endpoint, retain manual model IDs and clearly treat that connection as manual-only rather than probing generation endpoints. Key the cache by connection ID and route/auth revision so catalogs and credentials cannot cross connections.
- TokenReply follows the same configured-catalog policy. Do not assume any gateway exposes all upstream models or capabilities. A new catalog ID must not inherit another model's verified probe.

Use a host catalog adapter when the host owns credentials (currently Google/OpenRouter), preserving that ownership. Do not scrape host secrets or copy them into extension settings just to list models. A missing host listing capability requires a compatible bridge; it is not permission to invent an endpoint.

## Implemented refresh policy

Render the last successful cached catalog immediately. Refresh the active configured connection on first use/connection save and, when stale, app startup, connection activation or opening its model picker. The freshness interval is 24 hours, plus the existing manual Refresh action; do not poll continuously while inactive. Coalesce concurrent refreshes, respect backoff/rate limits, and cancel stale completions after connection/revision changes. While the app is closed, no in-app refresh can run.

Responses are bounded to 2 MiB and 5,000 incoming records with a 15-second discovery deadline. Custom Gemini pagination shares these limits over at most ten pages; unsupported catalog formats remain manual-only. Growth admission runs before mutation: at most 1,000 saved records and 2 MiB serialized catalog data per connection, preserving oversized existing data for reading/shrinking. Failures back off from five minutes to one hour; a manual-only connection backs off 24 hours. Explicit Refresh bypasses freshness/backoff without creating paid requests. Preserve manual entries, active selection, saved credentials and the last good catalog on failures. Partial catalogs never prune last-good records; reliable disappearance/unavailability marking is not implemented. Selection never changes on refresh.

All returned entries are shown by default with unverified labels where appropriate; the optional filter is an explicit saved preference. Unknown Google/OpenRouter IDs get a configured host route only after deliberate model selection. They inherit no image-reference, size, reasoning or search capability. Known adapter aspect-ratio request shape is retained; actual provider acceptance remains unverified. Other unresolved gateway IDs require an explicit documented method.  Only authoritative image-output metadata plus a supported route contract can establish usable image generation. Unknown capability remains unverified, with Settings/manual entry as the recovery path; model names and generic methods are not sufficient proof. First user-requested successful generation can record sanitized evidence. No paid capability probes run automatically.

## Acceptance tests

A mock catalog adds a model between two refreshes: the stale-cache trigger appends it and survives reload without a code change, while the selected model stays unchanged. Repeat the new-model/reload/selection test for LinkAPI and Custom API. Cover a manual-only Custom API, custom connection isolation, authentication/revision changes, pagination, image-input-only models, unknown protocols/capability, host credential ownership, offline/stale cache, entry/byte limits, connection revision races and catalogue removal. Assert zero generation requests during every discovery path. Do not claim all future models work simply because their IDs appear.

## Documentation checked on 2026-12-09

- [Google model resource and methods](https://aistudio.google.com/api-reference/models)
- [OpenAI model-list schema](https://developers.openai.com/api/reference/resources/models/methods/list)
- [OpenRouter models and output modality filter](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties)

## Host boundary evidence

`POST /api/backends/chat-completions/status` carries only the fixed `chat_completion_source` for Google/OpenRouter and host headers. No host secret is read or copied. HTTP 200 error/bypass shapes are failures, not fresh empty inventories. The host's default credential/profile catalog can differ from a generation reverse proxy; retain manual IDs and the working selected route.

The bridge was inspected in [SillyTavern 1.18.0](https://github.com/SillyTavern/SillyTavern/blob/1.18.0/src/endpoints/backends/chat-completions.js) and [TauriTavern v2.2.0](https://github.com/Darkatse/TauriTavern/blob/v2.2.0/src/tauri/main/routes/ai-routes.js). These source checks and mocked browser tests are not an installed-host or paid-provider acceptance check.

Cache identity includes connection/route revision and a non-secret credential revision counter. Editing a key invalidates in-flight results without persisting a key/hash in cache metadata. Successful catalog data remains visible during refresh, failures and backoff. No background polling runs while Settings is inactive or the app is closed.
