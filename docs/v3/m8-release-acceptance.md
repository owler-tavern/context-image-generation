# M8 release acceptance — preparation, not release

Updated 2026-12-10. M7 baseline `ec7a6cc`; working candidate branch `v3` (formerly `codex/v3-m8`). Manifest remains 2.5.0 until v3 release gates pass. No main merge, installed extension deployment or host executable replacement is part of this preparation.

## Verified preparation

- The locked dependency advisory audit reported zero findings. There is no external runtime npm dependency.
- The six concept PNGs were converted to readable 1536×1024 JPEG previews: 10,171,172 → 1,227,051 bytes. Decode and contact-sheet/full-image inspection passed. Original blobs remain at the pinned M7 revision; existing branch history still carries their clone cost.
- A provenance-pinned authentic v2.5 loader fixture tests v3 public migration-module output against historical loadSettings with host/UI side effects stubbed. Both 1.7.1- and 2.5.0-shaped inputs are represented. This is not a live-host downgrade or a full private v3 startup test.
- The rollback exercise found that v2.5 recomputes use_avatars from old split flags. An explicit global checkbox change now synchronizes only extant legacy flags; routine loading/saving leaves historical flags untouched. The actual historical-loader and real-entry browser regressions cover the fix.
- Source archive/module verification and full candidate CI are recorded separately as they complete. A simulated archive is not a fresh-host installation.

## Private baseline for live acceptance

Read-only settings check on 2026-12-10: LinkAPI, `gemini-nano-banana-3-c`, avatars on, previous image off, 16:9, saved 2K. No key value was printed or copied into fixtures. Match the existing Gemini proxy route and keep the active host Chat Completion profile intact. The saved 2K preference is retained but must not become an unsupported dispatched resolution field.

Stage the exact candidate in an isolated profile/disposable chat on the actual target host/version. Retain two distinct available character/persona avatars. Export settings privately and record the exact pre-test extension revision first. Refresh/reload should preserve selection and preferences without paid generation.

BrowserOS neo tools are unavailable in this chat, so live browser acceptance has not been performed. Physical touch, native host storage/CORS and actual generated quality remain unverified. Connecting a browser is not itself authorization to spend provider credits.

## Proposed bounded paid smoke session — approval required

The implementation plan says: "Paid provider calls belong to an explicitly authorized smoke-test session." No paid approval is inferred from implementation work.

1. After explicit approval of at most two potentially charged attempts, generate one baseline scene from a disposable message. Verify both captured references, attachment and Gallery persistence after reload, actual dimensions versus dispatched shape, and user-assessed scene accuracy/recognizable likeness.
2. Only if baseline succeeds, Adjust the original once with one clear visible change and explicit source-image consent. Verify source-first/capped references, requested-change adherence, preserved original, correct delivery and reload persistence.

Stop at the first failure; do not Retry automatically or extend the budget. Existing credentials stay private. Store only sanitized evidence and approved non-sensitive screenshots in reports.

## Rollback

Before live work, record extension/host versions and privately back up the original extension settings and extension runtime. Export v3-generated images independently before downgrading, because older Gallery retention does not provide v3 ownership guarantees. Close the isolated host before restoring exact pre-run settings/files. Reopen and verify provider/model/key presence plus avatar/previous-image choices without a paid request. v3-only Details/preferences are unsupported by v2.5; preserved fields are not a promise of older feature semantics. Historical split flags can still override a manually edited global value if the explicit v3 preference writer is bypassed.

Host executable changes require their own compatible backup/verification and are not included here. Do not overwrite a newer host with an old staged executable.

## Gates still open

- Actual host/profile acceptance and physical device/touch checks.
- Explicitly authorized baseline/correction quality and paid-route evidence.
- Gateway-specific system-instruction authority for the experimental native route; the working proxy smoke cannot establish it.
- DNS-aware backend egress is outside browser checks; document the external boundary and its release disposition rather than claiming complete SSRF prevention.
- Verified external original-asset hosting, actual installer clone flags/ref measurement and disposition of reachable historical PNG blobs. Compressed checkout/ZIP is not history cleanup.
- Reviewed final release notes, release version 3.0.0, exact candidate CI, install/archive acceptance and an eventual approved main merge. None is implied by this preparation branch.
