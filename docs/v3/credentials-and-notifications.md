# Credential and notification safeguards — M1b

## Captured execution state

Resolve the selected credential from original settings before projecting general scene settings. A module-private WeakMap keyed by the captured settings object holds only that credential and the captured reverse-proxy setting; the same key survives request snapshot wrapping. General snapshots omit provider_keys, linkapi_key and custom_connection_keys before cloning, as well as the separate appearance library. Cloning errors fail closed without deleting live settings. Plans, inspection, Gallery records and ordinary snapshots carry no new credential fields.

Dispatch reads the captured credential rather than a later settings edit. The context is removed on actual provider settlement, including failure; cancellation does not assume an uncooperative provider stopped. Captures discarded before dispatch have weak ownership and become collectible with their snapshot. Custom route evidence promotion still requires current connection/revision/key agreement.

## Errors

The earliest host HTTP error handler redacts actual request-body and captured credentials/proxy URLs before truncation. The outer provider and runtime boundaries retain this protection. Redaction covers exact raw, JSON-escaped and case-varied percent-encoded credentials plus common credential assignments/query parameters. Fresh error objects do not carry upstream causes, response bodies, arbitrary properties or original stacks. Status is an integer HTTP code; recognized host/provider codes preserve attribution across repeated normalization.

This is not a general guarantee that arbitrary prompt text or every legacy log path is private. Remaining debug/logging cleanup, unbounded host readers and retired adapters still follow the implementation plan's M1/M2 assignments.

## Saved-key editing

Built-in inputs start and reopen blank with saved-key placeholders. Blank Save preserves the existing credential; Remove saved API key on save is explicit and synchronizes the LinkAPI legacy field with its key map so reload cannot restore the old fallback. Host-managed providers do not accept built-in key editing. The associated warning explains that extension settings backups/exports may contain keys. Custom connection key editing retains its existing blank-preserve and explicit-clear behavior.

Credentials remain in existing host extension settings storage; this change does not add encryption, a credential vault, a new authentication protocol or a new integration.

## Text notifications

All entry-point notification calls use one wrapper that passes plain message/title strings with escapeHtml=true for that call. It does not pre-escape text or change host global options. A pinned Toastr 2.1.4 development dependency lets browser tests use the real renderer; it is not a new extension runtime dependency. Context7 did not index the original jQuery library, so its upstream source and the pinned implementation were inspected. Installed-host library version/rendering remains unverified.

## Verification

1,119 Node tests and 44 Chromium browser cases passed. The browser uses the real extension entry module, intercepted provider requests and simulated host storage. Cases cover LinkAPI, Custom Images Bearer and Custom Gemini proxy authentication; inactive-key exclusion from payloads/inspection/Gallery; key edits and clearing across reload; active-key error redaction; literal hostile message/title rendering; and host-global notification behavior. Key editing was checked at 320/768/1024/1440 pixels with keyboard focus checks. The final clear-control layout adjustment also passes focused browser checks. npm audit reports zero vulnerabilities in the locked development dependencies. Independent Sol review found no remaining P1/P2 in the scoped capture, dispatch, editing and normalized-error changes.

Other M1b safeguards, remaining M1a response readers, M0.5 conversion and M2 removal remain open. Automatic model discovery remains M3. No installed extension or release version changed.
