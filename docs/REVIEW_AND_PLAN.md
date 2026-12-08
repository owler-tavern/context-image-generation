# Context Image Generation (v2.5.0) — Technical Review, Security Audit, Product Roadmap & Implementation Plan

> **v3 baseline notice:** This is the preserved pre-v3 review and audit. [V3_IMPLEMENTATION_PLAN.md](V3_IMPLEMENTATION_PLAN.md) carries every audit finding forward, records the route-evidence hotfix, and supersedes the older scope/deferred classification for the six UI concepts subsequently approved by the user. Historical test counts and runtime status below describe the original review, not the current v3 branch.

> **Document Status:** Final approved plan; no runtime code modified yet.
> **Target Repository:** `context-image-generation` (v2.5.0)  
> **Review Date:** 2026-12-08  
> **Verification Baseline:** Original audit reported full static inspection and **942 passed, 39 failed, 0 skipped / 981 total**. Follow-up review reproduced those counts and inspected selected owning modules. The reviewer did not execute the live host UI, exploit demonstrations, or paid provider calls.
> **User-Reported Working Baseline:** Refresh LinkAPI connection/catalog → select an available Gemini model → enable avatar references → generate successfully. Exact model, connection type, and transport remain uncaptured by the reviewer. This corrects any blanket claim that all built-in or LinkAPI generation is broken.
> **Scope Boundary:** Confirmed Stages 1–3 are final for implementation once triggered; deferred backlog ideas in Section 4 / Stage 4 remain out of scope.

---

## 1. Executive Summary & Confirmed Product Direction

This document consolidates four review and planning perspectives on the `context-image-generation` extension:
1. **Engineering & Architecture Review** — codebase health, live bugs, dead code, and doc/UI drift.
2. **Security Expert Audit** — independent vulnerability assessment across XSS, CSRF/header leakage, SSRF, secret handling, ReDoS, DoS, and untrusted input boundaries.
3. **Product Manager Strategy & Roadmap** — UX friction analysis and prioritized feature recommendations tailored for TauriTavern & SillyTavern roleplay users.
4. **Staged Implementation Plan** — concrete, migration-safe execution stages ready to begin once approved.

### Confirmed Product Scope Decisions
Before implementation begins, the following product decisions are locked in:

| Area | Decision |
| --- | --- |
| **Built-in Providers** | Keep **5 built-in providers** only: **Google AI Studio (Gemini)**, **OpenRouter**, **OpenAI (ChatGPT Image)**, **LinkAPI**, and **TokenReply** — plus **Custom API** (`Add connection`) so users can add any other OpenAI Images or Gemini-compatible provider themselves. Remove the 7 extra built-in experimental providers (`pollinations`, `nanogpt`, `together`, `routeway`, `navy`, `zai`, `arliai`) and the 11 unavailable `Future Server Adapter` stubs from the built-in preset list. |
| **Avatar References** | Remove the per-character avatar UI (`Current chat characters` Auto/Avatar/Description dropdowns, identity pinning, cast corrections, reference readiness) and remove heuristic scene-cast avatar filtering (`selectSceneRelevantAvatarReferences`). Restore the predictable global **Use avatar references** toggle that sends character and user persona avatars reliably, matching older versions. |
| **Extra Story Tools** | Remove **Appearance Memory**, **Cinematic Suggestions** and automation/staging, **Story Memory**, the dead **Post-image Improve tools** toggle, and the extra-tools master switch. Keep **Preview + Gallery** directly accessible. Preserve legacy settings, chat metadata, and assets as inert rollback data; no automatic deletion or recovery writes for retired features. |
| **Core Workflow** | Keep wand/slash generation through the shared kernel, provider/catalog refresh and model selection, global avatars, optional previous-image references, and Preview + Gallery. Preserve the user's working LinkAPI Gemini + avatar flow. |
| **Workflow** | Core Stages 1–3 are final and ready for implementation when triggered. Optional roadmap ideas in Stage 4 remain deferred. |

---

## 2. Engineering & Architecture Review

### 2.1 Architectural Strengths
- **Clear Product ADRs:** `docs/decisions/ADR-001-separate-gallery-and-appearance-assets.md` (separating disposable Gallery history from durable appearance assets) and `docs/decisions/ADR-002-generation-entry-points-and-continuity-scope.md` (single Scene Generation kernel entered only by message wand or `/proimagine` slash command; no silent auto-generation or swipe-regeneration).
- **Zero Runtime Dependencies:** `package.json` uses Node 22+'s native test runner (`node --test test/*.test.mjs`) with 981 deterministic unit/contract tests and clean pure-logic modules under `lib/providers/`, `lib/rp/`, and `lib/scene-generation/`.
- **Strong RP Foundations:** Metadata-stripping prose extractor (`lib/scene-prompt.js`), 600-character highlighted-passage focus (`lib/rp-selection.js`), stale-target/chat-switch protection with durable Gallery recovery (`lib/rp-target.js`, `lib/scene-generation/delivery.js`), and duplicate in-flight generation blocking (`lib/generation-coordinator.js`).

### 2.2 Critical & High-Impact Engineering Findings

