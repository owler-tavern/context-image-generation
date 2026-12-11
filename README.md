# Context Image Generation

Turn a roleplay message or selected passage into a scene image. Configure the connection once, then use the message wand or `/proimagine` (`/proimg`, `/geminiimg`).

This is the **`v3` development/testing branch**. `main` remains the stable release branch. In TauriTavern, switch older `codex/v3-m8` installations to `v3`. Saved setup, global references, Gallery, inline run progress, explicit Retry, shared viewing, correction, editable scene Details and M8 user-testing fixes are implemented; release acceptance remains in [the implementation plan](docs/V3_IMPLEMENTATION_PLAN.md). See [current status](docs/STATUS.md) for verification and release gates.

This fork of [Elouann's original extension](https://github.com/elouannd/context-image-generation) adds LinkAPI support without changing the active Chat Completion profile. Credit for the original extension belongs to Elouann; the project uses The Unlicense. BlueOwler maintains the fork with manual direction and AI-assisted development using OpenAI Codex.

## Setup

1. Install the extension in SillyTavern or a compatible TauriTavern host.
2. Open **Connection** and choose Google AI Studio, OpenRouter, OpenAI, LinkAPI, TokenReply, or add a **Custom API** connection.
3. Select a model. New catalog IDs are shown as unverified until their route/capabilities are established. Unknown gateway IDs may need a generation method selected in Settings.
4. Set **Preferences** once: aspect ratio, supported image options, generation instruction, avatar references, descriptions and the separate previous-image option.
5. Return to chat and click the wand on a message. Selecting a passage inside that message focuses the scene; `/proimagine <prompt>` opens preview/Gallery delivery.

Connection and Preferences actions never generate an image. In image Details, **Edit scene → Generate new image** explicitly sends a new request, using the selected connection/preferences and preserving the original. Connection and model choices are saved, with model-specific image preferences. Catalogs refresh automatically when configured connections are opened/activated and stale; **Refresh Models** is also available. Refresh never changes the selected model. **Advanced → Enter a model ID** remains available for manual-only gateways.

## Providers and model discovery

- Google AI Studio and OpenRouter use SillyTavern Chat Completion settings; host-owned keys are not copied into this extension. Their current host catalog bridge can return only a partial inventory.
- OpenAI uses the Images API with the key entered in the extension. Catalog presence alone does not establish reference or optional size support.
- LinkAPI Gemini models use the SillyTavern route with a request-scoped LinkAPI proxy. LinkAPI `gpt-image*`/`dall-e*` models use LinkAPI's direct Images route when that method is configured. Existing selected IDs and methods survive refresh failures/reload.
- TokenReply is Experimental and text-only until route-specific live evidence establishes more supported options.
- Custom API supports configured Images or Gemini-compatible methods, including a per-model method when both are enabled. A first unverified Custom generation requires explicit confirmation. Unsupported catalog endpoints stay manual-only; discovery never probes a paid generation endpoint.

[Provider evidence](docs/PROVIDER_CATALOG.md) and [automatic discovery limits](docs/v3/automatic-model-discovery.md) distinguish configured routes, discovered IDs and live verification. A future model may require an adapter update even when its ID is listed.

## Run status and Retry

Each request shows preparation, provider waiting, saving and its result. Cancel affects only that request and becomes unavailable when saving starts. A save taking more than 15 seconds shows Still saving with Download; it keeps the existing image rather than generating another.

For a network/busy failure, **Retry** explicitly sends a new request and may incur another charge. Exact replay is session-only (32 completed requests, 30 minutes idle). Changed or expired inputs require **Review current message**, showing the current scene/connection before a new request is confirmed. Reloading loses exact replay; the normal message wand still generates from the current message. Authentication/model failures link to relevant setup.

## Adjust an image

Open a generated image and choose **Adjust…**, describe what should change, then generate. The original stays intact. **Use this image as a reference** is explicit one-request consent, enabled only on a compatible image-consuming route; it does not change previous-image preferences. The source takes the first reference slot, followed by applicable avatars within the model cap. Other corrections use the preserved scene text.

Settings and credentials are resolved at submit. Closing before admission sends no request; an accepted run uses the existing Cancel/save-recovery controls. Changed messages recover to Gallery instead of attaching elsewhere. A legacy image without scene text needs a compatible source reference or an explicit generation from its known current message. Corrections are not exact Retry; reopen the original image and Adjust again for another paid attempt.

## References and Gallery

**Use avatar references** applies globally to character and persona avatars. Reference order is clicked speaker, active character, persona, remaining group members, then the optional previous image. Duplicates are removed and the model limit applies before image reads. Missing optional images are skipped with a notice; unknown reference support stays conservative. Scene text controls clothing, action and setting.

Open a generated chat image (or its **View generated image** button) or a Gallery thumbnail in the shared viewer. Previous/Next browse the current chat or Gallery collection; Fit, zoom and Download never generate. Closing restores focus and scroll. Prompt text is optional. Use **Adjust…** for an explicit new correction; choose **Details** for scene text, options and recorded references.

Gallery is available directly, without an extras toggle. Gallery removal clears history records while preserving saved files and historical references. Appearance Memory, Story Memory, Cinematic Suggestions, per-character avatar controls and post-image Improve tools are removed. Their old settings, chat metadata and files remain inactive rollback data.

If upload or chat storage fails, the existing paid image is kept in **Unsaved images** with **Save again**, **Download** and **Discard**. Save again does not generate another image. Unsaved bytes are session-only: save/download before closing or reloading. An uncertain Gallery clear offers **Restore previous Gallery history** for that session.

## Details on demand

Choose **Details** in the viewer or a finished/recoverable run. It shows the effective scene, connection/model, requested and dispatched options, known actual dimensions, and provider result separately from delivery. Older or unavailable facts stay **Unknown**. **Copy scene text** uses the same redacted scene shown on screen.

Reference thumbnails use the bytes materialized for that request, never the current avatar as a substitute. Previews retain up to eight completed generations / 8 MiB of binary image payload and expire after ten minutes idle; exact Retry can remain available for thirty minutes. Expiry/reload shows **Preview unavailable**. **Export diagnostics** remains a separate, sanitized summary and does not export the full scene or Details record. Viewing, copying and exporting never generate.

## Credentials and troubleshooting

Extension-managed keys are stored in host extension settings; backups/exports may include them. Key fields stay blank with a saved-key placeholder. Blank Save preserves a key; explicit Remove saved API key clears it.

Troubleshooting provides safe plan inspection and diagnostics. Debug logging is off by default. Direct browser providers can be affected by CORS or account/model availability; inspect only sanitized diagnostics when sharing a report. Live provider dimensions, likeness and actual host compatibility still require release acceptance.

### Installation files and updates

The extension installer creates a local `.git` directory for version tracking and updates. It is not an uploaded extension folder. Keep it in installer-managed checkouts so the extension manager can update them. To move an installation, reinstall from the repository instead of copying a checkout's `.git` directory. When syncing between devices, exclude extension `.git` directories if the sync tool supports exclusions, or disable extension-file syncing and install/update extensions separately on each device. Windows Git objects can be read-only, causing `Replace sync file ... .git/objects/...: Access is denied` when a file-sync process overwrites them. `.gitignore` does not control TauriTavern sync. In TauriTavern 2.2.0, the Sync scope has an **Extensions** section (Local extensions, Third-party extensions, Extension sources, and Extension store); leave that section unselected to keep installed extension files and Git metadata local to each device. Continue syncing chats and other desired categories.

For a manual installation without Git metadata, download this branch's **Code → Download ZIP**, extract it, and place the contents in an extension folder named `context-image-generation`. Source ZIPs exclude developer tests, CI configuration, and agent instructions. Manual ZIP installations need manual replacement for updates; back up the existing folder first. Runtime files, the `lib/` directory, license, and useful documentation are retained.


## Development

See [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md) for architecture and bounds. Run `npm test` and `npm run test:browser`; the browser harness intercepts provider traffic and does not spend provider credits. The full original engineering/security audit is preserved in [REVIEW_AND_PLAN.md](docs/REVIEW_AND_PLAN.md).

Catalog discovery only lists model IDs; it does not verify the selected route or image generation. Live generation verification is separate.


Custom connection keys are cleared when a saved edit adds a server origin for the catalog or a generation method. Enter and save a key again to use the new origins; changing paths or labels, or removing an origin, keeps the key. This also applies when catalog authentication is disabled because the key may be used for generation. Direct provider requests omit browser cookies and referrer information.
