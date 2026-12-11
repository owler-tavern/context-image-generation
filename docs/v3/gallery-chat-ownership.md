# Gallery ownership and privacy fixes

New Gallery entries persist the character/group chat key captured at admission. Automatic previous-image references require both that key and the chat ID to match the active chat. Equal filenames across characters or groups do not establish ownership. Unscoped legacy entries remain visible and downloadable, but are excluded from automatic reference reuse. Existing files and historical records are not migrated or rewritten.

The pending-artifact metadata carries ownership through upload failures, Save again and late Gallery recovery. It is never inferred from the chat active when an asynchronous save completes. A correction from an untrusted Gallery context remains unscoped; the extension does not manufacture ownership for it.

Validation: eleven mocked browser regressions cover legacy exclusion, equal filenames under different characters/groups, choosing an owned image after foreign records, explicit opt-out, late-save/reload ownership, owned versus legacy Gallery edits after reload, unresolved namespaces, and edits opened from the immediate slash preview. Tests require the actual explicit previous-image opt-in migration flag. Native profile acceptance is not implied.