#### [ENG-CRIT-1] Date-Dependent Evidence Expiration Rejects Affected Routes
- **Files:** `lib/providers/contracts.js` (lines 16, 48–63), `lib/providers/registry.js` (lines 145, 158, 336–342), `lib/providers/dispatch.js` (lines 62–83)
- **Root Cause:** `ROUTE_EVIDENCE_MAX_AGE_MS` enforces a 90-day wall-clock TTL (`Date.now() - Date.parse(observedAt) <= 90 days`) inside `normalizeRouteEvidence()` for **all** route evidence—including static `source: 'built-in'` and `source: 'official-docs'` entries shipped in `registry.js`.
  - `BUILT_IN_ROUTE_EVIDENCE` (`openAiImages`, `sillyTavernGeminiProxy`, `host-chat-image`, `zai-native`, `arliai-native`) is hardcoded to `observedAt: '2026-08-31T00:00:00.000Z'` → **expired on 2026-11-29**.
  - `authoritativeCatalogRoutes['gpt-image-2']` is hardcoded to `observedAt: '2026-09-05T00:00:00.000Z'` → **expired on 2026-12-04**.
  - `gemini-nano-banana-2.1` is hardcoded to `observedAt: '2026-10-07T00:00:00.000Z'` → **will expire on 2027-01-05**.
- **Verified Impact:** Follow-up review reproduced **942 passed / 39 failed / 981 total**. Affected expired routes normalize as `unverified` and fail `requireRouteEvidence()`. This does not establish an outage across all provider/model paths. LinkAPI `gemini-nano-banana-2.1` still normalized as verified on 2026-12-08; the reviewer did not test live generation on that exact route.
- **User Evidence:** The user reports successful LinkAPI refresh, Gemini selection, avatars, and generation today. Capture that exact connection/model/transport before changing discovery or evidence handling; preserve it as a regression case.
- **Fix:** Apply the 90-day TTL only to `sanitized-probe` observations. Static `built-in`/`official-docs` evidence and `user-configured-protocol` declarations do not expire by age. Configured declarations never self-attest as verified: preserve schema, exact connection/model revision, and manual-confirmation checks. Reject malformed or materially future-dated observation timestamps. Test each evidence source and boundary with a controlled clock; do not refresh timestamps to conceal expiry.

#### [ENG-HIGH-1] Why Per-Character Avatar Settings Failed to Work as Intended
- **Files:** `settings.html` (line 88), `index.js` (lines 1735–1761, 1853–1863), `lib/scene-generation/reference-contributors.js` (line 66), `lib/rp/canon-generation-capture.js` (lines 16–64)
- **Root Cause:**
  1. `captureReferenceContributorSnapshot()` sets `sourcePreferences: selectedAppearance?.sourcePreferences || {}`. When **Extra story tools → Saved Appearance memory** is disabled (the default), `selectedAppearance` is `null`, so per-character `Auto / Avatar / Description` selections made in Tab 3 (`#cig_chat_appearance_sources`) are **silently ignored during generation**.
  2. `selectSceneRelevantAvatarReferences()` drops host avatars whenever regex/heuristic scene-cast inference decides a character is not mentioned with medium/high confidence—making avatar references feel flaky compared to older versions that always attached the active character + persona avatars when `Use avatar references` was enabled.
