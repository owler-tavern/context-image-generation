# v3 provider catalog

The active registry has five built-ins plus compatible Custom API connections. **Existing** describes an implemented route; **Experimental** and **Unverified** identify limits in evidence. A discovered catalog ID does not imply image generation, optional references or size support. **Verified** requires a supported image response and the documented exact-route evidence; none of the mocked tests establish live provider verification.

| Active provider | Route and credential owner | Catalog and evidence limits |
| --- | --- | --- |
| Google AI Studio | Existing host Chat Completion image route; host owns the key | Host status catalog is partial; unknown IDs require explicit selection and retain unknown optional capabilities |
| OpenRouter | Existing host Chat Completion image route; host owns the key | Generic host inventory can omit image-output-only models; explicit non-image output metadata is filtered |
| OpenAI/ChatGPT Image | Experimental browser Images route; extension-managed key | `/v1/models` supplies IDs, not verified image/reference capabilities |
| LinkAPI | Existing Gemini proxy, curated native Gemini and configured Images methods; extension-managed key | `/v1/models` automatic cache; preserve chosen model/method and last-good records; CORS, dimensions and likeness remain live acceptance |
| TokenReply | Experimental text-only Images route; extension-managed key | Configured catalog refresh; optional size/reference fields remain off without evidence |
| Custom API | Validated Images and/or Gemini-compatible connection; selected connection credential only | Bounded catalog reads/pagination where supported, manual-only fallback; explicit confirmation of a first unverified generation |

Catalog refresh is read-only and never triggers generation or auto-selects a model. Cached catalogs render immediately and refresh at 24-hour freshness with failure backoff; explicit Refresh remains available. See [discovery policy and stock host limitations](v3/automatic-model-discovery.md).

## Retired presets and data

Pollinations, NanoGPT, Together AI, Routeway, Navy.ai, Z.AI, ArliAI and future-server inventory are removed from the active registry. Existing settings remain preserved and inactive. Compatible Images presets can explicitly create a disabled Custom draft without copying credentials or switching the active provider. Unsupported native presets cannot be converted by pretending they use the Images protocol.

Local A1111/ComfyUI, asynchronous jobs, arbitrary executable adapters and additional provider protocols remain outside this v3 scope. A model name, vision input flag or generic generateContent method does not prove image output.

## Maintainer release evidence

Before changing a status to **Verified**, record a dated result (without keys, prompts containing private data, or image payloads) for:

1. LinkAPI Gemini through the normal adapter route.
2. LinkAPI `gpt-image-2-c` through the normal OpenAI Images route.
3. TokenReply `grok-imagine-image` and `grok-imagine-image-quality`, including whether `size`, `resolution`, or neither is accepted and whether the response contains base64, a URL, or another supported shape.
4. Invalid-key errors for both providers, confirming no key appears in UI, logs, or recorded evidence.
5. A reload confirming provider, model, and the correct provider credential remain associated.

Use non-production test keys. A successful test for one provider is evidence for that provider only; it does not verify other adapters.

## Custom connection safety

Each saved connection uses one protocol. Configure a gateway that supports both protocols as two connections. Origins must use HTTPS; plain HTTP is accepted only for loopback services on the same device. Model and generation paths must be absolute paths on that origin and cannot contain credentials, queries, fragments, traversal, or redirects.

Custom provider keys are masked and excluded from route previews and diagnostics, but they are currently stored in SillyTavern's browser-side extension settings. Use a limited, non-production key. Moving these credentials behind an optional server adapter is future work. TokenReply Gemini/Nano Banana routing and TokenReply live image generation remain unavailable until provider evidence exists.
