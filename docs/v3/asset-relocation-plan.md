# UI concept asset relocation plan

Status 2026-12-10: current-tree compression implemented. Six 1536×1024 JPEGs total 1,227,051 bytes, versus 10,171,172 bytes for the original PNGs (about 88% smaller). The originals remain in Git at `ec7a6ccb8f40590574b1e988ae8d6532563a0b22`; no history was rewritten. Current documentation uses readable JPEG previews.

This closes the current checkout compression step only. The original external-release attachment plan below is not executed, and ordinary full clones can still fetch historical PNG blobs. The candidate ZIP retains compressed previews so its documentation links work; it is not asset-free. External hosting, final install-ref selection/history disposition and any asset-free distribution decision remain release gates. No claim of full-clone size reduction is made.

1. Use GitHub release attachments for the six full-resolution reference images, outside the extension's Git tree. Create a documentation-only `v3-ui-concepts` release referencing an asset-free commit; do not add image blobs to its tag's commit tree. This is a separate asset publication, not the v3 product release.
2. Upload the six files below and verify each downloaded attachment against its SHA-256 and byte size. Update the six links in `docs/v3/README.md` and any other image references only after those URLs work. Optionally keep small compressed review thumbnails with a declared size budget; approved full-resolution originals remain available through the release attachments.
3. Remove the six PNGs from the active extension tree in one reviewed asset-only change. Confirm the source ZIP/install tree contains no full-size concept assets and every documentation link still resolves. Keep the originals in the task artifacts until the external copies are verified.
4. Measure a fresh clone using the actual host install flags/ref selection and inspect reachable objects before M8. Removing files or adding export-ignore does **not** remove old blobs from Git history. A squash into an asset-free main tree avoids adding them through the new main commit, but retained branches/tags may still make them reachable to a clone that fetches those refs. Record that evidence and select a release-history/ref cleanup strategy before claiming the clone-size requirement is met. This plan does not rewrite published history or remove branches.

| File under `docs/v3/assets/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `01-saved-setup.png` | 1,679,901 | `08bedd44dc07a64a219e11fd9def44ffc6ba8ef581a0e1d782b6fc539e44c4ad` |
| `02-scene-and-references.png` | 1,681,167 | `58ce079e261a804955366d6f3dd12dfe90bc4f95c0c37c76a2c268c515686650` |
| `03-progress-and-recovery.png` | 1,448,640 | `32730e3f6be6e21dbc608bf68b1b76dd89b3900735a6c25616cb877b585e7314` |
| `04-image-viewer.png` | 1,827,133 | `a99cb101b5aa49646cc7d948e375dbed84fa355c899401dc10e5f99d6ca11174` |
| `05-quick-correction.png` | 1,707,277 | `f6c4224c678d2bdc6ca45ce76672bd5b17527320caaaa770053ec7113d623d0f` |
| `06-image-details.png` | 1,827,054 | `ddb07f9c358e9a22a2f4ba611f3ffda9ee151cb58baaeb1b2934216a376394bc` |

Acceptance: verified external originals, working six concept links, asset-free runtime/source ZIP, and a measured fresh installation clone with the selected release refs. External original-asset upload and clone-history disposition remain open. Full-size PNGs have been removed from the current tree; small JPEG previews remain in the candidate ZIP, so the asset-free distribution target is not yet met.