- **Fix:** Remove the per-character UI panel and heuristic cast-filtering; make global `Use avatar references` deterministically include the active character/group avatars and user persona avatar (within the model's reference limit).

#### [ENG-HIGH-2] Native Hosted Adapter JSON Limit (`1 MiB`) & Ignored Size/Aspect Ratio
- **Files:** `lib/providers/native-hosted.js` (lines 5, 181, 223)
- **Root Cause:** `DEFAULT_MAX_JSON_BYTES = 1024 * 1024` (1 MiB) caps JSON responses for `zai-native` and `arliai-native`, even though base64 PNGs inside JSON routinely exceed 1.5–3 MB. Furthermore, line 223 calls `spec.build({ model, prompt })` without passing `aspectRatio` or `imageSize`.
- **Disposition:** Removing `zai` and `arliai` from the built-in registry eliminates both active callers of `native-hosted.js` (the shared `readProviderResponseBytes` helper used by `linkapi-gemini-native.js` should be extracted to a clean shared utility module such as `lib/providers/http-response.js`).

#### [ENG-MED-1] Group Chat Speaker Misattribution
- **Files:** `index.js` (lines 1580–1585, 3240–3242)
- **Root Cause:** `getRecentMessages()` and `cigMessageButton()` use `context.name2 || 'Character'` instead of `message.name || context.name2 || 'Character'`. In group chats, every character's message is attributed to a single active name.
- **Fix:** Prefer `message.name || context.name2 || 'Character'` for non-user messages.

#### [ENG-MED-2] Dead UI Controls, Orphaned Modules, Monolithic `index.js`, & Doc/UI Drift
- **Dead checkbox:** `settings.html:97` (`#cig_extra_iteration`, `"Post-image Improve tools"`) persists `extra_story_tools.iteration`, but nothing in `index.js` reads `extraStoryToolEnabled('iteration')` or loads `lib/rp/iteration-ui.js`.
- **Orphaned runtime modules (0 runtime references):**
  - `lib/operation-state.js`
  - `lib/rp-auto.js`
  - `lib/rp/director-runtime.js` & `lib/rp/director-ui.js`
  - `lib/rp/iteration-ui.js` & `lib/rp/iteration-domain.js` (only imported by `iteration-ui.js`)
  - `lib/rp/outfit-lock.js` & `lib/rp/outfit-persistence.js`
  - `lib/rp/story-memory-entry.js` (plus `story-memory.js`, `story-memory-runtime.js`, `story-memory-ui.js` once Story Memory is removed)
- **Monolithic `index.js`:** 4,089 lines combining settings wiring, provider UI, gallery, appearance persistence, and generation glue. Removing Appearance Memory, Cinematic Suggestions, Story Memory, per-character cast controls, and extra provider branches will noticeably slim it down; further modularization into `lib/ui/` modules is recommended over time.
- **Documentation & Copy Drift:**
  - `README.md` (lines 31, 165) and `DEVELOPER_GUIDE.md` (line 141) document a `"Use legacy LinkAPI routing"` checkbox that no longer exists in `settings.html` or `index.js`.
  - Wand button tooltip (`index.js:3531`) still says `"Generate with Gemini 🍌"` and `/proimagine` help string (`index.js:4082`) says `"Generate an image using Gemini Pro image generation"` despite supporting OpenAI, LinkAPI, OpenRouter, TokenReply, and Custom APIs.

---

## 3. Security Expert Audit Report

*The original draft attributes this audit to a security subagent. This revision preserves that record and adds selected source checks; it is not a new full security audit. Exploit scenarios and host-dependent severity claims remain unverified in the live host unless explicitly stated.*

### 3.1 Risk Posture Summary
**Overall Risk Posture: Moderate-High** — **0 Critical · 3 High · 6 Medium · 4 Low · 2 Informational**

| Severity | ID | Vulnerability / Finding | Impact of Confirmed Scope Decisions |
| --- | --- | --- | --- |
| **High** | `SEC-HIGH-1` | DOM-based XSS via unescaped errors/labels passed to `toastr` | **Must fix** (affects all providers & custom connections) |
| **High** | `SEC-HIGH-2` | Host header leakage and pre-validation appearance migration writes | Remove affected runtime paths in Stage 3; harden reachable reads/writes in Stage 1 until removal. Safe Gallery paths remain required. |
| **High** | `SEC-HIGH-3` | Unvalidated media URLs in Story Memory and image readers | Remove Story Memory and Appearance Memory readers/actions in Stage 3; harden reachable paths until removal. Retained Gallery/previous-image readers require validation. |
| **Medium** | `SEC-MED-1` | Provider-returned image URL risks and credentialed redirects | Harden downloads/discovery and reachable native requests in Stage 1; Stage 2 removes retired native adapters. |
| **Medium** | `SEC-MED-2` | Plaintext API keys, startup DOM `.val()` exposure, over-retained snapshot secrets, broken error redaction (`$1` bug & `?key=`) | **Must fix** |
| **Medium** | `SEC-MED-3` | Cubic polynomial ReDoS (`O(N³)`) in `lib/scene-prompt.js` HTML tokenizer | **Must fix** |
| **Medium** | `SEC-MED-4` | Unbounded HTTP reads, missing discovery timeouts, & uncapped custom catalog storage | **Must fix** (no generation deadline) |
| **Medium** | `SEC-MED-5` | Infinite persistence retries | Bound retained scene/Gallery retries and preserve pending records; remove retired-feature schedulers in Stage 3. |
| **Medium** | `SEC-MED-6` | Suppressed `localInsecure` warning on dual-method custom connections & host-side `reverse_proxy` SSRF | **Must fix** (Custom API is a primary pillar of the new design) |
| **Low** | `SEC-LOW-1` | Spoofable image MIME types (SVG polyglots) in `artifact-decoder.js` | **Recommended fix** |
| **Low** | `SEC-LOW-2` | Prototype-chain key confusion (`__proto__`, `constructor`, `toString`) in persisted maps & registry lookups | **Recommended fix** |
| **Low** | `SEC-LOW-3` | Prompt injection boundary between `systemInstruction`, untrusted RP cards/chats, and `googleSearch` tool | **Recommended fix** |
| **Low** | `SEC-LOW-4` | Non-sandboxed `node:vm` & predictable temp dir in local CLI host scripts | **Recommended hardening** |
| **Info** | `SEC-INFO-1` | Unconditional `window.cigDebug` exposure & raw auxiliary console error logs | **Low-effort cleanup** |
| **Info** | `SEC-INFO-2` | Verified positive security controls | Preserve all existing controls |

---

### 3.2 Detailed Findings & Remediations

#### `[SEC-HIGH-1]` DOM-Based XSS via Unescaped Provider/Host Error Messages & Custom Labels in `toastr`
- **Locations:** `index.js` (lines 258–269, 549, 587, 596, 1878), `lib/providers/errors.js` (lines 23–35, 47, 91), `lib/providers/dispatch.js` (lines 132–136, 348), `lib/providers/linkapi-gemini-native.js` (lines 60–64).
- **Evidence:** Raw `json.error.message` / `json.error` from HTTP-200 error envelopes, `connection.label`, and `contributed.notices` flow into `normalizeProviderError()` (which redacts secrets but does not HTML-escape) and directly into `toastr.error(...)` / `toastr.info(...)`. SillyTavern/TauriTavern's `toastr` defaults to `escapeHtml: false`.
- **Exploit Scenario:** A malicious or compromised custom connection, proxy gateway, or API provider returns HTML/JS in an HTTP-200 JSON error payload (or imported settings contain a crafted custom connection label). When `toastr` renders it, script executes in the privileged TauriTavern/SillyTavern webview origin—exfiltrating all plaintext API keys in `extension_settings`, CSRF tokens, chats, and host/Tauri IPC capabilities.
- **Remediation:** Centralize toast calls with exactly one escaping mechanism, preserving existing titles/options:
  ```js
  function notifyUser(level, message, title = 'Context Image Generation', options = {}) {
      toastr[level](String(message ?? ''), title, { ...options, escapeHtml: true });
  }
  ```
  Verify the option against the installed host. Do not manually HTML-escape as well. Test literal `&`, `<`, and quotes alongside hostile markup.

#### `[SEC-HIGH-2]` Host CSRF/Auth Header Leakage & Pre-Validation Write in Appearance Migration
- **Locations:** `index.js` (lines 2748–2762), `lib/rp/appearance-migration.js` (lines 28–30, 56–70).
- **Evidence:** `appearanceMigrationIo().readDataUrl` calls `fetch(item.url, { method: 'GET', headers: getRequestHeaders() })` without validating `item.url` as a same-origin `/user/images/` path and without `redirect: 'error'`. When resuming a `pending-migration` operation (`appearance-migration.js:56–68`), `operation.targetUrl` is passed to `io.targetExists()` (with `getRequestHeaders()`) and parsed for `io.saveBase64()` *before* `validateAppearanceAssetUrl()` runs at line 68.
- **Exploit Scenario:** Crafted/imported settings containing an external `item.url` or `operation.targetUrl` leak `X-CSRF-Token` and host session headers to an attacker origin during gallery clear or startup deferred recovery, and allow writing to an unvalidated filename prior to validation.
- **Disposition / Remediation:** Appearance Memory is confirmed for removal, including migration/recovery, Gallery “remember appearance” actions, and background persistence. Preserve saved assets/metadata without running recovery. Until Stage 3, validate safe host-image paths before I/O (including encoded traversal cases), reject redirects, cap reads, verify raster content, and validate pending `operation.targetUrl` before `targetExists` or `saveBase64`. Retained Gallery readers keep these protections.

#### `[SEC-HIGH-3]` Unvalidated Media URLs Flowing into `fetch()` → Base64 Exfiltration (and Story Memory `<img>`)
- **Locations:** `lib/rp/story-memory-runtime.js` (lines 98–126, 181), `lib/rp/story-memory-ui.js` (lines 543–544), `index.js` (lines 1726–1731, 2090–2105, 3007–3015), `lib/rp/reference-message-parts.js` (lines 18–19).
- **Evidence:** In the audited implementation, Story Memory ingests chat media URLs; `galleryItemToDataUrl()` and `rememberGalleryAppearance()` fetch stored URLs without origin/path validation, redirect rejection, raster validation, or size caps. Appearance Memory removal retires the latter action; Gallery previous-image reads remain.
- **Exploit Scenario:** Crafted gallery/chat entries can trigger outbound tracking/SSRF or fetch sensitive same-origin GET endpoints (e.g., `/csrf-token`, `/characters/...`) and exfiltrate them as base64 to an external image provider.
- **Remediation:** Remove Story Memory and Appearance Memory renderers/readers in Stage 3; harden them while reachable. Retained Gallery/previous-image readers must validate safe host-image paths before fetch, reject redirects, use same-origin credentials only, verify raster MIME/magic bytes, and cap streamed reads. Keep valid legacy inline images under the same decoding/size limits.

#### `[SEC-MED-1]` SSRF on Provider-Returned Image URLs & Missing `redirect: 'error'` on Credentialed Requests
- **Locations:** `lib/providers/safe-image-download.js` (lines 3, 92–136), `lib/providers/native-hosted.js` (lines 220–225), `lib/providers/model-discovery.js` (lines 300–304).
- **Evidence:** `downloadImageData` checks only `protocol === 'https:'`—allowing loopback/private/link-local hosts (`localhost`, `127.0.0.1`, `[::1]`, RFC 1918, `169.254.169.254`) and embedded URL credentials across up to 3 redirects without `credentials: 'omit'` or `referrerPolicy: 'no-referrer'`. `model-discovery.js:300–304` (and `native-hosted.js:220–225`) send `Authorization: Bearer` headers without `redirect: 'error'` or `response.redirected` checks.
- **Remediation:** Reject embedded credentials and loopback/private/link-local hosts/IPs, pass `credentials: 'omit'` and `referrerPolicy: 'no-referrer'` in `safe-image-download.js`; add `redirect: 'error'` and `if (response?.redirected) throw ...` to `model-discovery.js:300–304` (and any remaining native fetchers).

#### `[SEC-MED-2]` Plaintext API Keys, Startup DOM Value Exposure, Snapshot Secret Over-Retention, & Incomplete Error Redaction
- **Locations:** `index.js` (lines 164–171, 1375, 1612–1616, 1798), `lib/providers/errors.js` (lines 23–35, 91), `lib/providers/dispatch.js` (lines 126–136, 225–226), `settings.html` (line 25).
- **Evidence:**
  1. `index.js:1375` writes the plaintext API key into `#cig_provider_api_key.value` on load (contradicting the masked-placeholder design used in custom connections).
  2. `createGenerationSettingsSnapshot()` (`index.js:1612–1616`) clones all of `settings` (including `provider_keys`, `linkapi_key`, `custom_connection_keys`) into every generation snapshot.
  3. `lib/providers/errors.js:29` uses a non-capturing group `(?:...)` with `$1=[redacted]` (producing literal `$1=[redacted]`), omits `?key=` / `&key=` query parameters (used by MakerSuite), and `dispatch.js:126–136, 225–226` do not scrub the exact active `apiKey` before normalization.
  4. Built-in provider key input (`settings.html:25`) omits the browser-side storage warning shown on custom connections (`settings.html:36`).
- **Remediation:** Capture only the selected credential from original settings into the private dispatch context **before** stripping `provider_keys`, `linkapi_key`, and `custom_connection_keys` from the general snapshot. Currently `index.js:1799` resolves the key from that snapshot, so deletion alone breaks authentication. Capture it consistently with the selected route/revision; exclude secrets from plans, diagnostics, Gallery metadata, and logs. Use a saved-key placeholder: blank preserves the key and clearing is explicit. Fix the redaction capture group and add query-key/exact-active-secret scrubbing and storage disclosure. Test authenticated built-in and Custom API dispatch plus redacted errors.

#### `[SEC-MED-3]` Cubic Polynomial ReDoS (`O(N³)`) in Scene HTML Tokenizer
- **Locations:** `lib/scene-prompt.js` (lines 18, 68, 80).
- **Evidence:** `<\/?[a-z][\w:.-]*(?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\s*\/?>` combines three overlapping whitespace-matching quantifiers (`\s+`, `[^'">]*`, `\s*`) with no input length cap. An unclosed tag like `<div` followed by thousands of spaces causes `O(N³)` backtracking and freezes the TauriTavern/SillyTavern renderer thread.
- **Remediation:** Replace the overlapping tag regex with a linear-time character scanner (or non-overlapping pattern) and enforce a reasonable maximum input cap in `extractSceneText()` (e.g., 100 KB).

#### `[SEC-MED-4]` Unbounded HTTP Response Reads, Missing Discovery Timeouts, & Uncapped Custom Catalog Storage
- **Locations:** `lib/providers/dispatch.js` (lines 126, 129, 225, 228), `lib/providers/model-discovery.js` (lines 318, 390, 532, 548–572), `index.js` (lines 1555–1558, 2095–2098, 3009–3014).
- **Evidence:** `requestSillyTavern`, `openAiImages`, `discoverProviderModels`, `discoverCustomConnectionModels`, and avatar/gallery fetches use unbounded `.text()`/`.json()`/`.blob()`. Discovery fetches have no `AbortSignal.timeout()`, and `discoverCustomConnectionModels` persists unbounded catalog arrays into `settings.json`, allowing a hostile/buggy gateway to OOM the webview or bloat settings.
- **Remediation:** Use bounded stream reading (`readProviderResponseBytes` with explicit byte caps: 64 KiB errors, 2 MiB catalogs, 48 MiB inline-image JSON, `ARTIFACT_LIMITS.maxBytes` blobs), cap stored catalog models per connection (e.g., 1,000 max), and compose `AbortSignal.timeout()` (e.g., 30s) with caller signals on **model discovery** fetches. **Do not add an automatic generation deadline/timeout** — image generation retains explicit user cancellation via `AbortController` so slow high-resolution or thinking generations are never prematurely aborted.

#### `[SEC-MED-5]` Infinite 1.5-Second Persistence Retry Loops
- **Locations:** `index.js` (lines 2531–2533, 2685–2692, 2694–2720, 2798–2802).
- **Evidence:** Four `setTimeout(..., 1500)` schedulers retry indefinitely on failure or chat mismatch with no attempt cap or exponential backoff, hammering `/api/chats/get`, `/api/settings/get`, and `saveSettings()`.
- **Remediation:** Remove retired-feature schedulers in Stage 3. Bound retained scene/Gallery retries with backoff, cancel chat-scoped work on lifecycle changes, preserve durable pending recovery records, and notify once on exhaustion. Retry exhaustion must not discard images or falsely mark persistence complete.

#### `[SEC-MED-6]` Dual-Method `localInsecure` Warning Suppression & Host-Side `reverse_proxy` SSRF
- **Locations:** `lib/providers/custom-connections.js` (lines 31–40, 82–115, 145), `lib/providers/dispatch.js` (lines 146–158), `index.js` (lines 676–677, 691).
- **Evidence:** `validateCustomConnection` sets `localInsecure: origin.localInsecure` solely from `baseUrl`, ignoring `generationMethods[*].baseUrl`. A dual-method connection with HTTPS `baseUrl` and `http://127.0.0.1` generation URL suppresses `#cig_custom_connection_local_warning`. Additionally, `gemini-compatible` forwards `reverse_proxy` to the host backend, making server-side requests that bypass browser CORS/PNA.
- **Remediation:** Compute `localInsecure` across `baseUrl` AND all `generationMethods[*].baseUrl` origins; clearly warn when a `gemini-compatible` custom route targets loopback/private IPs; optionally reject private/link-local IP literals (`10.x`, `172.16-31.x`, `192.168.x`, `169.254.x`) on HTTPS custom origins unless explicitly allowed.

#### Low & Informational Findings
- **`[SEC-LOW-1]` Spoofable Image MIME Types (SVG Polyglots):** `lib/providers/artifact-decoder.js:35–50` accepts any `/^image\//` MIME (including `image/svg+xml`) when leading magic bytes match a raster image and preserves the untrusted MIME into `data:` URLs (`index.js:3491`). **Fix:** Allowlist canonical raster types (`image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/avif`) derived from verified magic bytes.
- **`[SEC-LOW-2]` Prototype-Chain Key Confusion:** Plain objects indexed by untrusted strings in `lib/rp/chat-canon.js:93,119`, `lib/providers/registry.js:361,401`, and `lib/providers/model-discovery.js:142,151`. **Fix:** Use `Object.create(null)` / `Map`, `Object.hasOwn` guards, and reject `__proto__`/`constructor`/`prototype`.
- **`[SEC-LOW-3]` Prompt Injection Boundary with Web Search:** `lib/rp/reference-message-parts.js:25–33` and `lib/providers/linkapi-gemini-native.js:11–56` merge `systemInstruction` into the `user` role alongside untrusted character cards/chats even when `googleSearch` is active. **Fix:** Pass `systemInstruction` in Gemini's native top-level `systemInstruction` field and delimit untrusted RP text blocks clearly.
- **`[SEC-LOW-4]` CLI Host Scripts (`node:vm` & Predictable Backup Dir):** `scripts/verify-sillytavern-gemini.mjs:114–138` executes host JS via non-sandboxed `vm.runInContext()`, and `scripts/patch-sillytavern-gemini.mjs:46–50` uses a predictable `cig-host-backups` parent in `tmpdir()`. **Fix:** Document trust requirements clearly and create backups directly via `mkdtemp(join(tmpdir(), 'cig-host-backup-'))`.
- **`[SEC-INFO-1]` `window.cigDebug` & Raw Auxiliary Logs:** Gate `window.cigDebug` (`index.js:606–612`) behind an opt-in flag and sanitize auxiliary `console.warn`/`console.error` catches.
- **`[SEC-INFO-2]` Verified Positive Controls to Preserve:** Zero runtime npm deps; UUID-allowlisted deletion in `appearance-assets.js` while retained in Stages 1–2 (retired with Appearance Memory in Stage 3); `escapeHtml()`/text-safe DOM rendering in custom panels; allowlist-only diagnostics exports; privacy-first `false` defaults; retired auto-gen/swipe-regen.

---

## 4. Confirmed Product Roadmap

### P0 — Scene Generation and Preview + Gallery

1. **Five built-in providers + Custom API:** Google AI Studio, OpenRouter, OpenAI/ChatGPT Image, LinkAPI, and TokenReply. Remove the seven extra experimental presets and eleven unavailable stubs. Preserve catalog refresh and supported model selection, including the user's working LinkAPI flow. Custom API remains available for compatible providers and deliberate local gateways.
2. **Global avatar references:** Remove per-character controls, identity pinning, cast corrections/readiness UI, and heuristic cast filtering. The global toggle supplies character/group and persona avatars when supported and available, subject to the model's shared reference limit. Keep optional previous-image references.
3. **Preview + Gallery:** Rename Tab 3 to **Gallery**, directly accessible without an extra-tools master switch. Keep preview, image history, explicit clear, and durable recovery when chat attachment fails.
4. **Remove adjacent tools:** Appearance Memory, Cinematic Suggestions and their automation/staging, Story Memory, and the dead Improve toggle. Remove their UI, loaders, lifecycle effects, background work, and prompt/reference contributions. Preserve old settings, metadata, and assets as inert rollback data.
5. **Correct provider-neutral copy:** Update wand/slash text and remove obsolete legacy-LinkAPI routing documentation.

### Deferred Ideas — Outside the Confirmed Scope

Prompt preview/editing, style presets, configurable tracker exclusions, context-depth controls, an LLM visual condenser, direct Gemini-native Google routing, image re-roll actions, selection discoverability, usage counters, and Gallery export are historical backlog ideas only. They are not requirements for the simplification.

Re-roll/Edit & re-roll would add generation entry points and conflict with accepted ADR-002. Any future request requires an explicit product decision and ADR revision before implementation, retaining shared readiness, duplicate-request, spending, target-capture, and delivery controls. Do not replace removed tools with new story/continuity features by default.

---

## 5. Staged Implementation Plan

Use **three ordered core stages**, followed only on request by a deferred feature backlog. They are not independent: Stage 1 hardens still-reachable paths, Stage 2 removes extra providers, and Stage 3 removes unwanted tools. Validate every intermediate state; a release claiming the full simplification/security plan requires all three stages and the final acceptance gate.

Before runtime changes, capture the working LinkAPI connection type, exact selected Gemini model/transport, refresh results, and avatar request behavior without recording credentials. Preserve this baseline across stages. Confirm that the reviewed checkout corresponds to the installed extension before attributing runtime behavior to it.

### Stage 1 — Route Reliability and Reachable Security Paths

**Objective:** Fix date-dependent route rejection and restore tests without regressing working LinkAPI generation. Harden reachable High/Medium paths, including those scheduled for removal. Planned deletion alone does not close a finding.

| Scope | Files / Integration Points | Changes |
| --- | --- | --- |
| **Evidence lifetime** | `lib/providers/contracts.js`, registry, tests | TTL only for sanitized probes. Static evidence and configured declarations do not age out. Preserve schema/revision/manual-confirmation checks; configured input never self-attests as verified. |
| **Toast XSS** | `index.js` | Single escaping mechanism, preserving titles/options; verify installed-host literal-text behavior. |
| **Host media paths** | `index.js`, appearance migration, Story Memory runtime/UI, small safe-path helper | Harden retained Gallery readers and still-reachable retired-feature readers/renderers. Validate before I/O, reject redirects, cap reads, and verify raster bytes/MIME. Validate pending migration targets before reads/writes. Preserve valid legacy inline images. |
| **Downloads and redirects** | `safe-image-download.js`, `model-discovery.js`, `custom-connections.js`, `native-hosted.js` | Reject credentialed redirects and unsafe unsolicited provider-returned image destinations; harden native requests until Stage 2. Compute warnings across every method origin. Distinguish returned image URLs from explicitly configured local gateways; preserve deliberate Custom API local use. |
| **Credentials and redaction** | `index.js`, settings UI, provider errors/dispatch | Capture active credential separately before stripping key maps from general snapshots. Preserve authenticated dispatch and blank-means-keep editing; clearing is explicit. Add exact-secret/query-key redaction and storage disclosure. |
| **Input/read bounds and discovery timeouts** | Scene prompt, dispatch, discovery, native adapter, avatar/Gallery readers | Linear-time tag scanning and input cap; bounded error/catalog/image reads; composed timeout + caller cancellation on discovery fetches only (no automatic generation deadline — keep explicit Cancel via `AbortController`); capped stored catalogs. Include native requests until removed. |
| **Persistence retries** | `index.js`, retained scene/Gallery persistence | Bound attempts with backoff, cancel stale chat work, preserve pending records, and report exhaustion. Remove obsolete feature schedulers in Stage 3. |
| **Other hardening** | Artifact decoder, registry/maps, LinkAPI native transport, `index.js` | Canonical raster MIME from bytes; own-property/unsafe-key guards; separate system instruction from untrusted RP text; correct group speaker names; gate debug exposure. Preserve existing safety controls and verify provider-specific request behavior. |

**Verification:** Full `npm test` passes. Add behavior checks for evidence sources, expiry boundaries, future dates, revisions and confirmation; authenticated built-in/Custom API dispatch after secret stripping; exact-secret/query-key redaction; single-pass toast escaping; safe paths and pre-I/O migration validation; all still-reachable retired-feature/native paths; bounded reads, discovery timeouts (with no generation deadline), and bounded retries. Measure tokenizer scaling in a bounded process and report environment/timing instead of a universal <50ms gate. Exercise the exact working LinkAPI flow on the host when authorized; mocks are not live success. Track remaining findings explicitly.

### Stage 2 — Five Built-In Providers + Custom API

**Objective:** Retain `makersuite`, `openrouter`, `openai`, `linkapi`, and `tokenreply`, plus Custom API.

| Scope | Files / Integration Points | Changes |
| --- | --- | --- |
| **Registry and transports** | `lib/providers/registry.js`, dispatch, discovery, UI projection | Remove `pollinations`, `nanogpt`, `together`, `routeway`, `navy`, `zai`, `arliai` and eleven future-server stubs. Remove unused provider-specific discovery parsers/native adapters after checking consumers. |
| **Shared response reader** | `native-hosted.js`, `linkapi-gemini-native.js`, new small `http-response.js` | Extract `readProviderResponseBytes` before deleting native-hosted code; preserve LinkAPI native request/response behavior. |
| **Migration and rollback** | Provider settings migration, `index.js` | Preserve removed-provider keys, selected model/catalog settings, and original selection as rollback data. Show an actionable unavailable state requiring explicit selection of a supported provider or compatible Custom API connection. Never silently dispatch to a replacement provider. |
| **Custom API and copy** | Settings UI, `index.js`, README, developer guide, provider catalog | Keep Add connection accessible; describe protocol compatibility accurately. Update provider-neutral wand/slash copy and remove obsolete legacy-routing references. |
| **Tests** | Provider/discovery/migration tests | Update retired preset expectations while preserving five-provider, Custom API, discovery, credential, and data-roundtrip coverage. |

**Verification:** Tests pass; dropdown contains five built-ins plus saved Custom API connections. Removed-provider settings survive reload without crashes/data loss or replacement dispatch. Verify compatibility before recommending a retired provider's recreation as Custom API. LinkAPI refresh still shows available catalog entries rather than only built-in suggestions; supported Gemini selection, avatars, and generation remain functional. Verify shared-reader extraction preserves LinkAPI native transport.

### Stage 3 — Remove Appearance Memory, Cinematic Suggestions, Story Memory and Per-Character Controls

**Objective:** Global avatars and directly accessible Preview + Gallery, with unwanted tools and active effects removed while historical data/files remain intact.

| Scope | Files / Integration Points | Changes |
| --- | --- | --- |
| **Avatar behavior** | `index.js`, `lib/rp/canon-generation-capture.js`, reference contributors/policy/plan | Remove heuristic cast filtering and per-character source preferences. Use host character/group and persona avatars when enabled, supported, and available. Deduplicate; use stable ordering/overflow: clicked speaker where available, active character, persona, then remaining group members in host order. Apply the shared model cap across avatars and optional previous image; record omissions. Missing optional avatars must not reactivate saved-appearance fallback. |
| **Per-character UI** | Settings, `index.js`, CSS, `cast-settings-ui.js`, `reference-readiness.js` | Remove selectors, pinning, cast corrections/readiness, handlers, and injected CSS. Retain host identity helpers required to load ordinary avatars. |
| **Appearance Memory** | `index.js`; `lib/rp/appearance-*.js`, `canon-reference-resolver.js`, `visible-canon*.js`, chat-canon integration | Remove saved-look UI, Gallery “remember appearance” actions, saved-reference contributor, bindings/overrides, migration/recovery/promotion, persistence retries, and asset-cleanup jobs. Check static imports, dynamic loaders, and consumers before deletion; retain shared avatar/scene helpers. Preserve historical assets and `settings.rp_library` untouched and inactive. |
| **Cinematic Suggestions** | `index.js`, settings/CSS, `lib/rp/cinematic-ui.js`, `cinematic-runtime.js`, `cinematic-automation.js` | Remove UI, loaders, observers, automation/budgets, subscriptions, staged-shot consumption, and persistence hooks. Preserve `cinematic_automation`, `cinematic_automation_sessions` and cinematic/staged chat metadata as inert rollback data; never inject old suggestions into prompts. |
| **Story Memory / Improve / master switch** | Settings, `index.js`, CSS, `lib/rp/story-memory*.js`, iteration modules | Remove Story Memory UI/loaders/continuation staging, dead Improve toggle, and extras master switch/gating. Preserve `story_memory` and `extra_story_tools` data without allowing old flags to reactivate retired behavior. |
| **Preview + Gallery** | Settings, `index.js`, Gallery/delivery helpers | Rename Tab 3 to **Gallery**. Make preview, browsing, recording, and clear independent of extras. Keep optional previous-image references and durable Gallery recovery on attachment failure. Clear must not migrate/delete preserved appearance assets; inspect shared legacy dependencies before deleting a Gallery file. |
| **Dead code / tests / docs** | Unused modules, feature-only tests, README, developer guide, ADR-001/002 | Remove confirmed unreferenced code, including retired director/outfit/iteration modules where appropriate. Preserve data-roundtrip checks, ordinary scene reconciliation, and opaque legacy outfit data. Update ADRs for retirement, legacy asset ownership, and unchanged wand/slash entry points. |

**Verification:** Full tests pass. Cover avatars on/off, unsupported-reference models, 1:1/group chats, missing avatars, deduplication, caps, previous-image competition, and stable ordering independent of prose. Preserve the working LinkAPI flow. With all retired legacy toggles enabled, startup/chat switch/reload must produce no retired UI, requests, asset mutation, recovery jobs, or prompt/reference contributions. Gallery works with the old master flag both false and true; clear and attachment recovery remain safe. Verify roundtrip preservation of legacy settings, chat metadata, and appearance files; exercise host controls and inspect broken imports/console errors.

### Final Acceptance Gate — Stages 1–3

1. Five built-ins plus Custom API; catalog refresh and supported model selection remain available.
2. The user's exact working LinkAPI Gemini + avatar flow passes before and after changes; record model/transport and evidence without secrets. If live verification is unavailable, mark this gate unverified.
3. Global avatars and optional previous-image references respect support/caps; no per-character controls or heuristic cast filtering.
4. Preview + Gallery work directly; Appearance Memory, Cinematic Suggestions, Story Memory, Improve, and their lifecycle effects are absent.
5. Legacy settings/metadata/assets remain inert and survive reload/rollback; no automatic destructive migration.
6. Tests pass and retained flows have representative host verification. Mark each security finding fixed, removed, or open with evidence; planned deletion alone is not closure.
7. Only wand/slash enter the common kernel; no deferred feature is included.

### Stage 4 — Deferred Features Only

Section 4's historical feature ideas require a separate user request after the core work. They are excluded from this acceptance gate. Re-roll actions also require revisiting ADR-002.

---

## 6. Confirmed Decisions and Implementation Boundary

The user confirmed removal of Appearance Memory, Cinematic Suggestions, Story Memory, per-character avatar controls, heuristic cast filtering, and the dead Improve toggle. No keep/remove question remains for those features.

Retain five built-ins + Custom API, refresh/model selection, global avatars, optional previous-image references, wand/slash generation, and Preview + Gallery. Old feature data/files remain inert for rollback.

Runtime code, tests, other docs/ADRs, and user data have not changed yet. This plan is final for core Stages 1–3; deferred features remain separate. Capture the working LinkAPI model/route without secrets before beginning Stage 1.

---

## 7. Verification and Evidence Ledger

| Category | Status | Details |
| --- | --- | --- |
| **Implemented** | Documentation revision only | Revised confirmed scope, review corrections, ordered stages, and acceptance gates. No runtime code, tests, other docs/ADRs, or user data changed. |
| **Original audit** | Reported full static inspection | Preserved engineering/security findings from the initial draft. Inherited exploit scenarios are not newly live-verified; source line numbers are baseline pointers that may drift. |
| **Follow-up verified** | Selected source inspection and test reproduction | **981 tests → 942 passed, 39 failed**. Confirmed all-source route TTL, affected expired routes, still-verified LinkAPI Nano Banana 2.1 evidence, expired configured declarations, credential lookup from the general snapshot, and ADR-002 entry-point restrictions. Reproduced during review; this documentation edit does not fix tests. |
| **User-reported behavior** | Working LinkAPI Gemini + avatars | Refresh connection/catalog → select an available Gemini model → enable avatars → generate successfully. Exact route/model and correspondence to the reviewed checkout remain uncaptured. Preserve this workflow. |
| **Not verified by reviewer** | Live runtime, exploits and APIs | Host browser behavior, exploit execution, CORS/redirect behavior, and paid provider requests were not executed. This does not negate the user's successful live workflow. |
| **Known limitation** | Host integration | Host binary changes remain separate unless a direct Gemini route is separately requested and verified. Deferred ideas are not confirmed provider capabilities. |
